import { renderMath } from "../app/math.js";
import { addTimeMarker, valueAtTime, niceTicks, drawAxisLimitBox, finiteExtent, getPlotTheme } from "./plot-utils.js";

// labelWidth: the y label and its gap, measured once the label is on the page.
function getPlotSize(target, labelWidth) {
  const containerWidth = Math.max(target.clientWidth || 0, 160);
  const leftAxis = 40;
  const rightAxis = 16;
  const topAxis = 16;
  const bottomAxis = 40;
  const belowPlot = 64; // the x label and the coordinate readout
  // Square, as large as both the width and (when the box has a set height) the height allow.
  const fromHeight = target.clientHeight ? target.clientHeight - topAxis - bottomAxis - belowPlot : Infinity;
  const innerSize = Math.max(120, Math.min(380, containerWidth - leftAxis - rightAxis - labelWidth, fromHeight));
  const width = innerSize + leftAxis + rightAxis;
  const height = innerSize + topAxis + bottomAxis;
  return { width, height, leftAxis, rightAxis };
}

// Equal x and y spans (one unit in x is one unit in y), with both axes ending on a tick
// (owner, 2026-12-11): a round step (1, 2 or 5 × 10ⁿ) giving at most 7 intervals, each axis
// rounded out to multiples of it, and the shorter one widened by whole steps on both sides.
function equalAspectAxes(xValues, yValues) {
  const xe = finiteExtent(xValues) ?? { min: -5, max: 5 };
  const ye = finiteExtent(yValues) ?? { min: -5, max: 0 };
  const span = Math.max(xe.max - xe.min, ye.max - ye.min, 1e-9);
  let power = 10 ** Math.floor(Math.log10(span / 7));
  for (;;) {
    for (const m of [1, 2, 5]) {
      const step = m * power;
      const lo = (v) => step * Math.floor(v / step + 1e-9);
      const hi = (v) => step * Math.ceil(v / step - 1e-9);
      const nx = Math.max(1, Math.round((hi(xe.max) - lo(xe.min)) / step));
      const ny = Math.max(1, Math.round((hi(ye.max) - lo(ye.min)) / step));
      const n = Math.max(nx, ny);
      if (n > 7) continue;
      const widen = (min, count) => {
        const extra = n - count;
        const start = min - Math.floor(extra / 2) * step;
        return Array.from({ length: n + 1 }, (_, i) => Number((start + i * step).toPrecision(12)));
      };
      const xTicks = widen(lo(xe.min), nx);
      const yTicks = widen(lo(ye.min), ny);
      return {
        x: { min: xTicks[0], max: xTicks[n] },
        y: { min: yTicks[0], max: yTicks[n] },
        xTicks,
        yTicks,
      };
    }
    power *= 10;
  }
}

function findNearestTrajectoryIndex(u) {
  const event = u.cursor.event;
  if (!event || typeof event.clientX !== "number" || typeof event.clientY !== "number") {
    return null;
  }

  const rect = u.over.getBoundingClientRect();
  const cursorLeft = event.clientX - rect.left;
  const cursorTop = event.clientY - rect.top;

  if (!Number.isFinite(cursorLeft) || !Number.isFinite(cursorTop)) {
    return null;
  }

  const xSeries = u.data[0] ?? [];
  const ySeries = u.data[1] ?? [];
  const pointCount = Math.min(xSeries.length, ySeries.length);
  if (!pointCount) {
    return null;
  }

  let nearestIndex = null;
  let nearestDistanceSquared = Infinity;

  for (let index = 0; index < pointCount; index += 1) {
    const xValue = xSeries[index];
    const yValue = ySeries[index];
    if (!Number.isFinite(xValue) || !Number.isFinite(yValue)) {
      continue;
    }

    const xPixel = u.valToPos(xValue, "x");
    const yPixel = u.valToPos(yValue, "y");
    const dx = xPixel - cursorLeft;
    const dy = yPixel - cursorTop;
    const distanceSquared = dx * dx + dy * dy;

    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      nearestIndex = index;
    }
  }

  return nearestIndex;
}

