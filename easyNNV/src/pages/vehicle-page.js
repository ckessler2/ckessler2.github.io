import { el, info, hint, statusPill, emptyState, button, popover, copyButton } from "../components/ui.js";
import { readFileBytes } from "../components/file-input.js";
import { downloadTextFile } from "../components/download.js";
import {
  runner,
  subscribe,
  stopApp,
  runJob,
  cancelJob,
  IN_APP,
  buildCommand,
  imageRef,
} from "../vehicle/runner-client.js";
import { displayText, verdictLabel } from "../vehicle/output.js";
import { jobResults } from "../vehicle/results.js";
import { suggestedBatchSize } from "../vehicle/gpu.js";
import { EXAMPLES, EXAMPLE_GROUPS, TUTORIAL_COMMIT, TUTORIAL_REPO, fetchExample } from "../vehicle/examples.js";
import { renderVerifyLanding } from "./verify-landing-page.js";
import { highlightVehicle } from "../vehicle/highlight.js";
import { asMatrix, confirmCounterexample, datasetMatrix, drawMatrix, parseIdx } from "../vehicle/counterexample.js";

// Verify Run tab in the app (served by the Docker container; on the public site this tab is the
// landing page, verify-landing-page.js): a .vcl editor beside the result. The toolbar holds the
// main action (Verify / Cancel), the specification's inputs and the app's status. When the app is
// not reachable (no key, stopped), the result pane says what to do. Vehicle's output is read into one
// row per property; the raw text stays available under "Full output".
//
// Typing never redraws the editor: runner events, streamed output and edits update the toolbar
// and the result pane in place (current.refresh), so the editor keeps focus and selection.

const METHOD = "#/verify-method";
// The backends Vehicle can drive here: what each is, its options' defaults and its command-line
// flags (the server checks them again, runner/server.py). An image has Marabou, and alpha-beta-CROWN
// only in its larger variant (runner/Dockerfile).
const SOLVERS = {
  Marabou: {
    label: "Marabou",
    about: "Exact (SMT-based) and light. Strong on small networks; can be slow on large ones.",
    executable: "Marabou",
    defaults: { workers: 1, queryTimeout: 0, snc: false, seed: 1, tightening: "deeppoly" },
    flags: { workers: "--num-workers", queryTimeout: "--timeout", snc: "--snc", seed: "--seed", tightening: "--tightening-strategy" },
  },
  "alpha-beta-CROWN": {
    label: "α,β-CROWN",
    about:
      "Bound propagation with branch and bound (winner of VNN-COMP 2021–2025), here on the CPU. Each query first starts PyTorch (a few seconds), so on small networks, like the tutorial's, Marabou is faster. Worth trying on larger networks, or where Marabou times out.",
    executable: "/opt/abcrown/vehicle-abcrown",
    defaults: { queryTimeout: 360, batchSize: 64, seed: 100 },
    flags: { queryTimeout: "--timeout", batchSize: "--batch_size", seed: "--seed" },
  },
};
const solverInfo = (name) => SOLVERS[name] ?? SOLVERS.Marabou;
const BATCH_HELP =
  "Branch-and-bound splits α,β-CROWN bounds at once (its --batch_size). Its default, 64, suits the CPU; on a GPU, larger keeps the GPU busy. Rough starting points for small networks such as the tutorial's: 8 GB GPU 2048; 11–12 GB (GTX 1080 Ti, RTX 3060, RTX 4070) 4096; 16 GB (RTX 4070 Ti Super, RTX 4080) 8192; 24 GB (RTX 3090, RTX 4090) 16384. Use about a quarter of that for large convolutional networks. If a query fails with “out of memory”, halve it.";

/** The solver's description, saying where α,β-CROWN runs in this image. */
function solverAbout(name) {
  const v = runner.info?.versions ?? {};
  if (name !== "alpha-beta-CROWN" || v.variant !== "abcrown-gpu") return solverInfo(name).about;
  return v.gpu
    ? `Bound propagation with branch and bound (winner of VNN-COMP 2021–2025), on your ${v.gpuName ?? "NVIDIA GPU"}. Each query first starts PyTorch (a few seconds).`
    : `Bound propagation with branch and bound (winner of VNN-COMP 2021–2025). It runs on the CPU here: ${v.gpuNote ?? "no usable GPU was found"}.`;
}
/** The solvers this image has (one per image version); form.solver is kept to one of them. */
const availableSolvers = () => runner.info?.solvers ?? ["Marabou"];
function useAvailableSolver() {
  const available = availableSolvers();
  if (available.length && !available.includes(form.solver)) form.solver = available[0];
  return form.solver;
}
/** The current backend's options that differ from its defaults (only these are sent). */
const changedOptions = () => {
  const { defaults } = solverInfo(form.solver);
  return Object.fromEntries(Object.entries(form.solverOptions[form.solver] ?? {}).filter(([k, v]) => defaults[k] !== v));
};

const form = {
  specification: "",
  networks: {}, // name -> { fileName, bytes }
  datasets: {}, // name -> { fileName, bytes, extension }
  parameters: {}, // name -> text
  timeout: 600,
  solver: "Marabou",
  solverOptions: Object.fromEntries(Object.entries(SOLVERS).map(([n, s]) => [n, { ...s.defaults }])), // per backend
  skip: new Set(), // declared properties not to verify (empty: verify all)
  exampleLoaded: false,
  loading: null, // title of the example being fetched
  error: null,
};

/** Declared properties that will be verified. */
const selectedProperties = (found) => found.properties.filter((name) => !form.skip.has(name));

const view = {
  pane: "results", // results | queries (the query tree, after Compile or during Verify)
  queryProperty: null, // the property (or dataset element) shown under Queries
  queryOpen: null, // "property#id" of the query file shown
  fullOutputOpen: false,
  expanded: new Map(), // property name -> open
};

let lastRun = null; // { signature, properties, job, info, memory, started } of the latest Verify
let current = null; // { page, refresh, setSpec, focusLine } of the latest render

subscribe(() => {
  if (current && document.body.contains(current.page)) current.refresh();
});

