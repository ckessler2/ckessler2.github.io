// "Inside easyNNV" on the About page (public site only): the easyNNV folder's files and sizes, read
// live from GitHub (one request to its git tree), as two donut charts (by part, by kind of file),
// each part's subsections, and a tree of what each folder does.

import { el } from "../components/ui.js";

const TREE_URL = "https://api.github.com/repos/ckessler2/ckessler2.github.io/git/trees/main?recursive=1";
const ROOT = "easyNNV/";
const PAGES = ["src/pages/vehicle-page.js", "src/pages/verify-landing-page.js", "src/pages/vehicle-method-page.js", "src/pages/about-size.js"];

/** Which part of the project a file (path inside easyNNV/) belongs to, and its subsection. */
export function partOf(path) {
  if (path.endsWith(".png")) return ["Image", path];
  if (path.startsWith("runner/example/")) return ["Docker runner", "Example specs and networks"];
  if (path.startsWith("runner/")) {
    if (/smoke_test|check_parser|test_adapter/.test(path)) return ["Docker runner", "Runner tests"];
    if (/abcrown/.test(path)) return ["Docker runner", "α,β-CROWN adapter"];
    if (/Dockerfile/.test(path)) return ["Docker runner", "Dockerfile"];
    return ["Docker runner", "Server"];
  }
  if (path.startsWith("tests/")) return ["Tests", path.startsWith("tests/helpers/") ? "Test helpers" : "Unit tests"];
  if (PAGES.includes(path)) return ["easyNNV pages", "Pages"];
  if (path.startsWith("src/vehicle/")) return ["easyNNV pages", "Logic (src/vehicle)"];
  if (path.startsWith("src/onnx/")) return ["easyNNV pages", "ONNX reading"];
  if (path === "css/vehicle.css") return ["easyNNV pages", "Styles"];
  if (path.startsWith("src/") || path.endsWith(".css") || path === "index.html") {
    return ["Site shell", path.endsWith(".css") ? "Styles" : path === "index.html" ? "index.html" : "Shared code"];
  }
  return ["Docs and metadata", path];
}

/** The kind of file, from its name. */
export function kindOf(path) {
  if (path === "runner/vehicle-abcrown") return "Python";
  const ext = path.includes(".") ? path.slice(path.lastIndexOf(".")) : "";
  return (
    { ".js": "JavaScript", ".mjs": "JavaScript", ".py": "Python", ".css": "CSS", ".html": "HTML", ".png": "Image (PNG)", ".md": "Markdown", ".json": "JSON" }[ext] ??
    "Other (shell, VCL, licence…)"
  );
}

/** [[name, bytes], …], largest first. */
function totals(files, key) {
  const sums = new Map();
  for (const f of files) sums.set(key(f), (sums.get(key(f)) ?? 0) + f.size);
  return [...sums].sort((a, b) => b[1] - a[1]);
}

