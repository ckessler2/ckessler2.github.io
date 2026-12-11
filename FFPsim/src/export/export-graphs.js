// Exports the three graphs (Timewise, α, Trajectory) as one picture, SVG or PNG, drawn as
// vector shapes from the plots' current view. The time markers are left out. Always on white,
// with dark axes, so the picture suits a document whatever the page's style.

const AXIS = "#000000";
const COLORS = ["#0072b2", "#d55e00", "#009e73", "#cc79a7"]; // Okabe–Ito, as the plots
const FONT_SIZE = 14;
const LEGEND_H = 24;
const X_LABEL_H = 22;
const Y_LABEL_W = 26;
const GAP = 20;
const PAD = 12;

import { tickWidth } from "../plots/plot-utils.js";

// Labels as [text, "sub"?] parts, so subscripts need no TeX.
const GRAPHS = {
  timewise: {
    legend: [
      { parts: [["v"], ["x′", "sub"]], dash: [] },
      { parts: [["v"], ["y′", "sub"]], dash: [7, 4] },
      { parts: [["ω"]], dash: [2, 3] },
      { parts: [["θ"]], dash: [9, 3, 2, 3] },
    ],
    xLabel: [["t"]],
  },
  aero: {
    legend: [
      { parts: [["C"], ["L", "sub"]], dash: [] },
      { parts: [["C"], ["D", "sub"]], dash: [7, 4] },
      { parts: [["ℓ"], ["CP", "sub"], ["/ℓ"]], dash: [2, 3] },
    ],
    xLabel: [["α"]],
    zeroLine: true,
  },
  trajectory: {
    legend: [],
    xLabel: [["x"]],
    yLabel: [["y"]],
    single: true,
  },
};

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (value) => Number(value.toFixed(2));

function textParts(parts) {
  return parts
    .map(([text, kind]) =>
      kind === "sub"
        ? `<tspan baseline-shift="sub" font-size="${FONT_SIZE * 0.75}">${esc(text)}</tspan>`
        : `<tspan>${esc(text)}</tspan>`,
    )
    .join("");
}