/** Networks, datasets, parameters and properties declared in a specification (comments ignored). */
export function declarations(specification) {
  const text = specification.replace(/\{-[\s\S]*?-\}/g, " ").replace(/--.*$/gm, "");
  const found = { networks: [], datasets: [], parameters: [], properties: [] };
  const pattern = /@(network|dataset|parameter|property)\s*(\([^)]*\))?\s+([A-Za-z_][A-Za-z0-9_']*)\s*:/g;
  for (const [, kind, options, name] of text.matchAll(pattern)) {
    if (kind === "parameter" && options && /infer\s*=\s*True/.test(options)) continue; // inferred from data
    const list = found[kind === "property" ? "properties" : `${kind}s`];
    if (!list.includes(name)) list.push(name);
  }
  return found;
}

function missingInputs(found) {
  const missing = [];
  if (!form.specification.trim()) missing.push("a specification");
  for (const name of found.networks) if (!form.networks[name]) missing.push(`network ${name}`);
  for (const name of found.datasets) if (!form.datasets[name]) missing.push(`dataset ${name}`);
  for (const name of found.parameters) if (!form.parameters[name]) missing.push(`parameter ${name}`);
  if (found.properties.length && !selectedProperties(found).length) missing.push("a property");
  // The server takes this much in files per run (all together); say so before uploading.
  const maxMB = runner.info?.maxFilesMB ?? 200;
  const bytes = [...found.networks.map((n) => form.networks[n]), ...found.datasets.map((n) => form.datasets[n])]
    .reduce((sum, file) => sum + (file?.bytes?.length ?? 0), 0);
  if (bytes > maxMB * 1e6) missing.push(`files under ${maxMB} MB in total (now ${Math.round(bytes / 1e6)} MB)`);
  return missing;
}

/** What a run depends on, to tell when a shown result is out of date. */
function signature(found) {
  const file = (f) => (f ? `${f.fileName}:${f.bytes.length}` : null);
  return JSON.stringify({
    s: form.specification,
    n: found.networks.map((n) => file(form.networks[n])),
    d: found.datasets.map((n) => file(form.datasets[n])),
    p: found.parameters.map((n) => form.parameters[n] ?? ""),
    y: selectedProperties(found),
  });
}

const isRunning = () => runner.job?.status === "running";
const isConnected = () => runner.connection === "connected";

function canVerify(found = declarations(form.specification)) {
  return isConnected() && !isRunning() && missingInputs(found).length === 0;
}

/** Verify (mode "verify") or only compile to queries (mode "compile"). */
function verify(mode = "verify") {
  const found = declarations(form.specification);
  if (!canVerify(found)) return;
  const chosen = selectedProperties(found);
  view.expanded.clear();
  view.fullOutputOpen = false;
  view.outputScroll = null;
  view.pane = mode === "compile" ? "queries" : "results";
  view.queryProperty = null;
  view.queryOpen = null;
  useAvailableSolver();
  const changed = changedOptions();
  const pick = (all, names) => Object.fromEntries(names.map((n) => [n, all[n]]));
  const job = {
    specification: form.specification,
    networks: pick(form.networks, found.networks),
    datasets: pick(form.datasets, found.datasets),
    parameters: pick(form.parameters, found.parameters),
    properties: chosen.length < found.properties.length ? chosen : [],
    timeout: form.timeout,
    solver: form.solver,
    solverOptions: changed,
  };
  lastRun = {
    mode,
    signature: signature(found),
    properties: chosen,
    job,
    info: runner.info,
    limits: runner.info?.limits ?? null,
    started: new Date().toISOString(),
  };
  runJob(job, scheduleOutput, mode);
}

// Streamed output: redraw the result pane at most once per frame.
let outputFrame = 0;
function scheduleOutput() {
  if (outputFrame) return;
  outputFrame = requestAnimationFrame(() => {
    outputFrame = 0;
    if (current && document.body.contains(current.page)) current.refreshOutput();
  });
}

async function loadExample(example = EXAMPLES[0]) {
  form.loading = example.title;
  form.error = null;
  current?.refresh();
  try {
    const loaded = await fetchExample(example);
    form.specification = loaded.specification;
    form.networks = loaded.networks;
    form.datasets = loaded.datasets;
    form.parameters = loaded.parameters;
    const declared = declarations(loaded.specification).properties;
    form.skip = new Set(loaded.properties ? declared.filter((name) => !loaded.properties.includes(name)) : []);
    if (loaded.timeout) form.timeout = loaded.timeout;
  } catch (error) {
    form.error = `Could not load the example “${example.title}”: ${error.message}`;
  }
  form.loading = null;
  form.exampleLoaded = true;
  current?.setSpec(form.specification);
  current?.refresh();
}

function closePopovers() {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
}

/** Keep open popover panels inside the viewport (they are placed below their button). */
function fitPopovers(root) {
  requestAnimationFrame(() => {
    for (const panel of root.querySelectorAll(".popover-panel:not([hidden])")) {
      panel.style.transform = "";
      const rect = panel.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      let shift = 0;
      if (rect.right > width - 8) shift = width - 8 - rect.right;
      if (rect.left + shift < 8) shift = 8 - rect.left;
      if (shift) panel.style.transform = `translateX(${Math.round(shift)}px)`;
    }
  });
}

function hiddenFileInput(accept, onFile) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.hidden = true;
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    input.value = "";
    if (file) await onFile(file);
  });
  return input;
}

function versionOf(text) {
  return /\d+(\.\d+)+/.exec(text ?? "")?.[0] ?? text ?? "?";
}

// ---- toolbar ----------------------------------------------------------------------------------

