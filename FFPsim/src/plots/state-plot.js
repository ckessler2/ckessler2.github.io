import { renderMath } from "../app/math.js";
import { addTimeMarker, buildTicks, centerUnderPlot, computeAxisBounds, drawAxisLimitBox, getPlotTheme, halfStepLimits } from "./plot-utils.js";

// The plot fills the window beside its y label (measured once the label is on the page).
function getPlotSize(target, labelWidth, compact) {
  const containerWidth = target.clientWidth || target.parentElement?.clientWidth || 0;
  const width = Math.max(Math.floor(containerWidth - labelWidth - 16), 220);
  // In a box with a set height, fill it (leaving room for the t label and the legend).
  // Compact (a strip under the 3D view): no t label, the legend floats over the plot.
  if (compact) return { width, height: Math.max(80, (target.clientHeight || 140) - 22) };
  const height = target.clientHeight
    ? Math.max(160, target.clientHeight - 72)
    : Math.max(220, Math.min(340, Math.round(width * 0.75)));
  return { width, height };
}

// Each line has its own dash as well as its colour, so they differ without colour too.
const DASHES = { vx: [], vy: [7, 4], omega: [2, 3], theta: [9, 3, 2, 3] };

export function createLegendItem({ color, tex, dash = [] }) {
  const item = document.createElement("div");
  item.className = "plot-math-legend-item";

  const swatch = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  swatch.setAttribute("class", "plot-math-swatch");
  swatch.setAttribute("viewBox", "0 0 22 4");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", "0");
  line.setAttribute("x2", "22");
  line.setAttribute("y1", "2");
  line.setAttribute("y2", "2");
  line.setAttribute("stroke", color);
  line.setAttribute("stroke-width", "2");
  if (dash.length) line.setAttribute("stroke-dasharray", dash.join(" "));
  swatch.append(line);

  const label = document.createElement("span");
  label.className = "plot-math-label math-label";
  renderMath(tex, label);

  item.append(swatch, label);
  return item;
}

// θ wrapped into (−π, π], so a tumbling plate keeps the plot's scale (owner, 2026-12-11). The
// sample after each wrap is left out (null), so no line jumps across the plot.
function wrappedTheta(theta) {
  const wrapped = theta.map((value) => value - 2 * Math.PI * Math.round(value / (2 * Math.PI)));
  return wrapped.map((value, i) => (i > 0 && Math.abs(value - wrapped[i - 1]) > Math.PI ? null : value));
}

