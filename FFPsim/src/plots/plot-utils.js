// Min/max over one or more series, skipping non-finite values.
// Uses a loop rather than Math.min(...values), which throws once a long run
// exceeds the browser's argument limit.
export function finiteExtent(...seriesList) {
  let min = Infinity;
  let max = -Infinity;

  for (const values of seriesList) {
    for (const value of values) {
      if (!Number.isFinite(value)) {
        continue;
      }
      if (value < min) {
        min = value;
      }
      if (value > max) {
        max = value;
      }
    }
  }

  return Number.isFinite(min) ? { min, max } : null;
}

function niceIntegerStep(minStep) {
  const safeMinStep = Math.max(1, minStep);
  const exponent = Math.floor(Math.log10(safeMinStep));
  const base = 10 ** exponent;
  const scaled = safeMinStep / base;

  if (scaled <= 1) {
    return base;
  }
  if (scaled <= 2) {
    return 2 * base;
  }
  if (scaled <= 5) {
    return 5 * base;
  }
  return 10 * base;
}

// Integer-aligned axis bounds with a "nice" tick step, covering every series given.
export function computeAxisBounds(...seriesList) {
  const extent = finiteExtent(...seriesList);
  if (!extent) {
    return { min: -1, max: 1, step: 1 };
  }

  const min = Math.floor(extent.min);
  let max = Math.ceil(extent.max);

  if (max === min) {
    max = min + 1;
  }

  const span = max - min;
  const targetTickCount = 7;
  const minStep = Math.ceil(span / targetTickCount);
  const step = niceIntegerStep(minStep);
  const adjustedMax = min + Math.ceil(span / step) * step;

  return {
    min,
    max: adjustedMax,
    step,
  };
}

/** Round-numbered ticks for any range, used once a plot is zoomed in. */
export function niceTicks(min, max, count = 5) {
  const span = max - min;
  if (!(span > 0)) return [min];
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const ticks = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) {
    ticks.push(Number(value.toPrecision(12)));
  }
  return ticks;
}

export function buildTicks(bounds) {
  const { min, max } = bounds;
  let step = Math.max(1, bounds.step);
  const maxTickTarget = 9;

  function generateTicks(currentStep) {
    const tickSet = new Set();

    const start = Math.ceil(min / currentStep) * currentStep;
    const count = Math.max(0, Math.floor((max - start) / currentStep) + 1);
    const cappedCount = Math.min(count, maxTickTarget + 2);

    for (let index = 0; index < cappedCount; index += 1) {
      tickSet.add(start + index * currentStep);
    }

    // The axis ends get a tick too, unless it would crowd its neighbour.
    for (const end of [min, max]) {
      if ([...tickSet].every((tick) => Math.abs(tick - end) > currentStep / 2)) {
        tickSet.add(end);
      }
    }

    if (min <= 0 && 0 <= max) {
      tickSet.add(0);
    }

    return Array.from(tickSet).sort((a, b) => a - b);
  }

  let ticks = generateTicks(step);
  while (ticks.length > maxTickTarget) {
    step *= 2;
    ticks = generateTicks(step);
  }

  return ticks;
}

// The frame around the plot area, as thick as uPlot's ticks (owner, 2026-12-11).
export function tickWidth(u) {
  return u.axes.find((axis) => axis.ticks?.show !== false)?.ticks?.width ?? 2; // CSS px
}

export function drawAxisLimitBox(u, color) {
  const { left, top, width, height } = u.bbox;
  const lineWidth = tickWidth(u) * (u.ctx.canvas.width / u.width || 1); // in device pixels
  u.ctx.save();
  u.ctx.strokeStyle = color;
  u.ctx.lineWidth = lineWidth;
  u.ctx.setLineDash([]); // not the last dashed series's pattern
  u.ctx.strokeRect(left + lineWidth / 2, top + lineWidth / 2, width - lineWidth, height - lineWidth);
  u.ctx.restore();
}

// Reads the base plot colours and fonts from the CSS theme, plus any extra
// colours given as { key: "--css-variable" }.
// Colours come from the plot's own element, so a panel can override them (the strip under the 3D view).
export function getPlotTheme(element, extraColors = {}) {
  const styles = getComputedStyle(element?.isConnected ? element : document.body);
  const read = (name) => styles.getPropertyValue(name).trim();

  const theme = {
    plotBg: read("--plot-bg"),
    text: read("--plot-text"),
    axis: read("--plot-axis"),
    fontFamily: styles.fontFamily,
    fontSize: parseFloat(styles.fontSize) || 14,
  };

  for (const [key, variable] of Object.entries(extraColors)) {
    theme[key] = read(variable);
  }

  return theme;
}

// ---- Linked time: a marker that follows the animation, and click-to-seek -------

// Linear interpolation of `values` at `time`, on the sorted sample times `t`.
export function valueAtTime(t, values, time) {
  const n = t.length;
  if (!n) return NaN;
  if (time <= t[0]) return values[0];
  if (time >= t[n - 1]) return values[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= time) lo = mid;
    else hi = mid;
  }
  const f = (time - t[lo]) / (t[hi] - t[lo] || 1);
  return values[lo] + f * (values[hi] - values[lo]);
}

// Adds a marker element to the plot area and sets target._setTime(time) to move it.
// `place(u, marker, time)` positions the marker; the last time is re-applied after redraws.
export function addTimeMarker(target, u, className, place) {
  const marker = document.createElement("div");
  marker.className = className;
  marker.hidden = true;
  u.over.append(marker);
  target._setTime = (time) => {
    target._time = time;
    marker.hidden = !Number.isFinite(time);
    if (!marker.hidden) place(u, marker, time);
  };
  if (Number.isFinite(target._time)) target._setTime(target._time);
}

// y limits rounded out to a half. When the data comes within 0.05 of that half, the limit moves
// a quarter further, so the line stays inside the frame (owner, 2026-12-12). 0 is always inside.
export function halfStepLimits(...seriesList) {
  const extent = finiteExtent(...seriesList);
  const dataMin = Math.min(0, extent?.min ?? -1);
  const dataMax = Math.max(0, extent?.max ?? 1);
  let min = Math.floor(dataMin * 2) / 2;
  let max = Math.ceil(dataMax * 2) / 2;
  if (dataMin < 0 && dataMin - min < 0.05) min -= 0.25;
  if (dataMax > 0 && max - dataMax < 0.05) max += 0.25;
  if (max === min) max = min + 0.5;
  return { min, max };
}

// Ticks every half, plus each limit that falls between halves (a quarter past one).
export function halfStepTicks({ min, max }) {
  const ticks = [];
  for (let v = Math.ceil(min * 2) / 2; v <= max + 1e-9; v += 0.5) ticks.push(v);
  if (ticks[0] > min + 1e-9) ticks.unshift(min);
  if (ticks.at(-1) < max - 1e-9) ticks.push(max);
  return ticks;
}

// The x title centred under the plot area, whatever the axes beside it take up. uPlot sizes
// its plot area a moment after it is created, so this waits for that.
export function centerUnderPlot(label, u, tries = 10) {
  const area = u.over.getBoundingClientRect();
  if (!area.width) {
    if (tries > 0 && label.isConnected) requestAnimationFrame(() => centerUnderPlot(label, u, tries - 1));
    return;
  }
  label.style.transform = "";
  label.style.display = "flex";
  label.style.justifyContent = "center";
  label.style.justifySelf = "start";
  label.style.width = `${area.width}px`;
  label.style.marginLeft = "0";
  const box = label.getBoundingClientRect();
  label.style.transform = `translateX(${area.left - box.left}px)`;
}