function buildToolbar() {
  const bar = el("div", "vw-toolbar");

  // Main action: one button whose meaning follows the state.
  const primary = el("button", "run-button vw-primary");
  primary.type = "button";
  primary.addEventListener("click", () => {
    if (isRunning()) cancelJob();
    else if (isConnected()) verify();
  });
  const needs = el("span", "vw-needs");
  const compile = el("button", "secondary-button vw-tool vw-compile", "Compile");
  compile.type = "button";
  compile.title = "Compile to solver queries without solving them, and show them under Queries";
  compile.addEventListener("click", () => verify("compile"));

  // Open: the example or a .vcl file.
  const vclInput = hiddenFileInput(".vcl,text/plain", async (file) => {
    form.specification = await file.text();
    form.error = null;
    current?.setSpec(form.specification);
  });
  const menuItem = (text, onClick) => {
    const item = el("button", "vw-menu-item", text);
    item.type = "button";
    item.addEventListener("click", () => {
      closePopovers();
      onClick();
    });
    return item;
  };
  const openButton = el("button", "secondary-button vw-tool", "Open ▾");
  const externalLink = (text, href) => {
    const a = el("a", "inline-link", text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  };
  const exampleList = el("div", "vw-example-list");
  for (const group of EXAMPLE_GROUPS) {
    const heading = el("p", "vw-example-group", group.title);
    if (group.href) heading.append(" ", externalLink("↗", group.href));
    exampleList.append(heading);
    for (const example of group.examples) {
      const item = menuItem(example.title, () => loadExample(example));
      item.classList.add("vw-example-item");
      item.append(el("span", "vw-example-detail", example.detail));
      exampleList.append(item);
    }
  }
  const source = el("p", "vw-menu-note");
  source.append(
    "From the ",
    externalLink("Vehicle tutorial ↗", `${TUTORIAL_REPO}/tree/${TUTORIAL_COMMIT}`),
    " on GitHub.",
  );
  const openMenu = popover(openButton, [
    menuItem("Open .vcl file…", () => vclInput.click()),
    el("hr", "vw-menu-rule"),
    el("p", "vw-panel-title", "Examples"),
    exampleList,
    source,
  ]);

  // Which declared properties to verify.
  const propsButton = el("button", "secondary-button vw-tool");
  const propsPanel = el("div", "vw-props-panel");
  const propsMenu = popover(propsButton, propsPanel);
  let propsShown = null;

  // Inputs the specification declares.
  const inputsButton = el("button", "secondary-button vw-tool");
  const inputsPanel = el("div", "vw-inputs-panel");
  const inputsMenu = popover(inputsButton, inputsPanel);
  let inputsShown = null;

  // Time limit.
  // Settings: the run's time limit and the solver with its options, in one menu.
  const settingsButton = el("button", "secondary-button vw-tool");
  const timeInput = document.createElement("input");
  timeInput.type = "number";
  timeInput.id = "vw-timeout";
  timeInput.min = "1";
  timeInput.className = "vw-number";
  timeInput.value = String(form.timeout);
  const timeHint = hint("");
  timeInput.addEventListener("change", () => {
    const max = runner.info?.maxTimeout ?? 3600;
    form.timeout = Math.max(1, Math.min(max, Math.trunc(Number(timeInput.value) || 600)));
    timeInput.value = String(form.timeout);
    update();
  });
  const timeLabel = el("label", "vw-field-label", "Time limit for the run (s)");
  timeLabel.htmlFor = "vw-timeout";

  // Solver: the backend and its options.
  const solverPanel = el("div", "vw-solver-panel");
  const timeRow = el("div", "vw-solver-row");
  timeLabel.className = "";
  timeRow.append(timeLabel, timeInput);
  const settingsPanel = el("div", "vw-solver-panel");
  settingsPanel.append(el("p", "vw-panel-title", "Run"), timeRow, timeHint, solverPanel);
  const settingsMenu = popover(settingsButton, settingsPanel);
  let panelSolvers = "";
  function renderSolverPanel() {
    const available = availableSolvers();
    useAvailableSolver();
    panelSolvers = available.join();
    const o = form.solverOptions[form.solver];
    const row = (label, control, help) => {
      const wrap = el("label", "vw-solver-row");
      wrap.append(el("span", "", label), control);
      if (help) wrap.append(info(help));
      return wrap;
    };
    const number = (key, min, max) => {
      const input = document.createElement("input");
      input.type = "number";
      input.min = String(min);
      input.max = String(max);
      input.className = "vw-number";
      input.value = String(o[key]);
      input.addEventListener("change", () => {
        o[key] = Math.max(min, Math.min(max, Math.trunc(Number(input.value) || 0)));
        input.value = String(o[key]);
        update();
      });
      return input;
    };
    const backend = document.createElement("select");
    for (const [name, solver] of Object.entries(SOLVERS)) {
      const has = available.includes(name);
      const option = el("option", "", has ? solver.label : `${solver.label} (not in this version)`);
      option.value = name;
      option.disabled = !has;
      option.selected = name === form.solver;
      backend.append(option);
    }
    backend.addEventListener("change", () => {
      form.solver = backend.value;
      renderSolverPanel();
      update();
    });
    const reset = el("button", "vw-link-button", "Defaults");
    reset.type = "button";
    reset.addEventListener("click", () => {
      form.solverOptions[form.solver] = { ...solverInfo(form.solver).defaults };
      renderSolverPanel();
      update();
    });
    const rows = [];
    if (form.solver === "Marabou") {
      const snc = document.createElement("input");
      snc.type = "checkbox";
      snc.checked = o.snc;
      snc.addEventListener("change", () => {
        o.snc = snc.checked;
        update();
      });
      const tightening = document.createElement("select");
      for (const name of ["deeppoly", "sbt", "none"]) {
        const option = el("option", "", name);
        option.selected = name === o.tightening;
        tightening.append(option);
      }
      tightening.addEventListener("change", () => {
        o.tightening = tightening.value;
        update();
      });
      rows.push(
        row("Threads", number("workers", 1, 64), "Marabou's --num-workers."),
        row("Query time limit (s)", number("queryTimeout", 0, 86400), "Per query; 0 for none. The run's own time limit still applies."),
        row("Split and conquer", snc, "Marabou's --snc mode: splits the input region, often faster on hard queries."),
        row("Bound tightening", tightening, "deeppoly (default), sbt (symbolic), or none."),
        row("Seed", number("seed", 0, 2 ** 31), "Marabou's random seed."),
      );
    } else {
      const v = runner.info?.versions ?? {};
      const suggested = v.gpu ? suggestedBatchSize(v.gpuMemoryGB) : null;
      const batch = number("batchSize", 1, 1_000_000);
      rows.push(
        row("Query time limit (s)", number("queryTimeout", 1, 86400), "Per query (its --timeout; default 360). The run's own time limit still applies."),
        row("Batch size", batch, BATCH_HELP),
        row("Seed", number("seed", 0, 2 ** 31), "α,β-CROWN's random seed (for its attacks)."),
      );
      if (suggested && o.batchSize !== suggested) {
        // e.g. "Suggested for your NVIDIA GeForce RTX 4070 Ti SUPER (16 GB): 8192 · Use"
        const tip = el("p", "vw-solver-about", `Suggested batch size for your ${v.gpuName} (${Math.round(v.gpuMemoryGB)} GB): ${suggested} `);
        const use = el("button", "vw-link-button", "Use");
        use.type = "button";
        use.addEventListener("click", () => {
          o.batchSize = suggested;
          renderSolverPanel();
          update();
        });
        tip.append(use);
        rows.push(tip);
      }
    }
    const missing = Object.keys(SOLVERS).filter((n) => !available.includes(n)).map((n) => SOLVERS[n].label);
    solverPanel.replaceChildren(
      el("p", "vw-panel-title vw-panel-gap", "Solver"),
      row(
        "Backend",
        backend,
        missing.length
          ? `Each version of easyNNV has one solver. For ${missing.join(" or ")}, start that version instead (Get started, Solvers).`
          : "Vehicle compiles each property into queries, and the backend solves them.",
      ),
      el("p", "vw-solver-about", solverAbout(form.solver)),
      ...rows,
      reset,
    );
  }
  renderSolverPanel();

  // Runner status.
  const pillButton = el("button", "vw-pill-button");
  pillButton.setAttribute("aria-label", "Runner status");
  const pillPanel = el("div", "vw-pill-panel");
  const pillMenu = popover(pillButton, pillPanel, { align: "end" });

  // On wide screens the tools sit above the editor and the main action above the result pane.
  const tools = el("div", "vw-tools");
  tools.append(openMenu, inputsMenu, propsMenu, settingsMenu, vclInput);
  const actions = el("div", "vw-actions");
  actions.append(primary, compile, needs, el("span", "vw-spacer"), pillMenu);
  bar.append(tools, actions);

  function renderPropsPanel(found) {
    if (!found.properties.length) {
      propsPanel.replaceChildren(el("p", "", "No @property declared."));
      return;
    }
    const boxes = found.properties.map((name) => {
      const row = el("label", "vw-prop-row");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !form.skip.has(name);
      box.addEventListener("change", () => {
        if (box.checked) form.skip.delete(name);
        else form.skip.add(name);
        update();
        current?.refreshOutput();
      });
      row.append(box, el("span", "", name));
      return { row, box, name };
    });
    const setAll = (on) => {
      form.skip = new Set(on ? [] : found.properties);
      for (const b of boxes) b.box.checked = on;
      update();
      current?.refreshOutput();
    };
    const all = button("All", { onClick: () => setAll(true) });
    const none = button("None", { onClick: () => setAll(false) });
    all.classList.add("vw-small");
    none.classList.add("vw-small");
    const head = el("div", "vw-props-head");
    head.append(el("p", "vw-panel-title", "Properties to verify"), all, none);
    const list = el("div", "vw-props-list");
    list.append(...boxes.map((b) => b.row));
    propsPanel.replaceChildren(head, list);
  }
  bar.addEventListener("click", () => fitPopovers(bar), true); // capture: popover buttons stop propagation

  function renderInputsPanel(found) {
    const parts = [];
    const fileRow = (kind, name, chosen, accept, onFile) => {
      const row = el("div", "vw-input-row");
      const input = hiddenFileInput(accept, async (file) => {
        await onFile(file);
        inputsShown = null; // redraw the panel with the new file name
        current?.refresh();
      });
      const choose = button(chosen ? "Change…" : "Choose…", { onClick: () => input.click() });
      choose.classList.add("vw-small");
      choose.setAttribute("aria-label", `Choose ${kind} ${name}`);
      const state = el("span", chosen ? "vw-input-file" : "vw-input-file is-missing", chosen ? chosen.fileName : "not loaded");
      row.append(el("span", "vw-input-name", `${chosen ? "✓" : "✗"} ${name}`), state, choose, input);
      return row;
    };
    if (found.networks.length) {
      parts.push(el("p", "vw-panel-title", "Networks (.onnx)"));
      for (const name of found.networks) {
        parts.push(
          fileRow("network", name, form.networks[name], ".onnx", async (file) => {
            form.networks[name] = { fileName: file.name, bytes: await readFileBytes(file) };
          }),
        );
      }
    }
    if (found.datasets.length) {
      parts.push(el("p", "vw-panel-title", "Datasets"));
      for (const name of found.datasets) {
        parts.push(
          fileRow("dataset", name, form.datasets[name], ".idx", async (file) => {
            const extension = (file.name.split(".").pop() ?? "").toLowerCase();
            form.datasets[name] = { fileName: file.name, bytes: await readFileBytes(file), extension };
          }),
        );
      }
    }
    if (found.parameters.length) {
      parts.push(el("p", "vw-panel-title", "Parameters"));
      for (const name of found.parameters) {
        const row = el("label", "vw-input-row");
        const input = document.createElement("input");
        input.type = "text";
        input.className = "vw-param";
        input.value = form.parameters[name] ?? "";
        input.placeholder = "number, True or False";
        input.addEventListener("input", () => {
          form.parameters[name] = input.value.trim();
          update(); // label and main button only; the panel keeps focus
          current?.refreshOutput();
        });
        row.append(el("span", "vw-input-name", name), input);
        parts.push(row);
      }
    }
    if (!parts.length) parts.push(el("p", "", "No networks, datasets or parameters declared."));
    inputsPanel.replaceChildren(...parts);
  }

  function inputsLabel(found) {
    const items = [
      ...found.networks.map((n) => [n, !!form.networks[n]]),
      ...found.datasets.map((n) => [n, !!form.datasets[n]]),
      ...found.parameters.map((n) => [n, !!form.parameters[n]]),
    ];
    const kind = found.datasets.length || found.parameters.length ? "Inputs" : "Networks";
    if (!items.length) return { text: "Inputs: none", missing: false };
    const missing = items.some(([, ok]) => !ok);
    if (items.length > 3) {
      const ready = items.filter(([, ok]) => ok).length;
      return { text: `${kind}: ${ready}/${items.length} ${missing ? "✗" : "✓"}`, missing };
    }
    return { text: `${kind}: ${items.map(([n, ok]) => `${n} ${ok ? "✓" : "✗"}`).join(" · ")}`, missing };
  }

  function updatePill() {
    const c = runner.connection;
    let pill;
    if (c === "connected" && isRunning()) pill = statusPill("busy", "Running");
    else if (c === "connected") {
      pill = statusPill("ok", "Connected");
      pill.lastChild.append(el("span", "vw-wide-only", ` · Vehicle ${versionOf(runner.info?.versions?.vehicle)}`));
    }
    else if (c === "connecting") pill = statusPill("busy", "Connecting…");
    else if (c === "stopped") pill = statusPill("idle", "Stopped");
    else if (c === "lost") pill = statusPill("warn", "Stopped");
    else pill = statusPill("error", "No key");
    pillButton.replaceChildren(pill, el("span", "vw-pill-caret", "▾"));

    const parts = [];
    if (c === "connected") {
      const v = runner.info?.versions ?? {};
      parts.push(
        el(
          "p",
          "",
          [`Vehicle ${versionOf(v.vehicle)}`, v.maraboupy && `Marabou ${v.maraboupy}`, v.abcrown && `α,β-CROWN ${v.abcrown} (${v.gpu ? v.gpuName ?? "GPU" : "CPU"})`]
            .filter(Boolean)
            .join(" · "),
        ),
        el("p", "vw-muted", `Image ${v.image ?? "unknown"}`),
        el("p", "", "Stops when you close this tab."),
        button("Stop easyNNV", {
          onClick: stopApp,
          title: isRunning() ? "Cancels the running job and stops the container" : "Stops the container (unless another easyNNV tab uses it)",
        }),
      );
    } else {
      parts.push(el("p", "", "Runs in Docker on your machine."));
    }
    const more = el("a", "inline-link", "How it works →");
    more.href = METHOD;
    parts.push(more);
    pillPanel.replaceChildren(...parts);
  }

  function update() {
    const found = declarations(form.specification);
    const running = isRunning();
    const connected = isConnected();
    const missing = missingInputs(found);

    if (running) {
      primary.textContent = "Cancel";
      primary.className = "secondary-button vw-primary";
      primary.disabled = false;
    } else if (connected) {
      primary.textContent = "Verify";
      primary.className = "run-button vw-primary";
      primary.disabled = missing.length > 0;
    } else {
      primary.textContent = "Verify";
      primary.className = "run-button vw-primary";
      primary.disabled = true;
    }
    needs.textContent = form.loading
      ? `Loading ${form.loading}…`
      : connected && !running && missing.length
        ? `Needs: ${missing.join(", ")}`
        : "";
    primary.title = needs.textContent;

    const key = JSON.stringify([found.networks, found.datasets, found.parameters]);
    if (key !== inputsShown) {
      inputsShown = key;
      renderInputsPanel(found);
    }
    const propsKey = JSON.stringify(found.properties);
    if (propsKey !== propsShown) {
      propsShown = propsKey;
      for (const name of [...form.skip]) if (!found.properties.includes(name)) form.skip.delete(name);
      renderPropsPanel(found);
    }
    const chosen = selectedProperties(found).length;
    propsButton.textContent =
      chosen === found.properties.length ? `Properties: all ${found.properties.length}` : `Properties: ${chosen} of ${found.properties.length}`;
    propsButton.classList.toggle("is-missing", found.properties.length > 0 && chosen === 0);

    const label = inputsLabel(found);
    inputsButton.textContent = label.text;
    inputsButton.classList.toggle("is-missing", label.missing);

    const max = runner.info?.maxTimeout ?? 3600;
    timeInput.max = String(max);
    timeHint.textContent = `1 to ${max} s.`;

    compile.disabled = !canVerify(found);
    compile.hidden = running;
    if (availableSolvers().join() !== panelSolvers) renderSolverPanel(); // the image's solvers arrived
    const changed = Object.keys(changedOptions()).length;
    const solverLabel = solverInfo(form.solver).label;
    settingsButton.replaceChildren("Settings", el("span", "vw-wide-only vw-muted", ` · ${solverLabel} · ${form.timeout} s`));
    settingsButton.setAttribute(
      "aria-label",
      `Settings: ${solverLabel}${changed ? `, ${changed} changed option${changed > 1 ? "s" : ""}` : ""}, time limit ${form.timeout} seconds`,
    );

    updatePill();
  }

  update();
  return { bar, update };
}

// ---- result pane: runner setup ----------------------------------------------------------------

function renderAppState() {
  const box = el("div", "vw-setup");
  const c = runner.connection;
  const restart = () => {
    const line = el("div", "vw-command");
    const command = buildCommand({ variant: runner.info?.versions?.variant });
    line.append(el("code", "vw-command-text", command), copyButton(() => command));
    return line;
  };
  if (c === "connecting") {
    box.append(statusPill("busy", "Connecting…"));
  } else if (c === "no-token") {
    box.append(
      el("h3", "vw-pane-title", "Open the link from the terminal"),
      hint("It holds the key; this address alone has none."),
    );
  } else if (c === "wrong-token") {
    box.append(
      el("h3", "vw-pane-title", "Key from an earlier start"),
      hint("Open the latest link from the terminal."),
    );
  } else {
    box.append(
      el("h3", "vw-pane-title", "easyNNV has stopped"),
      hint("To continue, run this again and open the new link:"),
      restart(),
    );
  }
  return box;
}

// ---- result pane: verdicts --------------------------------------------------------------------

const ICONS = {
  proved: "✓",
  false: "✗",
  timeout: "⏱",
  unknown: "?",
  error: "!",
  running: "◌",
  pending: "○",
  skipped: "–",
};

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

const baseName = (name) => name.replace(/[![].*$/, "");

/** Final state of a row once the job is over, for properties Vehicle never finished. */
function settle(row, job) {
  if (row.verdict !== "pending" && row.verdict !== "running") return row;
  if (job.status === "running") return row;
  if (job.status === "done" && job.outcome === "timeout") return { ...row, verdict: "timeout", label: "timeout" };
  if (job.status === "cancelled" || job.outcome === "cancelled") return { ...row, verdict: "skipped", label: "cancelled" };
  if (job.status === "done" && job.exitCode === 0) return { ...row, verdict: "unknown", label: "not reported" };
  return { ...row, verdict: "skipped", label: "not checked" };
}

const isCounterexample = (row) => row.verdict === "false" && /counterexample/i.test(row.message ?? "");

/** One row for a property Vehicle verified element by element (e.g. many!0, many!1, …). */
function groupRow(name, members, job, last) {
  const count = (v) => members.filter((m) => m.verdict === v).length;
  const proved = count("proved");
  const falses = count("false");
  // Vehicle checks properties in turn: the group last reported may have elements still to come.
  const cutShort = members.includes(last) && !(job.status === "done" && job.outcome === "finished");
  const open = count("running") + count("pending") + (cutShort && !count("running") ? 1 : 0);
  const unfinished = settle({ verdict: "running" }, job); // what an unfinished element became
  let verdict = "proved";
  if (falses) verdict = "false";
  else if (open) verdict = unfinished.verdict;
  else if (count("skipped")) verdict = "skipped";
  else if (count("timeout")) verdict = "timeout";
  else if (count("unknown")) verdict = "unknown";
  const cex = members.filter(isCounterexample).length;
  const parts = [cutShort ? `${proved} proved` : `${proved} of ${members.length} proved`];
  if (cex) parts.push(plural(cex, "counterexample", "counterexamples"));
  if (falses - cex) parts.push(`${falses - cex} false`);
  if (open) parts.push(job.status === "running" ? "checking" : unfinished.label);
  return {
    name,
    verdict,
    message: "",
    label: parts.join(" · "),
    values: [],
    children: members.filter((m) => m.verdict !== "proved"),
    falseCount: falses,
    cexCount: cex,
  };
}

/** Declared properties in spec order, each replaced by what Vehicle reported for it. */
function mergeRows(declared, reported, job) {
  const rows = [];
  const used = new Set();
  const settled = reported.map((row) => settle(row, job));
  const last = settled[settled.length - 1];
  for (const name of declared) {
    const matches = settled.filter((p) => p.name === name || baseName(p.name) === name);
    matches.forEach((m) => used.add(m));
    if (matches.length === 1 && matches[0].name === name) rows.push(matches[0]);
    else if (matches.length) rows.push(groupRow(name, matches, job, last));
    else rows.push(settle({ name, verdict: "pending", message: "", values: [] }, job));
  }
  for (const p of settled) if (!used.has(p)) rows.push(p);
  return rows.map((row) => ({
    falseCount: row.verdict === "false" ? 1 : 0,
    cexCount: isCounterexample(row) ? 1 : 0,
    ...row,
  }));
}

function rowLabel(row) {
  return row.label ?? (row.verdict === "pending" ? "pending" : verdictLabel(row));
}

function renderRow(row, strict) {
  const head = el("span", "vw-row-head");
  head.append(
    el("span", `vw-icon is-${row.verdict}`, ICONS[row.verdict] ?? "?"),
    el("span", "vw-row-name", row.name),
    el("span", "vw-row-label", `— ${rowLabel(row)}`),
  );
  if (strict.has(baseName(row.name))) {
    const mark = el("span", "vw-strict-mark", "≤");
    mark.title = "Strict < relaxed to ≤ in this property";
    head.append(mark);
  }
  const children = row.children ?? [];
  if (!row.values?.length && !children.length) {
    const div = el("div", `vw-row is-${row.verdict}`);
    div.append(head);
    return div;
  }
  const details = el("details", `vw-row is-${row.verdict}`);
  details.open = view.expanded.get(row.name) ?? false;
  details.addEventListener("toggle", () => view.expanded.set(row.name, details.open));
  const summary = el("summary");
  summary.append(head);
  details.append(summary);
  if (row.values?.length) {
    const values = el("div", "vw-values");
    for (const value of row.values) {
      const matrix = asMatrix(value.raw);
      if (matrix) {
        values.append(renderPictures(row, value, matrix));
        continue;
      }
      const line = el("div", "vw-value", value.name ? `${value.name} = ${value.text}` : value.text);
      values.append(line);
      if (value.text.startsWith("shape")) {
        const all = el("details", "vw-cex-raw");
        all.append(el("summary", "", "Values"), el("pre", "mono", value.raw));
        values.append(all);
      }
    }
    details.append(values);
  }
  if (children.length) {
    const list = el("div", "vw-rows vw-subrows");
    const shown = children.slice(0, 50);
    for (const child of shown) list.append(renderRow(child, new Set()));
    if (children.length > shown.length) list.append(el("p", "field-hint", `${children.length - shown.length} more in Full output`));
    details.append(list);
  }
  return details;
}

// ---- counterexamples as pictures -----------------------------------------------------------------

/** The dataset of images and the dataset of labels the last run used, by shape. */
// Parsed datasets by their bytes: a dataset can hold 60,000 images, and pictures are redrawn often.
const parsedDatasets = new WeakMap();
function parsedDataset(bytes) {
  if (!bytes) return null;
  if (!parsedDatasets.has(bytes)) parsedDatasets.set(bytes, parseIdx(bytes));
  return parsedDatasets.get(bytes);
}

function runDatasets(height, width) {
  const parsed = Object.values(lastRun?.job?.datasets ?? {}).map((d) => parsedDataset(d.bytes));
  const images = parsed.find((d) => d?.dims.length === 3 && d.dims[1] === height && d.dims[2] === width);
  const labels = parsed.find((d) => d?.dims.length === 1 && images && d.dims[0] === images.dims[0]);
  return { images, labels };
}

function figure(canvas, caption) {
  const box = el("figure", "vw-cex-figure");
  box.append(canvas, el("figcaption", "", caption));
  return box;
}

/** A matrix-valued counterexample: drawn, with the dataset image it perturbs and a check by the network. */
function renderPictures(row, value, matrix) {
  const box = el("div", "vw-cex");
  const name = value.name ?? "value";
  const flat = matrix.flat();
  const isImage = !/perturb|delta|noise/i.test(name) && flat.every((x) => x >= 0 && x <= 1);
  const index = /!(\d+)$/.exec(row.name)?.[1];
  const { images, labels } = runDatasets(matrix.length, matrix[0].length);
  const original = !isImage && index != null ? datasetMatrix(images, Number(index), matrix.length, matrix[0].length) : null;
  const pictures = el("div", "vw-cex-pictures");
  if (original) pictures.append(figure(drawMatrix(original, { label: `dataset image ${index}` }), `image ${index}`));
  pictures.append(
    figure(
      drawMatrix(matrix, { diverging: !isImage, label: name }),
      isImage ? name : `${name} (red +, blue −, max ${Math.max(...flat.map(Math.abs)).toPrecision(2)})`,
    ),
  );
  box.append(pictures);

  const networks = Object.values(lastRun?.job?.networks ?? {});
  if (original && labels && networks.length === 1) {
    const label = labels.values[Number(index)];
    const result = el("p", "vw-cex-result");
    const check = el("button", "vw-link-button", "Check with the network in the browser");
    check.type = "button";
    check.addEventListener("click", async () => {
      check.disabled = true;
      result.textContent = "Running the network…";
      try {
        const outcome = await confirmCounterexample(networks[0].bytes, original, matrix, label);
        if (outcome.sign == null) {
          result.textContent = `Not confirmed: the network still answers ${outcome.predicted} (label ${label}); printed values may be rounded near a boundary.`;
          return;
        }
        const perturbed = original.map((r, i) => r.map((x, j) => x + outcome.sign * matrix[i][j]));
        pictures.append(figure(drawMatrix(perturbed, { label: "perturbed image" }), `image ${outcome.sign < 0 ? "−" : "+"} ${name}`));
        result.textContent =
          `Confirmed by onnxruntime: the network answers ${outcome.predicted} instead of ${label}.` +
          (outcome.valid ? "" : " (Some pixels leave [0, 1].)");
        result.classList.add("is-confirmed");
      } catch (error) {
        result.textContent = `Could not run the network here: ${error.message}`;
        check.disabled = false;
      }
    });
    box.append(check, result);
  }
  const raw = el("details", "vw-cex-raw");
  raw.append(el("summary", "", "Values"), el("pre", "mono", value.raw));
  box.append(raw);
  return box;
}

function headline(job, rows, parsed) {
  const count = (v) => rows.filter((r) => r.verdict === v).length;
  const seconds = job.seconds != null ? `${job.seconds} s` : null;
  const compiled = job.mode === "compile";
  if (job.status === "running") {
    const { done, total } = parsed.progress;
    if (compiled) return { state: "busy", text: "Compiling to queries…" };
    const compiledSoFar = Object.keys(job.plans ?? {}).length;
    const text = parsed.verifying
      ? `Verifying… ${done} of ${total} queries`
      : compiledSoFar
        ? `Compiling… ${plural(compiledSoFar, "property", "properties")} so far`
        : "Compiling the specification…";
    return { state: "busy", text };
  }
  if (job.status === "failed") return { state: "error", text: `Failed: ${job.error}` };
  if (job.status === "cancelled" || job.outcome === "cancelled") return { state: "idle", text: "Cancelled" };
  if (job.outcome === "finished" && job.exitCode !== 0) {
    return { state: "error", text: ["Vehicle error", seconds].filter(Boolean).join(" · ") };
  }
  if (compiled) {
    const n = Object.keys(job.plans ?? {}).length;
    const parts = [`Compiled: ${plural(n, "property", "properties")}`, plural(parsed.progress.total, "query", "queries")];
    if (seconds) parts.push(seconds);
    return { state: "ok", text: parts.join(" · ") };
  }
  const proved = count("proved");
  const falses = rows.filter((r) => r.verdict === "false");
  const counterexamples = rows.reduce((n, r) => n + r.cexCount, 0);
  const otherFalse = rows.reduce((n, r) => n + r.falseCount, 0) - counterexamples;
  const unknown = count("unknown");
  if (rows.length === 0) {
    return { state: job.outcome === "timeout" ? "warn" : "idle", text: ["Finished", seconds].filter(Boolean).join(" · ") };
  }
  const parts = [`${proved} of ${rows.length} ${rows.length === 1 ? "property holds" : "properties hold"}`];
  if (counterexamples) parts.push(plural(counterexamples, "counterexample", "counterexamples"));
  if (otherFalse) parts.push(`${otherFalse} false`);
  if (job.outcome === "timeout") parts.push("time limit reached");
  if (unknown) parts.push(`${unknown} unknown`);
  if (seconds) parts.push(seconds);
  const state = falses.length ? "error" : job.outcome === "timeout" || unknown ? "warn" : "ok";
  return { state, text: parts.join(" · ") };
}

function renderHeadline({ state, text }) {
  const line = el("p", `vw-headline is-${state}`);
  line.append(el("span", "status-dot"), el("span", "", text));
  line.setAttribute("role", "status");
  return line;
}

function renderErrorBlock(job, parsed) {
  const text = parsed.error ?? displayText(job.output).trim().split("\n").slice(-20).join("\n");
  const box = el("div", "vw-error");
  box.append(el("pre", "vw-error-text", text || `Vehicle exited with code ${job.exitCode} and no message.`));
  const where = /line (\d+)(?:,\s*column (\d+))?/.exec(text);
  if (where) {
    const go = el("button", "vw-link-button", `Go to line ${where[1]}`);
    go.type = "button";
    go.addEventListener("click", () => current?.focusLine(Number(where[1]), Number(where[2] ?? 1)));
    box.append(go);
  }
  return box;
}

function renderFullOutput(job, fallback) {
  const text = displayText(job.output);
  const details = el("details", "vw-full");
  details.open = fallback || view.fullOutputOpen;
  details.addEventListener("toggle", () => {
    if (!fallback) view.fullOutputOpen = details.open;
  });
  const summary = el("summary", "", fallback ? "Output" : "Full output");
  const actions = el("div", "button-row vw-full-actions");
  const copy = copyButton(() => displayText(runner.job?.output ?? ""));
  copy.classList.add("vw-small");
  const download = button("Download", {
    onClick: () => downloadTextFile(displayText(runner.job?.output ?? ""), "vehicle-output.txt", "text/plain"),
  });
  download.classList.add("vw-small");
  const record = button("Run record", {
    title: "JSON: versions, input hashes, verdicts, and a command to repeat the run",
    onClick: async () => downloadTextFile(JSON.stringify(await runRecord(), null, 2), "easynnv-run.json", "application/json"),
  });
  record.classList.add("vw-small");
  actions.append(copy, download, record);
  const pre = el("pre", "mono output-box vw-output-text", text || "(no output yet)");
  // The pane is rebuilt as output streams in: keep the reader's place, or follow the end if they
  // were at the end.
  pre.addEventListener("scroll", () => {
    view.outputScroll = { top: pre.scrollTop, atEnd: pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4 };
  });
  requestAnimationFrame(() => {
    const saved = view.outputScroll;
    if (saved) pre.scrollTop = saved.atEnd ? pre.scrollHeight : saved.top;
  });
  details.append(summary, actions, pre);
  return details;
}

// ---- run record ---------------------------------------------------------------------------------

async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

const fileNameOf = (name, file, extension) => {
  const base = (file?.fileName ?? name).replace(/ \(example\)$/, "").replace(/, first \d+$/, "");
  return /\.[a-z0-9]+$/i.test(base) ? base : `${name}.${extension}`;
};

/** Everything needed to repeat the last run: inputs (with hashes), versions, limits, verdicts, command. */
async function runRecord() {
  const run = lastRun;
  const job = runner.job;
  const versions = run.info?.versions ?? {};
  const files = async (entries, extension) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(entries).map(async ([name, f]) => [
          name,
          {
            file: fileNameOf(name, f, f.extension ?? extension),
            bytes: f.bytes.length,
            sha256: await sha256(f.bytes),
            ...(/, first (\d+)/.test(f.fileName ?? "") ? { note: `only the first ${/, first (\d+)/.exec(f.fileName)[1]} entries of this file` } : {}),
          },
        ]),
      ),
    );
  const networks = await files(run.job.networks, "onnx");
  const datasets = await files(run.job.datasets, "idx");
  const published = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{7}$/.test(versions.image ?? "");
  const variant = versions.variant ?? "marabou";
  const image = imageRef(published ? versions.image : "latest", variant);
  const solver = solverInfo(run.job.solver);
  const args = [
    `verify --solver ${solver.executable} -s spec.vcl`,
    ...Object.entries(networks).map(([n, f]) => `-n ${n}:${f.file}`),
    ...Object.entries(datasets).map(([n, f]) => `-d ${n}:${f.file}`),
    ...Object.entries(run.job.parameters).map(([n, v]) => `-p ${n}:${v}`),
    ...run.job.properties.map((p) => `-y ${p}`),
  ];
  const solverArgs = Object.entries(run.job.solverOptions ?? {})
    .map(([k, v]) => solver.flags[k] && (typeof v === "boolean" ? (v ? solver.flags[k] : "") : `${solver.flags[k]} ${v}`))
    .filter(Boolean)
    .join(" ");
  if (solverArgs) args.push(`--solver-args "${solverArgs}"`);
  const parsed = jobResults(job);
  return {
    tool: "easyNNV Verify",
    page: window.location.href.split("#")[0],
    started: run.started,
    outcome: { status: job?.status, outcome: job?.outcome, exitCode: job?.exitCode, seconds: job?.seconds },
    verdicts: parsed.properties.map((p) => ({ property: p.name, verdict: p.verdict, message: p.message })),
    solver: { name: run.job.solver ?? "Marabou", options: run.job.solverOptions ?? {} },
    runner: {
      image,
      imageRevision: versions.image ?? "unknown",
      pinned: published,
      vehicle: versions.vehicle,
      maraboupy: versions.maraboupy,
      variant,
      ...(versions.abcrown ? { abcrown: versions.abcrown, abcrownCommit: versions.abcrownCommit } : {}),
      python: versions.python,
      packages: versions.packages ?? [],
      limits: { ...(run.limits ?? {}), timeoutSeconds: run.job.timeout },
    },
    inputs: { specification: run.job.specification, networks, datasets, parameters: run.job.parameters, properties: run.job.properties },
    repeat: {
      note: "Save the specification as spec.vcl next to the input files, then run this in that folder.",
      command: `docker run --rm --platform=linux/amd64${variant === "abcrown-gpu" ? " --gpus all" : ""} -v "$PWD":/work -w /tmp --entrypoint sh ${image} -c 'cp -r /work/. . && vehicle ${args.join(" ")}'`,
    },
    output: displayText(job?.output ?? ""),
  };
}