export function renderStatePlot(target, result, { onSeek, compact = false } = {}) {
  const uPlotLib = window.uPlot;
  if (!uPlotLib) {
    target.textContent = "uPlot not loaded.";
    return;
  }

  target._uplot?.destroy();
  target.replaceChildren();
  target._setTime = null;

  const theta = wrappedTheta(result.states.theta);
  const xAxis = computeAxisBounds(result.t);
  // y limits as the α plot's: rounded out to a half, a quarter more when a line comes close
  // (owner, 2026-12-12).
  const yAxis = halfStepLimits(
    result.states.v_xp,
    result.states.v_yp,
    result.states.omega,
    theta.map((v) => v ?? NaN),
  );
  const xTicks = buildTicks(xAxis);
  // Every whole number, plus each limit that isn't one (−1.5 by default; owner, 2026-12-12)
  const yTicks = [];
  for (let v = Math.ceil(yAxis.min); v <= yAxis.max; v += 1) yTicks.push(v);
  if (yTicks[0] !== yAxis.min) yTicks.unshift(yAxis.min);
  if (yTicks.at(-1) !== yAxis.max) yTicks.push(yAxis.max);
  const theme = getPlotTheme(target, {
    vx: "--plot-state-1",
    vy: "--plot-state-2",
    omega: "--plot-state-3",
    theta: "--plot-state-4",
  });
  const axisColor = theme.axis;

  const wrapper = document.createElement("div");
  wrapper.className = "plot-math-wrap";

  const yLabel = document.createElement("div");
  yLabel.className = "plot-math-y-axis math-label";
  yLabel.style.position = "relative";
  yLabel.style.zIndex = "2";
  // Full size: no y label, the legend below names each line. The strip has room only beside the plot.
  if (compact) renderMath("v_{x'},\\,v_{y'},\\,\\omega,\\,\\theta", yLabel);

  const plotHost = document.createElement("div");
  plotHost.className = "plot-uplot-host";
  plotHost.style.marginLeft = "-10px";
  plotHost.style.position = "relative";
  plotHost.style.zIndex = "1";

  const xLabel = document.createElement("div");
  xLabel.className = "plot-math-x-axis math-label";
  renderMath("t", xLabel, { inline: false });

  const legend = document.createElement("div");
  legend.className = "plot-math-legend";
  legend.append(
    createLegendItem({ color: theme.vx, tex: "v_{x'}", dash: DASHES.vx }),
    createLegendItem({ color: theme.vy, tex: "v_{y'}", dash: DASHES.vy }),
    createLegendItem({ color: theme.omega, tex: "\\omega", dash: DASHES.omega }),
    createLegendItem({ color: theme.theta, tex: "\\theta", dash: DASHES.theta }),
  );

  wrapper.append(yLabel, plotHost, xLabel, legend);
  target.append(wrapper);
  const { width, height } = getPlotSize(target, yLabel.getBoundingClientRect().width, compact);

  const opts = {
    width,
    height,
    pxAlign: false,
    legend: { show: false },
    scales: {
      x: { min: xAxis.min, max: xAxis.max },
      y: { min: yAxis.min, max: yAxis.max },
    },
    axes: [
      {
        side: 2,
        ...(compact ? { size: 34 } : {}),
        stroke: axisColor,
        grid: { show: false },
        ticks: { stroke: axisColor },
        font: `${theme.fontSize}px ${theme.fontFamily}`,
        values: (_plot, splits) => splits.map((value) => `${value}`),
        splits: () => xTicks,
      },
      {
        side: 3,
        stroke: axisColor,
        grid: { show: false },
        ticks: { stroke: axisColor },
        font: `${theme.fontSize}px ${theme.fontFamily}`,
        values: (_plot, splits) => splits.map((value) => `${value}`),
        splits: () => yTicks,
      },
      {
        side: 0,
        stroke: axisColor,
        grid: { show: false },
        ticks: { show: false },
        values: () => [],
        size: 14,
      },
      {
        side: 1,
        stroke: axisColor,
        grid: { show: false },
        ticks: { show: false },
        values: () => [],
        size: 14,
      },
    ],
    series: [
      { label: "t", stroke: theme.axis },
      { label: "vx", stroke: theme.vx, width: 2, dash: DASHES.vx },
      { label: "vy", stroke: theme.vy, width: 2, dash: DASHES.vy },
      { label: "omega", stroke: theme.omega, width: 2, dash: DASHES.omega },
      { label: "theta", stroke: theme.theta, width: 2, dash: DASHES.theta },
    ],
    hooks: {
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

  const data = [
    result.t,
    result.states.v_xp,
    result.states.v_yp,
    result.states.omega,
    theta,
  ];

  const u = new uPlotLib(opts, data, plotHost);
  target._uplot = u;
  centerUnderPlot(xLabel, u);

  // Linked time: a vertical line at the animation's time; click to jump to a time.
  addTimeMarker(target, u, "plot-time-line", (plot, line, time) => {
    line.style.left = `${plot.valToPos(time, "x")}px`;
  });
  // A click, not the end of a zoom drag, jumps to that time.
  let downAt = null;
  u.over.addEventListener("pointerdown", (event) => {
    downAt = event.clientX;
  });
  u.over.addEventListener("click", (event) => {
    if (downAt != null && Math.abs(event.clientX - downAt) > 3) return;
    const time = u.posToVal(u.cursor.left, "x");
    if (Number.isFinite(time)) onSeek?.(Math.min(Math.max(time, result.t[0]), result.t.at(-1)));
  });
}