const kb = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(2)} MB` : `${(b / 1000).toFixed(b < 10000 ? 1 : 0)} kB`);
const slot = (i) => `var(--sz-${(i % 8) + 1})`;

/** A donut (2px surface gaps between slices; each slice titled for hover) and its ranked legend. */
function donut(rows, center, sub) {
  const total = rows.reduce((s, r) => s + r[1], 0);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 220 220");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", rows.map(([n, v]) => `${n} ${kb(v)}`).join(", "));
  const [R, r, C] = [100, 62, 110];
  const at = (a, rad) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`;
  let a0 = -Math.PI / 2;
  rows.forEach(([name, value], i) => {
    const a1 = a0 + (value / total) * 2 * Math.PI;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M${at(a0, R)} A${R} ${R} 0 ${large} 1 ${at(a1, R)} L${at(a1, r)} A${r} ${r} 0 ${large} 0 ${at(a0, r)} Z`);
    path.setAttribute("fill", slot(i));
    path.setAttribute("stroke", "var(--panel)");
    path.setAttribute("stroke-width", "2");
    const title = document.createElementNS(ns, "title");
    title.textContent = `${name}: ${kb(value)} (${((100 * value) / total).toFixed(1)}%)`;
    path.append(title);
    svg.append(path);
    a0 = a1;
  });
  for (const [text, y, cls] of [[center, C + 2, "sz-center"], [sub, C + 20, "sz-center-sub"]]) {
    const t = document.createElementNS(ns, "text");
    t.setAttribute("x", C);
    t.setAttribute("y", y);
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("class", cls);
    t.textContent = text;
    svg.append(t);
  }
  const legend = el("ul", "sz-legend");
  rows.forEach(([name, value], i) => {
    const li = el("li");
    const swatch = el("span", "sz-swatch");
    swatch.style.background = slot(i);
    const bar = el("span", "sz-bar");
    const fill = el("i");
    fill.style.width = `${(100 * value) / rows[0][1]}%`;
    fill.style.background = slot(i);
    bar.append(fill);
    li.append(swatch, el("span", "", name), el("span", "sz-kb", kb(value)), el("span", "sz-pct", `${((100 * value) / total).toFixed(1)}%`), bar);
    legend.append(li);
  });
  const chart = el("div", "sz-chart");
  chart.append(svg, legend);
  return chart;
}

// What each part does: [label, paths it covers (prefixes of paths inside easyNNV/), what it does, children?]
const TREE = [
  ["index.html", ["index.html"], "The page shell: the static header search engines read, the software facts and FAQ for search engines, and the start-up script."],
  ["style.css", ["style.css"], "The shared look: colours, fonts, header, tabs, panels and popovers."],
  ["screenshot.png", ["screenshot.png"], "The app's screenshot: shown on this page and as the link preview."],
  ["css/", ["css/"], "Page styles: the editor, toolbar, results and Get started (vehicle.css), and this page's layout (docs.css)."],
  ["src/", ["src/"], "The JavaScript that builds the pages in the browser. No build step: files load as they are.", [
    ["app/", ["src/app/"], "Start-up, the header, tabs, footer and titles, saved settings, and the FAQ reader."],
    ["pages/", ["src/pages/"], "One file per page: the Editor (vehicle-page.js), Get started (verify-landing-page.js), and About (vehicle-method-page.js, with this section in about-size.js)."],
    ["vehicle/", ["src/vehicle/"], "Talking to the Docker server, the examples, reading Vehicle's results and counterexamples, syntax colours, the start and remove commands, and the GPU batch-size suggestion."],
    ["onnx/", ["src/onnx/"], "Reads ONNX network files, to check counterexamples with the network."],
    ["components/", ["src/components/"], "Reusable pieces: popovers, buttons, page layout, file pickers, tabs and downloads."],
    ["lib/", ["src/lib/"], "The pinned ONNX Runtime the page loads (the app serves its own copy)."],
  ]],
  ["runner/", ["runner/"], "Everything that runs on your computer, in Docker.", [
    ["server.py", ["runner/server.py"], "The app's server: serves the page, checks every request (key, origin, host), runs Vehicle, streams results, and stops when the tab closes."],
    ["Dockerfile", ["runner/Dockerfile"], "Builds the three images: Marabou, α,β-CROWN on the CPU, and α,β-CROWN on an NVIDIA GPU."],
    ["vehicle-abcrown, install-abcrown.sh", ["runner/vehicle-abcrown", "runner/install-abcrown.sh"], "The adapter that lets Vehicle use α,β-CROWN, and its install script."],
    ["Image tests", ["runner/smoke_test.py", "runner/check_parser.mjs", "runner/test_adapter.py"], "Run on every image build: the whole app end to end, the page's reading of Vehicle's output, and the adapter."],
    ["example/", ["runner/example/"], "Tiny specifications, networks and a dataset for the tests and the built-in example."],
  ]],
  ["tests/", ["tests/"], "Unit tests for the page's logic (npm test)."],
  ["README.md", ["README.md"], "Developer documentation."],
  ["Other files", ["llms.txt", "CITATION.cff", "LICENSE", "package.json", ".gitignore", ".dockerignore"], "Directions for AI readers, how to cite, the MIT licence, and the test set-up."],
];

function treeNode([label, paths, what, children], files, depth) {
  const size = files.filter((f) => paths.some((p) => f.path === p || (p.endsWith("/") && f.path.startsWith(p)))).reduce((s, f) => s + f.size, 0);
  const row = el("div", "sz-row");
  row.append(el("span", "sz-name", label), el("span", "sz-size", kb(size)), el("span", "sz-what", what));
  if (!children) {
    const leaf = el("div", "sz-leaf");
    leaf.append(row);
    return leaf;
  }
  const details = el("details", "sz-folder");
  details.open = depth < 0;
  const summary = el("summary");
  summary.append(row);
  details.append(summary, ...children.map((c) => treeNode(c, files, depth + 1)));
  return details;
}

function render(box, files) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const parts = totals(files, (f) => partOf(f.path)[0]);
  const subsBox = el("div", "sz-subs");
  parts.forEach(([part], i) => {
    const sub = el("div", "sz-sub");
    sub.style.borderTopColor = slot(i);
    const list = el("ul");
    for (const [name, size] of totals(files.filter((f) => partOf(f.path)[0] === part), (f) => partOf(f.path)[1])) {
      const li = el("li");
      li.append(el("span", "", name), el("span", "", kb(size)));
      list.append(li);
    }
    sub.append(el("h4", "", part), list);
    subsBox.append(sub);
  });
  const tree = el("div", "sz-tree");
  tree.append(...TREE.map((item) => treeNode(item, files, 0)));
  box.replaceChildren(
    el("p", "", `The easyNNV folder in the repository: ${files.length} files, ${kb(total)} in all (read from GitHub just now).`),
    el("h3", "docs-h3", "Size by part"),
    donut(parts, kb(total), `${files.length} files`),
    subsBox,
    el("h3", "docs-h3", "Size by kind of file"),
    donut(totals(files, (f) => kindOf(f.path)), kb(total), "by kind of file"),
    el("h3", "docs-h3", "What each part does"),
    el("p", "sz-note", "Open a folder to see what is in it."),
    tree,
  );
}

/** The section's body: filled in once GitHub answers. */
export function sizeSection() {
  const box = el("div", "sz");
  box.append(el("p", "sz-note", "Reading the file sizes from GitHub…"));
  fetch(TREE_URL)
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then((data) => {
      const files = (data.tree ?? [])
        .filter((t) => t.type === "blob" && t.path.startsWith(ROOT))
        .map((t) => ({ path: t.path.slice(ROOT.length), size: t.size }));
      if (!files.length) throw new Error("no files");
      render(box, files);
    })
    .catch(() => {
      box.replaceChildren(
        el("p", "sz-note", "The file sizes could not be read from GitHub just now (it allows a limited number of requests an hour). Reload the page later to see them."),
      );
    });
  return box;
}