function renderProgress({ done, total }) {
  const box = el("div", "vw-progress");
  box.setAttribute("role", "progressbar");
  box.setAttribute("aria-valuemin", "0");
  box.setAttribute("aria-valuemax", String(total));
  box.setAttribute("aria-valuenow", String(done));
  const fill = el("div", "vw-progress-fill");
  fill.style.width = `${total ? Math.round((100 * done) / total) : 0}%`;
  box.append(fill);
  return box;
}

/** Results | Queries */
function renderPaneSwitch() {
  const group = el("div", "segmented vw-pane-switch");
  group.setAttribute("role", "tablist");
  for (const [key, label] of [["results", "Results"], ["queries", "Queries"]]) {
    const b = el("button", view.pane === key ? "is-active" : "", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(view.pane === key));
    b.addEventListener("click", () => {
      view.pane = key;
      current?.refreshOutput();
    });
    group.append(b);
  }
  return group;
}

// Natural order: robust!2 before robust!10.
const byAddress = (a, b) => a.localeCompare(b, undefined, { numeric: true });

const QUERY_STATUS = {
  sat: "satisfiable",
  unsat: "unsatisfiable",
  running: "running",
  error: "error",
};

/** The query tree of one property, like Vehicle's own GUI: and / or nodes over its queries. */
function renderQueries(job, parsed) {
  const keys = Object.keys(job.plans).sort(byAddress);
  const started = parsed.properties.map((p) => p.name).filter((k) => job.plans[k]);
  if (!keys.includes(view.queryProperty)) view.queryProperty = started[started.length - 1] ?? keys[0];
  const key = view.queryProperty;
  const plan = job.plans[key];
  const statuses = parsed.queries[key] ?? {};
  const box = el("div", "vw-queries");

  const head = el("div", "vw-queries-head");
  if (keys.length > 1) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Property");
    for (const k of keys) {
      const option = el("option", "", `${k} (${plan && job.plans[k].queries} ${job.plans[k].queries === 1 ? "query" : "queries"})`);
      option.value = k;
      option.selected = k === key;
      select.append(option);
    }
    select.addEventListener("change", () => {
      view.queryProperty = select.value;
      view.queryOpen = null;
      current?.refreshOutput();
    });
    head.append(select);
  } else {
    head.append(el("strong", "", key));
  }
  const prop = parsed.properties.find((p) => p.name === key);
  if (prop && prop.verdict !== "running") head.append(el("span", `vw-icon is-${prop.verdict}`, ICONS[prop.verdict] ?? "?"));
  head.append(
    info(
      "Vehicle turns each property into solver queries, combined with and / or. A negated query asks for a counterexample: if it is satisfiable, the property fails. Otherwise a satisfiable query is a witness. Click a query to read it.",
      METHOD,
    ),
  );
  box.append(head);

  const node = (tree) => {
    if (tree.kind === "trivial") return el("span", "vw-q-trivial", `trivially ${tree.value ? "true" : "false"}: no queries`);
    if (tree.kind === "query") {
      const group = el("div", "vw-q-group");
      if (tree.negated) group.append(el("span", "vw-q-tag", "not"));
      for (const id of tree.ids) {
        const status = statuses[id] ?? "pending";
        const chip = el("button", `vw-q-chip is-${status}${view.queryOpen === `${key}#${id}` ? " is-open" : ""}`, `Q${id}`);
        chip.type = "button";
        chip.title = `Query ${id}: ${QUERY_STATUS[status] ?? "not run"}${tree.negated ? " (negated: satisfiable means a counterexample)" : ""}`;
        chip.addEventListener("click", () => {
          view.queryOpen = view.queryOpen === `${key}#${id}` ? null : `${key}#${id}`;
          current?.refreshOutput();
        });
        group.append(chip);
      }
      return group;
    }
    const wrap = el("div", `vw-q-node is-${tree.kind}`);
    wrap.append(el("span", "vw-q-op", tree.kind === "and" ? "AND" : tree.kind === "or" ? "OR" : "?"));
    const children = el("div", "vw-q-children");
    for (const child of tree.children ?? []) children.append(node(child));
    wrap.append(children);
    return wrap;
  };
  if (plan) box.append(node(plan.tree));

  const legend = el("p", "vw-q-legend");
  for (const status of ["pending", "running", "unsat", "sat", "error"]) {
    legend.append(el("span", `vw-q-chip is-${status} is-legend`, ""), ` ${QUERY_STATUS[status] ?? "not run"} `);
  }
  box.append(legend);

  if (view.queryOpen?.startsWith(`${key}#`)) {
    const id = view.queryOpen.slice(key.length + 1);
    const text = job.queryFiles?.[key]?.[id];
    const file = el("div", "vw-q-file");
    const title = el("div", "vw-q-file-head");
    title.append(el("strong", "", `${key} · query ${id}`));
    if (text) title.append(copyButton(() => text));
    file.append(title, text ? el("pre", "mono vw-q-text", text) : hint("Available when the run ends."));
    box.append(file);
  }
  return box;
}

