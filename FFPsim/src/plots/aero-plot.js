import { renderMath } from "../app/math.js";
import { angleOfAttack as modelAngleOfAttack, evaluateLiEtAlAerodynamics } from "../simulation/nondim-falling-plate-quiescent.js";
import { drawAxisLimitBox, finiteExtent, getPlotTheme } from "./plot-utils.js";
import { createLegendItem } from "./state-plot.js";

// The model's lift, drag and centre-of-pressure curves against the angle of attack α, on one
// set of axes, with a line at the plate's α at the animation's time.

const CURVES = [
  { key: "C_Lalpha", tex: "C_{\\mathrm{L}}", dash: [] },
  { key: "C_Dalpha", tex: "C_{\\mathrm{D}}", dash: [7, 4] },
  { key: "epsilon_alpha", tex: "\\ell_{\\mathrm{CP}}/\\ell", dash: [2, 3] },
];

const X_TICKS = [-Math.PI, -Math.PI / 2, 0, Math.PI / 2, Math.PI];
const X_LABELS = ["−π", "−π/2", "0", "π/2", "π"];

/** The plate's angle of attack at each sample, as the model computes it. */
export function angleOfAttack(result, e_x = 0) {
  const { v_xp, v_yp, omega } = result.states;
  return v_xp.map((vx, i) => modelAngleOfAttack(vx, v_yp[i], omega[i], e_x));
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

export function renderAeroPlot(target, result, config) {
  const uPlotLib = window.uPlot;
  if (!uPlotLib) {
    target.textContent = "uPlot not loaded.";
    return;
  }
  target._uplot?.destroy();
  target.replaceChildren();
  target._setTime = null;

  const coefficients = config.aero.coefficients;
  const samples = 721;
  const alphas = Array.from({ length: samples }, (_, i) => -Math.PI + (2 * Math.PI * i) / (samples - 1));
  const rows = alphas.map((a) => evaluateLiEtAlAerodynamics(a, coefficients));
  const series = CURVES.map((curve) => rows.map((row) => row[curve.key]));
  const alpha = angleOfAttack(result, config.aero.e_x);

  const theme = getPlotTheme(target, { c1: "--plot-state-1", c2: "--plot-state-2", c3: "--plot-state-3" });
  const colors = [theme.c1, theme.c2, theme.c3];
  const font = `${theme.fontSize}px ${theme.fontFamily}`;

  // One y axis for all three (owner, 2026-12-11), rounded out to a half. When a curve comes
  // within 0.05 of that half (C_D reaches 1.4996), the limit moves a quarter further, so the
  // line stays inside the frame, and that end gets its own tick (owner, 2026-12-12).
  const extent = finiteExtent(...series);
  const dataMin = Math.min(0, extent?.min ?? -1);
  const dataMax = Math.max(0, extent?.max ?? 1);
  let yMin = Math.floor(dataMin * 2) / 2;
  let yMax = Math.ceil(dataMax * 2) / 2;
  if (dataMin < 0 && dataMin - yMin < 0.05) yMin -= 0.25;
  if (dataMax > 0 && yMax - dataMax < 0.05) yMax += 0.25;
  const yTicks = [];
  for (let v = Math.ceil(yMin * 2) / 2; v <= yMax + 1e-9; v += 0.5) yTicks.push(v);
  if (yTicks[0] > yMin + 1e-9) yTicks.unshift(yMin);
  if (yTicks.at(-1) < yMax - 1e-9) yTicks.push(yMax);

  const wrap = document.createElement("div");
  wrap.className = "plot-math-wrap aero-plot";
  const legend = document.createElement("div");
  legend.className = "plot-math-legend aero-legend";
  legend.append(...CURVES.map((curve, i) => createLegendItem({ color: colors[i], tex: curve.tex, dash: curve.dash })));
  const host = document.createElement("div");
  host.className = "plot-uplot-host";
  host.style.background = theme.plotBg;
  host.style.color = theme.text;
  const xLabel = document.createElement("div");
  xLabel.className = "plot-math-x-axis math-label";
  renderMath("\\alpha", xLabel);
  wrap.append(legend, host, xLabel);
  target.append(wrap);

  const width = Math.max(220, Math.floor((target.clientWidth || 300) - 8));
  const height = Math.max(160, (target.clientHeight || 300) - legend.offsetHeight - xLabel.offsetHeight - 6);

  const u = new uPlotLib(
    {
      width,
      height,
      pxAlign: false,
      padding: [10, 14, 0, 0],
      legend: { show: false },
      cursor: { show: false, drag: { x: false, y: false } },
      scales: {
        x: { time: false, min: -Math.PI, max: Math.PI },
        y: { min: yMin, max: yMax },
      },
      axes: [
        {
          side: 2,
          size: 34,
          stroke: theme.axis,
          grid: { show: false },
          ticks: { stroke: theme.axis },
          font,
          splits: () => X_TICKS,
          values: () => X_LABELS,
        },
        {
          side: 3,
          size: 48,
          stroke: theme.axis,
          grid: { show: false },
          ticks: { stroke: theme.axis },
          font,
          splits: () => yTicks,
          values: (_u, splits) => splits.map((v) => `${v}`),
        },
      ],
      series: [{}, ...CURVES.map((curve, i) => ({ stroke: colors[i], width: 2, dash: curve.dash }))],
      hooks: {
        draw: [
          (plot) => {
            drawAxisLimitBox(plot, theme.axis);
            // A faint line at 0, so the sign of each curve reads at a glance.
            const { ctx, bbox } = plot;
            const yz = plot.valToPos(0, "y", true);
            ctx.save();
            ctx.strokeStyle = theme.axis;
            ctx.globalAlpha = 0.3;
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(bbox.left, yz);
            ctx.lineTo(bbox.left + bbox.width, yz);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    },
    [alphas, ...series],
    host,
  );
  xLabel.style.marginLeft = `${u.bbox.left / devicePixelRatio}px`;

  const line = document.createElement("div");
  line.className = "plot-time-line";
  const dots = CURVES.map(() => {
    const dot = document.createElement("div");
    dot.className = "plot-time-dot";
    return dot;
  });
  u.over.append(line, ...dots);

  target._uplot = u;
  target._setTime = (time) => {
    target._time = time;
    const a = alphaAtTime(result.t, alpha, time);
    const show = Number.isFinite(a);
    for (const node of [line, ...dots]) node.hidden = !show;
    if (!show) return;
    const x = u.valToPos(a, "x");
    const values = evaluateLiEtAlAerodynamics(a, coefficients);
    line.style.left = `${x}px`;
    CURVES.forEach((curve, i) => {
      dots[i].style.left = `${x}px`;
      dots[i].style.top = `${u.valToPos(values[curve.key], "y")}px`;
    });
  };
  target._setTime(Number.isFinite(target._time) ? target._time : result.t[0]);
}
