const diameterInput = document.getElementById("diameter");
const widthInput = document.getElementById("width");
const countInput = document.getElementById("count");
const svgSolidInput = document.getElementById("svg-solid");
const openEndsInput = document.getElementById("open-ends");
const generateButton = document.getElementById("generate");
const exportButton = document.getElementById("export");
const exportSvgButton = document.getElementById("export-svg");
const statusEl = document.getElementById("status");
const previewSvg = document.getElementById("preview");

let latest = null;
let autoGenerateTimer = null;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function normalizeAngle(angle) {
  let wrapped = angle;
  while (wrapped > Math.PI) {
    wrapped -= 2 * Math.PI;
  }
  while (wrapped <= -Math.PI) {
    wrapped += 2 * Math.PI;
  }
  return wrapped;
}

function parseInputs() {
  const diameter = Number(diameterInput.value);
  const width = Number(widthInput.value);
  const count = Number(countInput.value);

  if (!Number.isFinite(diameter) || diameter <= 0) {
    throw new Error("Diameter must be a positive number.");
  }
  if (!Number.isFinite(width) || width <= 0) {
    throw new Error("Filament width must be a positive number.");
  }
  if (width >= diameter) {
    throw new Error("Filament width must be smaller than diameter.");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Number of filaments must be a positive integer.");
  }

  return { diameter, width, count };
}

function sampleBoundary({ diameter, width, count }) {
  const outerRadius = diameter / 2;
  const halfWidth = width / 2;
  const filamentLength = Math.sqrt(outerRadius ** 2 - halfWidth ** 2);
  const tipHalfAngle = Math.atan2(halfWidth, filamentLength);
  const targetStep = Math.max(tipHalfAngle / 16, 2e-5);
  const samplesFromTipResolution = Math.ceil((2 * Math.PI) / targetStep);
  const lowCountBoost = count <= 4 ? 2 : 1;
  const samples = Math.min(
    250000,
    Math.max(2000, count * 80, samplesFromTipResolution * lowCountBoost),
  );
  const points = [];

  for (let i = 0; i < samples; i += 1) {
    const phi = (2 * Math.PI * i) / samples;
    let radius = 0;

    for (let k = 0; k < count; k += 1) {
      const theta = (2 * Math.PI * k) / count;
      const delta = normalizeAngle(phi - theta);
      const cosDelta = Math.cos(delta);
      if (cosDelta <= 1e-12) {
        continue;
      }

      const sinDeltaAbs = Math.abs(Math.sin(delta));
      const fromLength = filamentLength / cosDelta;
      const fromWidth = sinDeltaAbs > 1e-12 ? halfWidth / sinDeltaAbs : Number.POSITIVE_INFINITY;
      const localRadius = Math.min(fromLength, fromWidth);

      if (localRadius > radius) {
        radius = localRadius;
      }
    }

    points.push({
      x: radius * Math.cos(phi),
      y: radius * Math.sin(phi),
    });
  }

  return { points, outerRadius };
}

/**
 * The outline with each filament's outer end left open: one open line per gap, from the outer
 * corner of one filament, round the gap, to the outer corner of the next. Null if the filaments
 * touch at their ends (no gaps).
 */
function openPaths(points, { diameter, width, count }) {
  const outerRadius = diameter / 2;
  const halfWidth = width / 2;
  const tipHalfAngle = Math.atan2(halfWidth, Math.sqrt(outerRadius ** 2 - halfWidth ** 2));
  const spacing = (2 * Math.PI) / count;
  if (spacing <= 2 * tipHalfAngle) {
    return null;
  }

  const n = points.length;
  const step = (2 * Math.PI) / n;
  const corner = (angle) => ({ x: outerRadius * Math.cos(angle), y: outerRadius * Math.sin(angle) });
  const paths = [];
  for (let k = 0; k < count; k += 1) {
    const start = k * spacing + tipHalfAngle; // the outer corner where filament k's end stops
    const end = (k + 1) * spacing - tipHalfAngle; // and where filament k + 1's end starts
    const path = [corner(start)];
    for (let i = Math.floor(start / step) + 1; i * step < end; i += 1) {
      path.push(points[i % n]);
    }
    path.push(corner(end));
    paths.push(path);
  }
  return paths;
}

function pointList(path) {
  return path.map((point) => `${point.x.toFixed(5)},${point.y.toFixed(5)}`).join(" ");
}

function updatePreview(points, outerRadius, paths) {
  const margin = outerRadius * 0.1 + 0.05;
  const extent = outerRadius + margin;
  previewSvg.setAttribute("viewBox", `${-extent} ${-extent} ${2 * extent} ${2 * extent}`);

  previewSvg.replaceChildren();

  const grid = document.createElementNS("http://www.w3.org/2000/svg", "g");
  grid.setAttribute("stroke", "#eef2f8");
  grid.setAttribute("stroke-width", "0.03");
  const axisX = document.createElementNS("http://www.w3.org/2000/svg", "line");
  axisX.setAttribute("x1", String(-extent));
  axisX.setAttribute("y1", "0");
  axisX.setAttribute("x2", String(extent));
  axisX.setAttribute("y2", "0");
  const axisY = document.createElementNS("http://www.w3.org/2000/svg", "line");
  axisY.setAttribute("x1", "0");
  axisY.setAttribute("y1", String(-extent));
  axisY.setAttribute("x2", "0");
  axisY.setAttribute("y2", String(extent));
  grid.append(axisX, axisY);

  previewSvg.append(grid);
  for (const path of paths ?? [points]) {
    const shape = document.createElementNS("http://www.w3.org/2000/svg", paths ? "polyline" : "polygon");
    shape.setAttribute("class", paths ? "outline open" : "outline");
    shape.setAttribute("points", pointList(path));
    previewSvg.append(shape);
  }
}