function renderResults(found) {
  const job = runner.job;
  const parsed = jobResults(job);
  const compiled = job.mode === "compile";
  const declared = lastRun?.properties ?? selectedProperties(found);
  const rows = compiled ? [] : mergeRows(declared, parsed.properties, job);

  const wrap = el("div", "vw-results");
  const stale = lastRun && !isRunning() && signature(found) !== lastRun.signature;
  if (stale) {
    const bar = el("p", "vw-stale-bar");
    const again = el("button", "vw-link-button", compiled ? "Compile again" : "Verify again");
    again.type = "button";
    again.disabled = !canVerify(found);
    again.addEventListener("click", () => verify(lastRun?.mode));
    bar.append("Changed since this run · ", again);
    wrap.append(bar);
  }

  const body = el("div", stale ? "vw-results-body is-stale" : "vw-results-body");
  body.append(renderHeadline(headline(job, rows, parsed)));
  if (job.status === "running" && parsed.progress.total && !compiled) body.append(renderProgress(parsed.progress));

  const errored = job.status === "done" && job.outcome === "finished" && job.exitCode !== 0 && !!parsed.error;
  if (errored) body.append(renderErrorBlock(job, parsed));

  if (parsed.strict.size) {
    const n = parsed.strict.size;
    const note = el("p", "vw-note");
    note.append(
      el("span", "vw-strict-mark", "≤"),
      ` Strict < relaxed to ≤ in ${plural(n, "property", "properties")}; a counterexample may lie on the boundary `,
      info(
        "Marabou accepts only non-strict inequalities, so Vehicle turned x < y into x ≤ y. The error is at most the solver's floating-point tolerance, but a reported counterexample may sit exactly on a boundary.",
        METHOD,
      ),
    );
    body.append(note);
  }
  for (const warning of parsed.warnings) {
    const note = el("p", "vw-note vw-note-clip", `Warning: ${warning}`);
    note.title = warning;
    body.append(note);
  }

  const hasPlans = Object.keys(job.plans ?? {}).length > 0;
  if (compiled) view.pane = "queries";
  if (hasPlans && !compiled) body.append(renderPaneSwitch());
  if (hasPlans && view.pane === "queries") {
    body.append(renderQueries(job, parsed));
  } else if (rows.length && !(errored && rows.every((r) => r.verdict === "skipped"))) {
    const list = el("div", "vw-rows");
    for (const row of rows) list.append(renderRow(row, parsed.strict));
    body.append(list);
  }

  const ended = job.status !== "running";
  const fallback = ended && !errored && !hasPlans && parsed.properties.length === 0 && !parsed.error;
  body.append(renderFullOutput(job, fallback));
  wrap.append(body);
  return wrap;
}