// One graph: legend row, plot area (box, ticks, values, lines), x label; y label on its side.
function graphSvg(u, spec, ox, oy, clipId) {
  const ratio = u.ctx.canvas.width / u.width || 1;
  const left = ox + Y_LABEL_W + u.bbox.left / ratio;
  const top = oy + LEGEND_H + u.bbox.top / ratio;
  const w = u.bbox.width / ratio;
  const h = u.bbox.height / ratio;
  const out = [];
  const stroke = tickWidth(u); // frame and ticks, as on the page

  // Legend, centred over the plot area
  if (spec.legend.length) {
    const itemW = 64;
    let x = left + w / 2 - (spec.legend.length * itemW) / 2;
    spec.legend.forEach((item, i) => {
      const y = oy + LEGEND_H / 2;
      out.push(
        `<line x1="${num(x)}" y1="${num(y)}" x2="${num(x + 22)}" y2="${num(y)}" stroke="${COLORS[i]}" stroke-width="2"${item.dash.length ? ` stroke-dasharray="${item.dash.join(" ")}"` : ""}/>`,
        `<text x="${num(x + 28)}" y="${num(y + 5)}" font-style="italic">${textParts(item.parts)}</text>`,
      );
      x += itemW;
    });
  }

  // Lines, clipped to the plot area
  out.push(`<clipPath id="${clipId}"><rect x="${num(left)}" y="${num(top)}" width="${num(w)}" height="${num(h)}"/></clipPath>`);
  out.push(`<g clip-path="url(#${clipId})" fill="none" stroke-width="2" stroke-linejoin="round">`);
  if (spec.zeroLine) {
    const y0 = top + u.valToPos(0, "y");
    out.push(`<line x1="${num(left)}" y1="${num(y0)}" x2="${num(left + w)}" y2="${num(y0)}" stroke="${AXIS}" stroke-opacity="0.3" stroke-width="1"/>`);
  }
  for (let s = 1; s < u.series.length; s++) {
    const xs = u.data[0];
    const ys = u.data[s];
    const runs = [];
    let run = [];
    for (let i = 0; i < xs.length; i++) {
      if (ys[i] == null || !Number.isFinite(ys[i]) || !Number.isFinite(xs[i])) {
        if (run.length) runs.push(run);
        run = [];
        continue;
      }
      run.push(`${num(left + u.valToPos(xs[i], "x"))},${num(top + u.valToPos(ys[i], "y"))}`);
    }
    if (run.length) runs.push(run);
    const dash = spec.legend[s - 1]?.dash ?? [];
    const color = spec.single ? COLORS[0] : COLORS[s - 1];
    for (const points of runs) {
      out.push(`<polyline points="${points.join(" ")}" stroke="${color}"${dash.length ? ` stroke-dasharray="${dash.join(" ")}"` : ""}/>`);
    }
  }
  out.push("</g>");

  // Frame, ticks and values (bottom and left axes)
  out.push(`<rect x="${num(left)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" fill="none" stroke="${AXIS}" stroke-width="${stroke}"/>`);
  for (const axis of u.axes) {
    if (axis.show === false || axis.ticks?.show === false) continue;
    const splits = axis._splits ?? [];
    const values = axis._values ?? splits;
    const tick = axis.ticks?.size ?? 10;
    const gap = axis.gap ?? 5;
    splits.forEach((value, i) => {
      if (value == null || values[i] == null || values[i] === "") return;
      if (axis.side === 2) {
        const x = left + u.valToPos(value, "x");
        out.push(`<line x1="${num(x)}" y1="${num(top + h)}" x2="${num(x)}" y2="${num(top + h + tick)}" stroke="${AXIS}" stroke-width="${stroke}"/>`);
        out.push(`<text x="${num(x)}" y="${num(top + h + tick + gap + FONT_SIZE)}" text-anchor="middle">${esc(values[i])}</text>`);
      } else if (axis.side === 3) {
        const y = top + u.valToPos(value, "y");
        out.push(`<line x1="${num(left - tick)}" y1="${num(y)}" x2="${num(left)}" y2="${num(y)}" stroke="${AXIS}" stroke-width="${stroke}"/>`);
        out.push(`<text x="${num(left - tick - gap)}" y="${num(y + FONT_SIZE / 3)}" text-anchor="end">${esc(values[i])}</text>`);
      }
    });
  }

  // Axis titles
  const bottom = oy + LEGEND_H + u.height;
  out.push(`<text x="${num(left + w / 2)}" y="${num(bottom + X_LABEL_H - 4)}" text-anchor="middle" font-style="italic">${textParts(spec.xLabel)}</text>`);
  const yParts = spec.yLabel ?? spec.legend.flatMap((item, i) => (i ? [[", "], ...item.parts] : item.parts));
  const yc = top + h / 2;
  out.push(`<text transform="translate(${num(ox + FONT_SIZE)},${num(yc)}) rotate(-90)" text-anchor="middle" font-style="italic">${textParts(yParts)}</text>`);

  return { svg: out.join("\n"), width: Y_LABEL_W + u.width, height: LEGEND_H + u.height + X_LABEL_H };
}

/** The graphs as one SVG document, stacked: Timewise, α, Trajectory. */
export function buildGraphsSvg(plots) {
  const parts = [];
  let y = PAD;
  let width = 0;
  for (const key of ["timewise", "aero", "trajectory"]) {
    const u = plots[key];
    if (!u) continue;
    const graph = graphSvg(u, GRAPHS[key], PAD, y, `clip-${key}`);
    parts.push(`<g>${graph.svg}</g>`);
    y += graph.height + GAP;
    width = Math.max(width, graph.width);
  }
  const W = Math.ceil(width + 2 * PAD);
  const H = Math.ceil(y - GAP + PAD);
  const font = getComputedStyle(document.body).fontFamily.replace(/"/g, "'");
  return {
    width: W,
    height: H,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${font}" font-size="${FONT_SIZE}" fill="${AXIS}">
<rect width="100%" height="100%" fill="#ffffff"/>
${parts.join("\n")}
</svg>`,
  };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1000);
}

export function exportGraphs(plots, format) {
  const { svg, width, height } = buildGraphsSvg(plots);
  if (format === "svg") {
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "ffpsim-graphs.svg");
    return;
  }
  // PNG: draw the SVG on a canvas at twice the size, for sharp text.
  const scale = 2;
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  image.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.drawImage(image, 0, 0);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => blob && downloadBlob(blob, "ffpsim-graphs.png"), "image/png");
  };
  image.src = url;
}