export function renderTrajectoryPlot(target, result, { onSeek } = {}) {
  const uPlotLib = window.uPlot;
  if (!uPlotLib) {
    target.textContent = "uPlot not loaded.";
    return;
  }

  target._uplot?.destroy();
  target.replaceChildren();
  target._setTime = null;

  const axes = equalAspectAxes(result.states.x, result.states.y);
  const xAxis = axes.x;
  const yAxis = axes.y;
  const xTicks = axes.xTicks;
  const yTicks = axes.yTicks;
  const theme = getPlotTheme(target, { trajectory: "--plot-trajectory" });
  const axisColor = theme.axis;

  const wrapper = document.createElement("div");
  wrapper.className = "plot-math-wrap";
  wrapper.style.gridTemplateColumns = "auto max-content";
  wrapper.style.width = "max-content";
  wrapper.style.margin = "0 auto";

  const yLabel = document.createElement("div");
  yLabel.className = "plot-math-y-axis math-label";
  renderMath("y", yLabel, { inline: false });

  const plotHost = document.createElement("div");
  plotHost.className = "plot-uplot-host";

  const xLabel = document.createElement("div");
  xLabel.className = "plot-math-x-axis math-label";
  renderMath("x", xLabel, { inline: false });

  const coordReadout = document.createElement("div");
  coordReadout.className = "plot-coord-readout";
  coordReadout.textContent = "x: -, y: -";

  const data = [result.states.x, result.states.y];
  const series = [
    { label: "x", stroke: theme.axis },
    { label: "trajectory", stroke: theme.trajectory, width: 2 },
  ];

  wrapper.append(yLabel, plotHost, xLabel, coordReadout);
  target.append(wrapper);
  const { width, height, leftAxis, rightAxis } = getPlotSize(target, yLabel.getBoundingClientRect().width + 10);
  plotHost.style.width = `${width}px`;
  xLabel.style.transform = `translateX(${(leftAxis - rightAxis) / 2}px)`;

  const opts = {
    width,
    height,
    pxAlign: false,
    legend: { show: false },
    // Drag a box to zoom in x and y; the zoom is widened to a square so x and y keep one scale
    // (owner, 2026-12-10). Reset view returns to the whole path.
    cursor: { drag: { x: true, y: true, uni: 20, setScale: false } },
    scales: {
      x: { min: xAxis.min, max: xAxis.max },
      y: { min: yAxis.min, max: yAxis.max },
    },
    axes: [
      {
        side: 2,
        stroke: axisColor,
        grid: { show: false },
        ticks: { stroke: axisColor },
        size: 48,
        gap: 6,
        font: `${theme.fontSize}px ${theme.fontFamily}`,
        values: (_plot, splits) => splits.map((value) => `${value}`),
        splits: (_u, _i, min, max) => (min === xAxis.min && max === xAxis.max ? xTicks : niceTicks(min, max)),
      },
      {
        side: 3,
        stroke: axisColor,
        grid: { show: false },
        ticks: { stroke: axisColor },
        size: 48,
        gap: 6,
        font: `${theme.fontSize}px ${theme.fontFamily}`,
        values: (_plot, splits) => splits.map((value) => `${value}`),
        splits: (_u, _i, min, max) => (min === yAxis.min && max === yAxis.max ? yTicks : niceTicks(min, max)),
      },
      {
        side: 0,
        stroke: axisColor,
        grid: { show: false },
        size: 16,
        ticks: { show: false },
        values: () => [],
      },
      {
        side: 1,
        stroke: axisColor,
        grid: { show: false },
        size: 16,
        ticks: { show: false },
        values: () => [],
      },
    ],
    series,
    hooks: {
      setSelect: [
        (u) => {
          const { left, top, width: w, height: h } = u.select;
          if (w < 4 && h < 4) return;
          const x0 = u.posToVal(left, "x");
          const x1 = u.posToVal(left + w, "x");
          const y0 = u.posToVal(top + h, "y");
          const y1 = u.posToVal(top, "y");
          const half = Math.max(x1 - x0, y1 - y0) / 2;
          const xc = (x0 + x1) / 2;
          const yc = (y0 + y1) / 2;
          u.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
          u.batch(() => {
            u.setScale("x", { min: xc - half, max: xc + half });
            u.setScale("y", { min: yc - half, max: yc + half });
          });
        },
      ],
      setCursor: [
        (u) => {
          const idx = findNearestTrajectoryIndex(u);
          if (idx == null || idx < 0) {
            coordReadout.textContent = "x: -, y: -";
            return;
          }

          const xValue = u.data[0][idx];
          const yValue = u.data[1][idx];
          coordReadout.textContent = `x: ${Number(xValue).toFixed(4)}, y: ${Number(yValue).toFixed(4)}`;
        },
      ],
      draw: [
        (u) => {
          drawAxisLimitBox(u, axisColor);
          target._setTime?.(target._time);
        },
      ],
    },
  };

  plotHost.style.background = theme.plotBg;
  plotHost.style.fontFamily = theme.fontFamily;
  plotHost.style.fontSize = `${theme.fontSize}px`;
  plotHost.style.color = theme.text;

  const u = new uPlotLib(opts, data, plotHost);
  target._uplot = u;

  // Linked time: a dot at the plate's position; click the path to jump there.
  addTimeMarker(target, u, "plot-time-dot", (plot, dot, time) => {
    dot.style.left = `${plot.valToPos(valueAtTime(result.t, result.states.x, time), "x")}px`;
    dot.style.top = `${plot.valToPos(valueAtTime(result.t, result.states.y, time), "y")}px`;
  });
  // A click (not the end of a zoom drag) on the path jumps there.
  let downAt = null;
  u.over.addEventListener("pointerdown", (event) => {
    downAt = [event.clientX, event.clientY];
  });
  u.over.addEventListener("click", (event) => {
    if (downAt && Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) > 3) return;
    const idx = findNearestTrajectoryIndex(u);
    if (idx != null && idx >= 0) onSeek?.(result.t[idx]);
  });
}