function renderPending(found) {
  if (!found.properties.length) {
    return emptyState({
      title: "No properties yet",
      text: "Mark a Bool declaration with @property to verify it.",
    });
  }
  const box = el("div", "vw-results");
  const head = el("p", "vw-headline is-idle");
  head.append(
    el("span", "status-dot"),
    el("span", "", `${plural(selectedProperties(found).length, "property", "properties")} to verify `),
    info("Each @property is proved, or refuted with a counterexample, unless it runs out of time.", METHOD),
  );
  const list = el("div", "vw-rows");
  for (const name of selectedProperties(found)) list.append(renderRow({ name, verdict: "pending", values: [] }, new Set()));
  box.append(head, list);
  return box;
}

function renderOutputPane(pane) {
  const found = declarations(form.specification);
  const parts = [];
  if (form.error) parts.push(el("p", "error-text", form.error));
  if (!isConnected()) parts.push(renderAppState());
  if (runner.job) parts.push(renderResults(found));
  else if (isConnected()) parts.push(renderPending(found));
  pane.replaceChildren(...parts);
}

// ---- page -------------------------------------------------------------------------------------

export function renderVehiclePage() {
  if (!IN_APP) return renderVerifyLanding();
  if (!form.exampleLoaded && !form.specification) loadExample();

  const page = el("section", "page-flow vw-page");
  const toolbar = buildToolbar();
  const layout = el("div", "vw-layout");

  const editor = el("textarea", "vw-editor");
  editor.value = form.specification;
  editor.spellcheck = false;
  editor.wrap = "off";
  editor.setAttribute("autocapitalize", "off");
  editor.setAttribute("autocomplete", "off");
  editor.setAttribute("aria-label", "Vehicle specification (.vcl)");
  editor.placeholder = "Write a Vehicle specification here, or open the example.";
  // Highlighting: a coloured copy of the text drawn under the (transparent) textarea, kept in step.
  const colours = el("pre", "vw-highlight");
  colours.setAttribute("aria-hidden", "true");
  const paint = () => {
    colours.innerHTML = highlightVehicle(editor.value);
    colours.scrollTop = editor.scrollTop;
    colours.scrollLeft = editor.scrollLeft;
  };
  editor.addEventListener("scroll", () => {
    colours.scrollTop = editor.scrollTop;
    colours.scrollLeft = editor.scrollLeft;
  });
  paint();
  let pause = null;
  editor.addEventListener("input", () => {
    form.specification = editor.value;
    paint();
    clearTimeout(pause);
    pause = setTimeout(() => current?.refresh(), 400);
  });

  const output = el("div", "panel vw-output");
  output.setAttribute("aria-live", "polite");
  output.addEventListener("click", () => fitPopovers(output), true);

  current = {
    page,
    output,
    refresh() {
      toolbar.update();
      renderOutputPane(output);
    },
    refreshOutput() {
      renderOutputPane(output);
      toolbar.update();
    },
    setSpec(text) {
      editor.value = text;
      paint();
      this.refresh();
    },
    focusLine(line, column) {
      const lines = editor.value.split("\n");
      let start = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) start += lines[i].length + 1;
      const position = Math.min(start + Math.max(0, column - 1), editor.value.length);
      editor.focus();
      editor.setSelectionRange(start, position === start ? start + (lines[line - 1]?.length ?? 0) : position);
      const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 18;
      editor.scrollTop = Math.max(0, (line - 4) * lineHeight);
      colours.scrollTop = editor.scrollTop;
    },
  };
  renderOutputPane(output);

  const editorWrap = el("div", "vw-editor-wrap");
  editorWrap.append(colours, editor);
  layout.append(editorWrap, output);
  page.append(toolbar.bar, layout);
  return page;
}
