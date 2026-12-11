import { renderMath } from "../app/math.js";
import { evaluateLiEtAlAerodynamics } from "../simulation/nondim-falling-plate-quiescent.js";
import { drawAxisLimitBox, getPlotTheme } from "./plot-utils.js";

// The model's lift, drag and centre-of-pressure curves against the angle of attack α, as three
// stacked plots, with a line at the plate's α at the animation's time.

const CURVES = [
  { key: "C_Lalpha", tex: "C_{\\mathrm{L}}" },
  { key: "C_Dalpha", tex: "C_{\\mathrm{D}}" },
  { key: "epsilon_alpha", tex: "l_{\\mathrm{CP}}/l" },
];

const X_TICKS = [-Math.PI, -Math.PI / 2, 0, Math.PI / 2, Math.PI];
const X_LABELS = ["−π", "−π/2", "0", "π/2", "π"];

/** The plate's angle of attack at each sample, as the model computes it. */
export function angleOfAttack(result, e_x = 0) {
  const { v_xp, v_yp, omega } = result.states;
  return v_xp.map((vx, i) => Math.atan2(v_yp[i] - omega[i] * e_x, vx));
}

// α at a time: interpolated between samples, except across the ±π wrap.
function alphaAtTime(t, alpha, time) {
  const n = t.length;
  if (!n) return NaN;
  if (time <= t[0]) return alpha[0];
  if (time >= t[n - 1]) return alpha[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= time) lo = mid;
    else hi = mid;
  }
  if (Math.abs(alpha[hi] - alpha[lo]) > Math.PI) return alpha[lo];
  const f = (time - t[lo]) / (t[hi] - t[lo] || 1);
  return alpha[lo] + f * (alpha[hi] - alpha[lo]);
}

// Bounds rounded out to one decimal; ticks at the ends and at 0.
function yBounds(values, roomForZero) {
  let min = Math.min(0, ...values);
  let max = Math.max(...values);
  min = Math.floor(min * 10) / 10;
  max = Math.ceil(max * 10) / 10;
  if (max <= min) max = min + 1;
  // 0 gets a label only where the panel is tall enough for three; the faint 0 line stays.
  const ticks = (roomForZero ? [min, 0, max] : [min, max]).filter((v, i, a) => a.indexOf(v) === i);
  return { min, max, ticks };
}

export function renderAeroPlot(target, result, config) {
  const uPlotLib = window.uPlot;
  if (!uPlotLib) {
    target.textContent = "uPlot not loaded.";
    return;
  }
  for (const u of target._uplots ?? []) u.destroy();
  target.replaceChildren();
  target._setTime = null;

  const coefficients = config.aero.coefficients;
  const samples = 721;
  const alphas = Array.from({ length: samples }, (_, i) => -Math.PI + (2 * Math.PI * i) / (samples - 1));
  const rows = alphas.map((a) => evaluateLiEtAlAerodynamics(a, coefficients));
  const alpha = angleOfAttack(result, config.aero.e_x);

  const theme = getPlotTheme(target, { line: "--plot-trajectory" });
  const font = `${theme.fontSize}px ${theme.fontFamily}`;

  const wrap = document.createElement("div");
  wrap.className = "aero-plot";
  target.append(wrap);

  const xAxisSize = 34;
  const labelWidth = 52;
  const width = Math.max(220, Math.floor((target.clientWidth || 300) - labelWidth - 8));
  const total = Math.max(180, (target.clientHeight || 270) - 22);
  const panelHeight = Math.floor((total - xAxisSize) / CURVES.length);

  const plots = CURVES.map((curve, index) => {
    const last = index === CURVES.length - 1;
    const values = rows.map((row) => row[curve.key]);
    const y = yBounds(values, panelHeight >= 84);

    const row = document.createElement("div");
    row.className = "aero-row";
    const label = document.createElement("div");
    label.className = "aero-label math-label";
    label.style.width = `${labelWidth}px`;
    label.style.height = `${panelHeight}px`;
    renderMath(curve.tex, label);
    const host = document.createElement("div");
    host.className = "plot-uplot-host";
    host.style.background = theme.plotBg;
    host.style.color = theme.text;
    row.append(label, host);
    wrap.append(row);

    const u = new uPlotLib(
      {
        width,
        height: panelHeight + (last ? xAxisSize : 0),
        pxAlign: false,
        // The same right padding on all three, so their plot areas line up (the last one's π label needs it).
        padding: [10, 12, last ? 0 : 10, 0],
        legend: { show: false },
        cursor: { show: false, drag: { x: false, y: false } },
        scales: {
          x: { time: false, min: -Math.PI, max: Math.PI },
          y: { min: y.min, max: y.max },
        },
        axes: [
          {
            side: 2,
            show: last,
            size: xAxisSize,
            stroke: theme.axis,
            grid: { show: false },
            ticks: { stroke: theme.axis },
            font,
            splits: () => X_TICKS,
            values: () => X_LABELS,
          },
          {
            side: 3,
            size: 44,
            stroke: theme.axis,
            grid: { show: false },
            ticks: { stroke: theme.axis },
            font,
            splits: () => y.ticks,
            values: (_u, splits) => splits.map((v) => `${v}`),
          },
        ],
        series: [{}, { stroke: theme.line, width: 2 }],
        hooks: {
          draw: [
            (plot) => {
              drawAxisLimitBox(plot, theme.axis);
              // A faint line at 0, so the sign of each curve reads at a glance.
              if (y.min < 0 && y.max > 0) {
                const { ctx, bbox } = plot;
                const yz = plot.valToPos(0, "y", true);
                ctx.save();
                ctx.strokeStyle = theme.axis;
                ctx.globalAlpha = 0.3;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(bbox.left, yz);
                ctx.lineTo(bbox.left + bbox.width, yz);
                ctx.stroke();
                ctx.restore();
              }
            },
          ],
        },
      },
      [alphas, values],
      host,
    );

    const line = document.createElement("div");
    line.className = "plot-time-line";
    const dot = document.createElement("div");
    dot.className = "plot-time-dot";
    line.hidden = dot.hidden = true;
    u.over.append(line, dot);
    return { u, line, dot };
  });

  const caption = document.createElement("div");
  caption.className = "plot-math-x-axis math-label aero-x-label";
  caption.style.marginLeft = `${labelWidth + 44}px`;
  renderMath("\\alpha", caption);
  wrap.append(caption);

  target._uplots = plots.map((p) => p.u);
  target._setTime = (time) => {
    target._time = time;
    const a = alphaAtTime(result.t, alpha, time);
    for (const [index, { u, line, dot }] of plots.entries()) {
      const show = Number.isFinite(a);
      line.hidden = dot.hidden = !show;
      if (!show) continue;
      const x = u.valToPos(a, "x");
      const value = evaluateLiEtAlAerodynamics(a, coefficients)[CURVES[index].key];
      line.style.left = `${x}px`;
      dot.style.left = `${x}px`;
      dot.style.top = `${u.valToPos(value, "y")}px`;
    }
  };
  if (Number.isFinite(target._time)) target._setTime(target._time);
  else target._setTime(result.t[0]);
}