function makeDxf(points, solidNoOutline, paths) {
  const lines = [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$INSUNITS",
    "70",
    "4",
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "ENTITIES",
  ];

  if (paths) {
    for (const path of paths) {
      lines.push("0", "LWPOLYLINE", "8", "CUT_OUTLINE", "90", String(path.length), "70", "0"); // 0: open
      for (const point of path) {
        lines.push("10", point.x.toFixed(9), "20", point.y.toFixed(9));
      }
    }
  } else if (solidNoOutline) {
    for (let i = 0; i < points.length; i += 1) {
      const first = points[i];
      const second = points[(i + 1) % points.length];
      lines.push(
        "0",
        "SOLID",
        "8",
        "CUT_OUTLINE",
        "10",
        "0.000000000",
        "20",
        "0.000000000",
        "11",
        first.x.toFixed(9),
        "21",
        first.y.toFixed(9),
        "12",
        second.x.toFixed(9),
        "22",
        second.y.toFixed(9),
        "13",
        second.x.toFixed(9),
        "23",
        second.y.toFixed(9),
      );
    }
  } else {
    lines.push(
      "0",
      "LWPOLYLINE",
      "8",
      "CUT_OUTLINE",
      "90",
      String(points.length),
      "70",
      "1",
    );

    for (const point of points) {
      lines.push("10", point.x.toFixed(9), "20", point.y.toFixed(9));
    }
  }

  lines.push("0", "ENDSEC", "0", "EOF");
  return `${lines.join("\n")}\n`;
}

function makeSvg(points, params, solidNoOutline, paths) {
  const outerRadius = params.diameter / 2;
  const margin = outerRadius * 0.1 + 0.05;
  const extent = outerRadius + margin;
  const viewBox = `${-extent} ${-extent} ${2 * extent} ${2 * extent}`;
  const polygonStyle = solidNoOutline
    ? 'fill="#111" stroke="none"'
    : 'fill="none" stroke="#111" stroke-width="0.075"';
  const shapes = paths
    ? paths.map((path) => `  <polyline points="${pointList(path)}" fill="none" stroke="#111" stroke-width="0.075" vector-effect="non-scaling-stroke" />`)
    : [`  <polygon points="${pointList(points)}" ${polygonStyle} vector-effect="non-scaling-stroke" />`];

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${2 * extent}mm" height="${2 * extent}mm">`,
    ...shapes,
    "</svg>",
    "",
  ].join("\n");
}

function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  return filename;
}

function formatRuntimeMs(runtimeMs) {
  if (!Number.isFinite(runtimeMs) || runtimeMs <= 0) {
    return "0";
  }

  return Number(runtimeMs).toPrecision(3);
}

function handleGenerate() {
  const startTime = performance.now();

  try {
    const params = parseInputs();
    const { points, outerRadius } = sampleBoundary(params);
    const paths = openEndsInput.checked ? openPaths(points, params) : null;
    const runtimeMs = performance.now() - startTime;
    updatePreview(points, outerRadius, paths);
    latest = { params, points, paths };
    exportButton.disabled = false;
    exportSvgButton.disabled = false;
    // A filled shape has no lines to leave open, so open ends always export an outline.
    svgSolidInput.disabled = openEndsInput.checked;
    const note = openEndsInput.checked && !paths ? " The filaments touch at their ends, so there are no ends to leave open." : "";
    setStatus(
      `Generated in ${formatRuntimeMs(runtimeMs)} ms: D=${params.diameter} mm, W=${params.width} mm, N=${params.count}.${note}`,
    );
  } catch (error) {
    latest = null;
    exportButton.disabled = true;
    exportSvgButton.disabled = true;
    previewSvg.replaceChildren();
    setStatus(error instanceof Error ? error.message : "Failed to generate outline.", true);
  }
}

function scheduleAutoGenerate() {
  window.clearTimeout(autoGenerateTimer);
  autoGenerateTimer = window.setTimeout(handleGenerate, 120);
}

function handleExport() {
  if (!latest) {
    setStatus("Generate an outline before exporting.", true);
    return;
  }

  const { params, points, paths } = latest;
  const dxfText = makeDxf(points, svgSolidInput.checked, paths);
  const filename = downloadTextFile(
    dxfText,
    `dandelion_D${params.diameter}_W${params.width}_N${params.count}.dxf`,
    "application/dxf",
  );
  setStatus(`Exported ${filename}.`);
}

function handleExportSvg() {
  if (!latest) {
    setStatus("Generate an outline before exporting.", true);
    return;
  }

  const { params, points, paths } = latest;
  const svgText = makeSvg(points, params, svgSolidInput.checked, paths);
  const filename = downloadTextFile(
    svgText,
    `dandelion_D${params.diameter}_W${params.width}_N${params.count}.svg`,
    "image/svg+xml",
  );
  setStatus(`Exported ${filename}.`);
}

generateButton.addEventListener("click", handleGenerate);
exportButton.addEventListener("click", handleExport);
exportSvgButton.addEventListener("click", handleExportSvg);

for (const input of [diameterInput, widthInput, countInput, svgSolidInput, openEndsInput]) {
  input.addEventListener("input", scheduleAutoGenerate);
  input.addEventListener("change", scheduleAutoGenerate);
}

handleGenerate();
