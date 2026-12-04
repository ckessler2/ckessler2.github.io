import { el, info, hint, statusPill, button, popover, copyButton } from "../components/ui.js";
import { downloadTextFile } from "../components/download.js";
import { trainPanel, trainHeadline, trainedNetworks, trainingNote } from "../vehicle/train.js";
import { networksPanel, networkVersion, trainedName } from "../vehicle/networks.js";
import {
  runner,
  subscribe,
  stopApp,
  runJob,
  cancelJob,
  IN_APP,
  buildCommand,
  cliCommand,
  imageRef,
  listFolder,
  readFolderFile,
  saveFolderFile,
} from "../vehicle/runner-client.js";
import { displayText, verdictLabel } from "../vehicle/output.js";
import { jobResults } from "../vehicle/results.js";
import { EXAMPLES, EXAMPLE_GROUPS, TUTORIAL_COMMIT, TUTORIAL_REPO, fetchExample } from "../vehicle/examples.js";
import { renderVerifyLanding } from "./verify-landing-page.js";
import { highlightVehicle } from "../vehicle/highlight.js";
import { queryGraph, MAX_DRAWN } from "../vehicle/query-graph.js";
import { RENDERERS, renderersFor } from "../vehicle/renderers.js";

// Editor tab in the app (served by the Docker container; on the public site this tab is the
// landing page, verify-landing-page.js): a .vcl editor beside the result. The toolbar holds Open,
// the specification's inputs, the properties, the time limit, Verify / Compile / Cancel and the
// app's status.
// Vehicle's events are read into one row per property; the raw text is under "Full output". With
// a folder mounted at /work, Open lists its specifications, Inputs its files, and Save writes there.
// Compile only writes the queries; "Queries" draws each property's queries as a graph.
// Train (the train image only) lowers the chosen properties' loss; each trained network becomes a
// new version under Networks ▾, which keeps every version and its last Verify result.
// Marabou's own options are for the command-line mode (About, Scripts and CI).
//
// Typing never redraws the editor: runner events, streamed output and edits update the toolbar
// and the result pane in place (current.refresh), so the editor keeps focus and selection.

const METHOD = "#/verify-method";

const form = {
  specification: "",
  networks: {}, // name -> the chosen version: { fileName, bytes, note, result }
  versions: {}, // name -> every version of that network in this tab (Networks ▾)
  datasets: {}, // name -> { fileName, bytes, extension }
  parameters: {}, // name -> text
  timeout: 600,
  specPath: null, // where the specification was opened from or saved to, in your folder
  skip: new Set(), // declared properties not to verify (empty: verify all)
  train: { properties: [], epochs: 20, batch: 32, learningRate: 0.01, logic: "Vehicle" },
  example: null, // the loaded example, while its specification is open (its steps are shown)
  exampleLoaded: false,
  loading: null, // title of the example being fetched
  error: null,
};

/** Declared properties that will be verified. */
const selectedProperties = (found) => found.properties.filter((name) => !form.skip.has(name));

const view = {
  fullOutputOpen: false,
  expanded: new Map(),
  outputScroll: null,
  queriesOpen: false,
  queryProperty: null, // the property whose queries are drawn
  queryPicked: null, // the query number whose text is shown
  renderers: new Map(), // "property/variable" -> renderer key
  stepsOpen: true,
};

let lastRun = null; // { properties, job, info, started } of the latest Verify or Compile
// Your folder's files (null until listed), and a message about the last open or save.
const folder = { files: null, loading: false, message: null };
let current = null; // { page, refresh, refreshOutput, setSpec } of the latest render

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

const isRunning = () => runner.job?.status === "running";
const isConnected = () => runner.connection === "connected";

function verify(mode = "verify") {
  const found = declarations(form.specification);
  if (!isConnected() || isRunning() || missingInputs(found).length) return;
  const chosen = selectedProperties(found);
  view.expanded.clear();
  view.fullOutputOpen = false;
  view.outputScroll = null;
  view.queriesOpen = mode === "compile";
  view.queryPicked = null;
  const pick = (all, names) => Object.fromEntries(names.map((n) => [n, all[n]]));
  const job = {
    specification: form.specification,
    networks: pick(form.networks, found.networks),
    datasets: pick(form.datasets, found.datasets),
    parameters: pick(form.parameters, found.parameters),
    properties: chosen.length < found.properties.length ? chosen : [],
    timeout: form.timeout,
    mode,
  };
  if (mode === "train") {
    const { properties, ...settings } = form.train;
    job.properties = properties.filter((p) => found.properties.includes(p));
    job.train = settings;
  }
  lastRun = { properties: chosen, job, info: runner.info, started: new Date().toISOString(), used: { ...job.networks } };
  folder.message = null;
  runJob(job, scheduleOutput);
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
  form.specPath = null;
  current?.refresh();
  try {
    const loaded = await fetchExample(example);
    form.specification = loaded.specification;
    form.versions = Object.fromEntries(Object.entries(loaded.networks).map(([n, f]) => [n, [networkVersion(f.fileName, f.bytes, "original")]]));
    form.networks = Object.fromEntries(Object.entries(form.versions).map(([n, [v]]) => [n, v]));
    form.example = loaded.steps ? loaded : null;
    if (loaded.train) {
      const { rounds, ...settings } = loaded.train;
      form.train = { ...form.train, ...settings };
    }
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
}

function newFile() {
  if (form.specification.trim() && !window.confirm("Start a new specification? Unsaved changes are lost.")) return;
  Object.assign(form, { specification: "", networks: {}, versions: {}, datasets: {}, parameters: {}, specPath: null, skip: new Set(), error: null, example: null });
  current?.setSpec("");
}

// ---- your folder --------------------------------------------------------------------------------

async function refreshFolder() {
  if (!runner.info?.folder || folder.loading) return;
  folder.loading = true;
  try {
    folder.files = await listFolder();
  } catch (error) {
    folder.message = `Could not list your folder: ${error.message}`;
  }
  folder.loading = false;
  current?.refresh();
}

async function openFromFolder(path) {
  try {
    form.specification = new TextDecoder().decode(await readFolderFile(path));
    form.specPath = path;
    form.example = null;
    form.error = null;
    folder.message = null;
  } catch (error) {
    form.error = `Could not open ${path}: ${error.message}`;
  }
  current?.setSpec(form.specification);
}

async function saveToFolder() {
  const path = form.specPath ?? window.prompt("Save as (in your folder):", "spec.vcl")?.trim();
  if (!path) return;
  const name = path.endsWith(".vcl") ? path : `${path}.vcl`;
  try {
    await saveFolderFile(name, form.specification);
    form.specPath = name;
    folder.message = `Saved ${name}`;
    form.error = null;
    refreshFolder();
  } catch (error) {
    form.error = `Could not save ${name}: ${error.message}`;
  }
  current?.refresh();
}

/** A new version of a network (loaded or trained), chosen for Verify and Train from now on. */
function addVersion(name, version) {
  (form.versions[name] ??= []).push(version);
  form.networks[name] = version;
}

function chooseVersion(name, version) {
  form.networks[name] = version;
  folder.message = `${name}: ${version.fileName}`;
  current?.refresh();
}

/**
 * Once a job is over: after Verify, note its result on each network version it used; after
 * Train, add each trained network as a new version and choose it.
 */
function settle(job, rows, parsed) {
  if (!lastRun || lastRun.settled || job !== runner.job || job.status !== "done") return;
  lastRun.settled = true;
  if (job.mode === "verify" && job.exitCode === 0) {
    const text = headline(job, rows, parsed).text.replace(/ · [\d.]+ s$/, "");
    for (const version of Object.values(lastRun.used)) version.result = text;
  }
  if (job.mode === "train") {
    lastRun.added = {};
    for (const [name, bytes] of Object.entries(job.trained)) {
      const from = lastRun.used[name];
      const version = networkVersion(trainedName(form.versions[name] ?? [], from?.fileName ?? `${name}.onnx`), bytes, trainingNote(lastRun.job.properties, lastRun.job.train));
      version.note += from ? ` · from ${from.fileName}` : "";
      addVersion(name, version);
      lastRun.added[name] = version;
    }
  }
  queueMicrotask(() => current?.refresh()); // the toolbar's Networks list
}

async function saveNetwork(bytes, fileName) {
  const path = window.prompt("Save as (in your folder):", fileName)?.trim();
  if (!path) return;
  const file = path.endsWith(".onnx") ? path : `${path}.onnx`;
  try {
    await saveFolderFile(file, bytes);
    folder.message = `Saved ${file}`;
    form.error = null;
    refreshFolder();
  } catch (error) {
    form.error = `Could not save ${file}: ${error.message}`;
  }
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

const versionOf = (text) => /\d+(\.\d+)+/.exec(text ?? "")?.[0] ?? text ?? "?";

// ---- toolbar ----------------------------------------------------------------------------------

function menuItem(text, onClick) {
  const item = el("button", "vw-menu-item", text);
  item.type = "button";
  item.addEventListener("click", () => {
    closePopovers();
    onClick();
  });
  return item;
}

function buildToolbar() {
  const bar = el("div", "vw-toolbar");

  // Main action: one button whose meaning follows the state.
  const primary = el("button", "run-button vw-primary");
  primary.type = "button";
  primary.addEventListener("click", () => (isRunning() ? cancelJob() : verify()));
  const compile = el("button", "secondary-button vw-tool", "Compile");
  compile.type = "button";
  compile.title = "Compile to Marabou queries without solving them, and show them under Queries";
  compile.addEventListener("click", () => verify("compile"));
  const needs = el("span", "vw-needs");
  const trainButton = el("button", "secondary-button vw-tool", "Train ▾");
  const trainBox = el("div", "vw-train-panel");
  const train = popover(trainButton, trainBox);
  const networksButton = el("button", "secondary-button vw-tool", "Networks ▾");
  const networksBox = el("div", "vw-networks-panel");
  const networks = popover(networksButton, networksBox);

  // Open: a .vcl file, your folder (if mounted) and the examples.
  const vclInput = hiddenFileInput(".vcl,text/plain", async (file) => {
    form.specification = await file.text();
    form.specPath = null;
    form.example = null;
    form.error = null;
    current?.setSpec(form.specification);
  });
  const openButton = el("button", "secondary-button vw-tool", "Open ▾");
  const examples = [];
  for (const group of EXAMPLE_GROUPS) {
    examples.push(el("p", "vw-example-group", group.title));
    for (const example of group.examples) examples.push(menuItem(example.title, () => loadExample(example)));
  }
  const source = el("a", "inline-link vw-menu-note", "From the Vehicle tutorial ↗");
  source.href = `${TUTORIAL_REPO}/tree/${TUTORIAL_COMMIT}`;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  const folderBox = el("div");
  function renderFolderBox() {
    if (!runner.info?.folder) return folderBox.replaceChildren();
    const specs = (folder.files ?? []).filter((f) => f.path.endsWith(".vcl"));
    folderBox.replaceChildren(
      el("p", "vw-example-group", "Your folder"),
      ...specs.map((f) => menuItem(f.path, () => openFromFolder(f.path))),
      menuItem(form.specPath ? `Save to ${form.specPath}` : "Save in your folder…", saveToFolder),
    );
  }
  openButton.addEventListener("click", () => refreshFolder());
  const exampleList = el("div", "vw-example-list");
  exampleList.append(...examples, source);
  const openMenu = popover(openButton, [menuItem("New file", newFile), menuItem("Open .vcl file…", () => vclInput.click()), folderBox, exampleList]);

  // Inputs the specification declares, and which properties to verify.
  const inputsButton = el("button", "secondary-button vw-tool");
  const inputsPanel = el("div", "vw-inputs-panel");
  const propsButton = el("button", "secondary-button vw-tool");
  const propsPanel = el("div", "vw-props-panel");
  let shown = null;
  let trainShown = null;

  // Time limit for the whole run.
  const time = el("label", "vw-time", "Time limit (s) ");
  const timeInput = document.createElement("input");
  timeInput.type = "number";
  timeInput.min = "1";
  timeInput.className = "vw-number";
  timeInput.addEventListener("change", () => {
    const max = runner.info?.maxTimeout ?? 3600;
    form.timeout = Math.max(1, Math.min(max, Math.trunc(Number(timeInput.value) || 600)));
    update();
  });
  time.append(timeInput);

  const status = el("span", "vw-status");
  const tools = el("div", "vw-tools");
  tools.append(openMenu, popover(inputsButton, inputsPanel), networks, popover(propsButton, propsPanel), time, vclInput);
  const actions = el("div", "vw-actions");
  actions.append(primary, compile, train, needs, el("span", "vw-spacer"), status);
  bar.append(tools, actions);
  bar.addEventListener("click", () => fitPopovers(bar), true); // capture: popover buttons stop propagation

  function renderPropsPanel(found) {
    const boxes = found.properties.map((name) => {
      const row = el("label", "vw-prop-row");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !form.skip.has(name);
      box.addEventListener("change", () => {
        if (box.checked) form.skip.delete(name);
        else form.skip.add(name);
        current?.refreshOutput();
      });
      row.append(box, name);
      return row;
    });
    propsPanel.replaceChildren(...(boxes.length ? boxes : [el("p", "", "No @property declared.")]));
  }

  function fileRow(kind, name, accept, onFile) {
    const chosen = form[`${kind}s`][name];
    const row = el("div", "vw-input-row");
    const input = hiddenFileInput(accept, async (file) => {
      await onFile(file);
      shown = null; // redraw the panel with the new file name
      current?.refresh();
    });
    const choose = button(chosen ? "Change…" : "Choose…", { onClick: () => input.click() });
    choose.setAttribute("aria-label", `Choose ${kind} ${name}`);
    row.append(el("span", "vw-input-name", `${chosen ? "✓" : "✗"} ${name}`), el("span", "vw-input-file", chosen?.fileName ?? "not loaded"), choose, input);
    // From your folder: its files of this kind.
    const files = (folder.files ?? []).filter((f) => f.path.toLowerCase().endsWith(accept));
    if (files.length) {
      const pick = document.createElement("select");
      pick.setAttribute("aria-label", `${kind} ${name} from your folder`);
      pick.append(el("option", "", "From your folder…"), ...files.map((f) => el("option", "", f.path)));
      pick.addEventListener("change", async () => {
        try {
          await onFile(new File([await readFolderFile(pick.value)], pick.value));
          shown = null;
        } catch (error) {
          form.error = `Could not read ${pick.value}: ${error.message}`;
        }
        current?.refresh();
      });
      row.append(pick);
    }
    return row;
  }

  function renderInputsPanel(found) {
    const parts = [];
    for (const name of found.networks) {
      parts.push(fileRow("network", name, ".onnx", async (file) => {
        addVersion(name, networkVersion(file.name, new Uint8Array(await file.arrayBuffer()), "loaded"));
      }));
    }
    for (const name of found.datasets) {
      parts.push(fileRow("dataset", name, ".idx", async (file) => {
        form.datasets[name] = { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()), extension: "idx" };
      }));
    }
    for (const name of found.parameters) {
      const row = el("label", "vw-input-row");
      const input = document.createElement("input");
      input.type = "text";
      input.className = "vw-param";
      input.value = form.parameters[name] ?? "";
      input.placeholder = "number, True or False";
      input.addEventListener("input", () => {
        form.parameters[name] = input.value.trim();
        current?.refreshOutput(); // label and main button only; the panel keeps focus
      });
      row.append(el("span", "vw-input-name", name), input);
      parts.push(row);
    }
    inputsPanel.replaceChildren(...(parts.length ? parts : [el("p", "", "No networks, datasets or parameters declared.")]));
  }

  function updateStatus() {
    const c = runner.connection;
    const pill =
      c === "connected"
        ? statusPill(isRunning() ? "busy" : "ok", `${isRunning() ? "Running" : "Connected"} · Vehicle ${versionOf(runner.info?.versions?.vehicle)}`)
        : c === "connecting"
          ? statusPill("busy", "Connecting…")
          : c === "stopped" || c === "lost"
            ? statusPill("idle", "Stopped")
            : statusPill("error", "No key");
    const parts = [pill];
    if (c === "connected") {
      const stop = el("button", "vw-link-button", "Stop");
      stop.type = "button";
      stop.title = "Stop vehicle_web_gui (it also stops when you close this tab)";
      stop.addEventListener("click", stopApp);
      parts.push(stop);
    }
    status.replaceChildren(...parts);
  }

  function update() {
    const found = declarations(form.specification);
    const missing = missingInputs(found);
    primary.textContent = isRunning() ? "Cancel" : "Verify";
    primary.className = `${isRunning() ? "secondary-button" : "run-button"} vw-primary`;
    primary.disabled = !isRunning() && (!isConnected() || missing.length > 0);
    compile.disabled = isRunning() || !isConnected() || missing.length > 0;
    needs.textContent = form.loading
      ? `Loading ${form.loading}…`
      : isConnected() && !isRunning() && missing.length
        ? `Needs: ${missing.join(", ")}`
        : "";

    const key = JSON.stringify([found, folder.files?.length]);
    if (key !== shown) {
      shown = key;
      for (const name of [...form.skip]) if (!found.properties.includes(name)) form.skip.delete(name);
      renderInputsPanel(found);
      renderPropsPanel(found);
    }
    const from = found.networks.map((n) => form.networks[n]?.fileName).filter(Boolean).join(", ");
    const trainKey = JSON.stringify([found.properties, from, form.train]);
    if (trainKey !== trainShown) {
      trainShown = trainKey;
      trainBox.replaceChildren(...trainPanel(form.train, found.properties, from, () => {
        closePopovers();
        verify("train");
      }));
    }
    // Networks ▾: once there is a choice to make (or training could make one).
    const versions = Object.fromEntries(found.networks.map((n) => [n, form.versions[n] ?? []]));
    networks.hidden = !runner.info?.train && !Object.values(versions).some((list) => list.length > 1);
    networksBox.replaceChildren(...networksPanel(versions, form.networks, chooseVersion));
    train.hidden = !runner.info?.train;
    trainButton.disabled = compile.disabled;
    const inputs = found.networks.length + found.datasets.length + found.parameters.length;
    const open = missing.filter((m) => /^(network|dataset|parameter) /.test(m)).length;
    inputsButton.textContent = open ? `Inputs: ${open} missing` : `Inputs: ${inputs}`;
    inputsButton.classList.toggle("is-missing", open > 0);
    const chosen = selectedProperties(found).length;
    propsButton.textContent = `Properties: ${chosen} of ${found.properties.length}`;
    propsButton.classList.toggle("is-missing", found.properties.length > 0 && chosen === 0);
    timeInput.max = String(runner.info?.maxTimeout ?? 3600);
    if (document.activeElement !== timeInput) timeInput.value = String(form.timeout);

    if (runner.info?.folder && folder.files === null && !folder.loading && !folder.message) refreshFolder();
    renderFolderBox();
    updateStatus();
  }

  update();
  return { bar, update };
}

// ---- result pane ------------------------------------------------------------------------------

function renderAppState() {
  const c = runner.connection;
  if (c === "connecting") return statusPill("busy", "Connecting…");
  const box = el("div", "vw-setup");
  if (c === "no-token") box.append(el("h3", "", "Open the link from the terminal"), hint("It holds the key; this address alone has none."));
  else if (c === "wrong-token") box.append(el("h3", "", "Key from an earlier start"), hint("Open the latest link from the terminal."));
  else {
    const command = buildCommand({ train: !!runner.info?.train });
    const line = el("div", "vw-command");
    line.append(el("code", "vw-command-text", command), copyButton(() => command));
    box.append(el("h3", "", "vehicle_web_gui has stopped"), hint("To continue, run this again and open the new link:"), line);
  }
  return box;
}

const ICONS = { proved: "✓", false: "✗", timeout: "⏱", unknown: "?", running: "◌", pending: "○", skipped: "–" };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const baseName = (name) => name.replace(/[![].*$/, "");
const isCounterexample = (row) => row.verdict === "false" && /counterexample/i.test(row.message ?? "");

/** Final state of a row once the job is over, for properties Vehicle never finished. */
function settleRow(row, job) {
  if ((row.verdict !== "pending" && row.verdict !== "running") || job.status === "running") return row;
  if (job.status === "done" && job.outcome === "timeout") return { ...row, verdict: "timeout", label: "timeout" };
  if (job.status === "cancelled" || job.outcome === "cancelled") return { ...row, verdict: "skipped", label: "cancelled" };
  if (job.status === "done" && job.exitCode === 0) return { ...row, verdict: "unknown", label: "not reported" };
  return { ...row, verdict: "skipped", label: "not checked" };
}

/** One row for a property Vehicle verified element by element (e.g. many!0, many!1, …). */
function groupRow(name, members, job, last) {
  const count = (v) => members.filter((m) => m.verdict === v).length;
  const proved = count("proved");
  const falses = count("false");
  // Vehicle checks properties in turn: the group last reported may have elements still to come.
  const cutShort = members.includes(last) && !(job.status === "done" && job.outcome === "finished");
  const open = count("running") + count("pending") + (cutShort && !count("running") ? 1 : 0);
  const unfinished = settleRow({ verdict: "running" }, job); // what an unfinished element became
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
  return { name, verdict, label: parts.join(" · "), values: [], children: members.filter((m) => m.verdict !== "proved"), falseCount: falses, cexCount: cex };
}

/** Declared properties in spec order, each replaced by what Vehicle reported for it. */
function mergeRows(declared, reported, job) {
  const rows = [];
  const used = new Set();
  const settled = reported.map((row) => settleRow(row, job));
  const last = settled[settled.length - 1];
  for (const name of declared) {
    const matches = settled.filter((p) => p.name === name || baseName(p.name) === name);
    matches.forEach((m) => used.add(m));
    if (matches.length === 1 && matches[0].name === name) rows.push(matches[0]);
    else if (matches.length) rows.push(groupRow(name, matches, job, last));
    else rows.push(settleRow({ name, verdict: "pending", message: "", values: [] }, job));
  }
  for (const p of settled) if (!used.has(p)) rows.push(p);
  return rows.map((row) => ({ falseCount: row.verdict === "false" ? 1 : 0, cexCount: isCounterexample(row) ? 1 : 0, ...row }));
}

function renderRow(row) {
  const head = el("span", "vw-row-head");
  const label = row.label ?? (row.verdict === "pending" ? "pending" : verdictLabel(row));
  head.append(el("span", `vw-icon is-${row.verdict}`, ICONS[row.verdict] ?? "?"), el("span", "vw-row-name", row.name), el("span", "vw-row-label", `— ${label}`));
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
  for (const value of row.values ?? []) details.append(renderValue(row.name, value));
  if (children.length) {
    const list = el("div", "vw-rows vw-subrows");
    list.append(...children.slice(0, 50).map((child) => renderRow(child)));
    if (children.length > 50) list.append(hint(`${children.length - 50} more in Full output`));
    details.append(list);
  }
  return details;
}

/** A variable's value, drawn by the chosen renderer, with a choice when more than one suits it. */
function renderValue(property, value) {
  const key = `${property}/${value.name}`;
  const kinds = renderersFor(value);
  const chosen = kinds.includes(view.renderers.get(key)) ? view.renderers.get(key) : kinds[0];
  const box = el("div", "vw-value-box");
  if (kinds.length > 1) {
    const pick = document.createElement("select");
    pick.className = "vw-renderer";
    pick.setAttribute("aria-label", `Show ${value.name} as`);
    pick.append(...kinds.map((k) => Object.assign(el("option", "", RENDERERS[k].label), { value: k, selected: k === chosen })));
    pick.addEventListener("change", () => {
      view.renderers.set(key, pick.value);
      box.replaceWith(renderValue(property, value));
    });
    box.append(pick);
  }
  box.append(RENDERERS[chosen].draw(value));
  return box;
}

/** Each property's queries as a graph (from its plan), and the text of the query picked. */
function renderQueries(job, parsed) {
  const names = Object.keys(job.plans ?? {});
  const details = el("details", "vw-queries");
  details.open = view.queriesOpen;
  details.addEventListener("toggle", () => (view.queriesOpen = details.open));
  details.append(el("summary", "", `Queries (${names.length === 1 ? "1 property" : `${names.length} properties`})`));
  if (!names.includes(view.queryProperty)) view.queryProperty = names[0];
  const name = view.queryProperty;
  if (names.length > 1) {
    const pick = document.createElement("select");
    pick.setAttribute("aria-label", "Property");
    pick.append(...names.map((n) => Object.assign(el("option", "", n), { value: n, selected: n === name })));
    pick.addEventListener("change", () => {
      view.queriesOpen = true; // the toggle event can come after this redraw
      view.queryProperty = pick.value;
      view.queryPicked = null;
      current?.refreshOutput();
    });
    details.append(pick);
  }
  const plan = job.plans[name];
  if (plan.queries > MAX_DRAWN) {
    details.append(hint(`${plan.queries} queries: too many to draw.`));
    return details;
  }
  const choose = (id) => {
    view.queriesOpen = true;
    view.queryPicked = id;
    current?.refreshOutput();
  };
  const { graph } = queryGraph(name, plan.tree, parsed.queries[name], choose, view.queryPicked);
  const scroller = el("div", "vw-graph-box");
  scroller.append(graph);
  details.append(scroller);
  if (view.queryPicked != null) {
    const text = job.queries?.[name]?.[view.queryPicked];
    details.append(
      el("p", "vw-query-title", `Query ${view.queryPicked}`),
      text ? el("pre", "mono output-box vw-query-text", text) : hint("Vehicle kept no text for this query."),
    );
  } else details.append(hint("Choose a query to see its text. Colours show its answer after Verify."));
  return details;
}

function headline(job, rows, parsed) {
  const count = (v) => rows.filter((r) => r.verdict === v).length;
  const seconds = job.seconds != null ? `${job.seconds} s` : null;
  if (job.status === "running") {
    const { done, total } = parsed.progress;
    if (job.mode === "compile") return { state: "busy", text: "Compiling to queries…" };
    if (job.mode === "train") return trainHeadline(job);
    return { state: "busy", text: parsed.verifying ? `Verifying… ${done} of ${total} queries` : "Compiling the specification…" };
  }
  if (job.status === "failed") return { state: "error", text: `Failed: ${job.error}` };
  if (job.status === "cancelled" || job.outcome === "cancelled") return { state: "idle", text: "Cancelled" };
  if (job.outcome === "finished" && job.exitCode !== 0) return { state: "error", text: ["Vehicle error", seconds].filter(Boolean).join(" · ") };
  if (job.mode === "train") return trainHeadline(job);
  if (job.mode === "compile") {
    const plans = Object.values(job.plans ?? {});
    const queries = plans.reduce((n, p) => n + p.queries, 0);
    return { state: "ok", text: [`Compiled ${plural(queries, "query", "queries")} for ${plural(plans.length, "property", "properties")}`, seconds].filter(Boolean).join(" · ") };
  }
  if (rows.length === 0) return { state: job.outcome === "timeout" ? "warn" : "idle", text: ["Finished", seconds].filter(Boolean).join(" · ") };
  const counterexamples = rows.reduce((n, r) => n + r.cexCount, 0);
  const otherFalse = rows.reduce((n, r) => n + r.falseCount, 0) - counterexamples;
  const unknown = count("unknown");
  const parts = [`${count("proved")} of ${rows.length} ${rows.length === 1 ? "property holds" : "properties hold"}`];
  if (counterexamples) parts.push(plural(counterexamples, "counterexample", "counterexamples"));
  if (otherFalse) parts.push(`${otherFalse} false`);
  if (job.outcome === "timeout") parts.push("time limit reached");
  if (unknown) parts.push(`${unknown} unknown`);
  if (seconds) parts.push(seconds);
  const state = count("false") ? "error" : job.outcome === "timeout" || unknown ? "warn" : "ok";
  return { state, text: parts.join(" · ") };
}

function renderFullOutput(job, open) {
  const details = el("details", "vw-full");
  details.open = open || view.fullOutputOpen;
  details.addEventListener("toggle", () => (view.fullOutputOpen = details.open));
  const record = button("Run record", {
    title: "JSON: versions, input hashes, verdicts, and a command to repeat the run",
    onClick: async () => downloadTextFile(JSON.stringify(await runRecord(), null, 2), "vehicle-web-gui-run.json", "application/json"),
  });
  const pre = el("pre", "mono output-box vw-output-text", displayText(job.output) || "(no output yet)");
  // The pane is rebuilt as output streams in: keep the reader's place, or follow the end.
  pre.addEventListener("scroll", () => {
    view.outputScroll = { top: pre.scrollTop, atEnd: pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4 };
  });
  requestAnimationFrame(() => {
    const saved = view.outputScroll;
    if (saved) pre.scrollTop = saved.atEnd ? pre.scrollHeight : saved.top;
  });
  details.append(el("summary", "", "Full output"), record, pre);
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
          { file: fileNameOf(name, f, f.extension ?? extension), bytes: f.bytes.length, sha256: await sha256(f.bytes), ...(/, first (\d+)/.test(f.fileName ?? "") ? { note: `only the first ${/, first (\d+)/.exec(f.fileName)[1]} entries of this file` } : {}) },
        ]),
      ),
    );
  const networks = await files(run.job.networks, "onnx");
  const datasets = await files(run.job.datasets, "idx");
  const published = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{7}$/.test(versions.image ?? "");
  const args = [
    "-s spec.vcl",
    ...Object.entries(networks).map(([n, f]) => `-n ${n}:${f.file}`),
    ...Object.entries(datasets).map(([n, f]) => `-d ${n}:${f.file}`),
    ...Object.entries(run.job.parameters).map(([n, v]) => `-p ${n}:${v}`),
    ...run.job.properties.map((p) => `-y ${p}`),
  ];
  return {
    tool: "vehicle_web_gui",
    mode: run.job.mode,
    ...(run.job.train ? { training: run.job.train, losses: job?.epochs?.map((e) => e.loss) } : {}),
    page: window.location.href.split("#")[0],
    started: run.started,
    outcome: { status: job?.status, outcome: job?.outcome, exitCode: job?.exitCode, seconds: job?.seconds },
    verdicts: jobResults(job).properties.map((p) => ({ property: p.name, verdict: p.verdict, message: p.message })),
    runner: {
      image: imageRef(published ? versions.image : "latest", !!run.info?.train),
      imageRevision: versions.image ?? "unknown",
      pinned: published,
      vehicle: versions.vehicle,
      maraboupy: versions.maraboupy,
      python: versions.python,
      packages: versions.packages ?? [],
      limits: { ...(run.info?.limits ?? {}), timeoutSeconds: run.job.timeout },
    },
    inputs: { specification: run.job.specification, networks, datasets, parameters: run.job.parameters, properties: run.job.properties },
    repeat: run.job.mode === "train" ? undefined : {
      note: "Save the specification as spec.vcl next to the input files, then run this in that folder (on Windows and Mac, without --user …). It exits 0 if every property holds, 1 if not.",
      command: cliCommand({ version: published ? versions.image : "latest", args: args.join(" ") }),
    },
    output: displayText(job?.output ?? ""),
  };
}

function renderResults(found) {
  const job = runner.job;
  const parsed = jobResults(job);
  const rows = mergeRows(lastRun?.properties ?? selectedProperties(found), parsed.properties, job);
  settle(job, rows, parsed);
  const box = el("div", "vw-results");
  const { state, text } = headline(job, rows, parsed);
  const line = el("p", `vw-headline is-${state}`);
  line.append(el("span", "status-dot"), el("span", "", text));
  line.setAttribute("role", "status");
  box.append(line);
  // Which version each network was, once Networks ▾ offers a choice.
  const versioned = Object.entries(lastRun?.used ?? {}).filter(([name]) => form.versions[name]?.length > 1);
  if (versioned.length) box.append(el("p", "vw-version-note", versioned.map(([name, v]) => `${name}: ${v.fileName}`).join(" · ")));
  const epochs = job.mode === "train" && job.epochCount;
  if (job.status === "running" && (parsed.progress.total || epochs)) {
    const bar = document.createElement("progress");
    bar.className = "vw-progress";
    bar.max = epochs || parsed.progress.total;
    bar.value = epochs ? job.epochs.length : parsed.progress.done;
    box.append(bar);
  }
  const errored = job.status === "done" && job.outcome === "finished" && job.exitCode !== 0 && !!parsed.error;
  if (errored) box.append(el("pre", "vw-error-text", parsed.error));
  if (parsed.strict.size) {
    const note = el("p", "vw-note", `Strict < relaxed to ≤ in ${plural(parsed.strict.size, "property", "properties")}; a counterexample may lie on the boundary `);
    note.append(info("Marabou accepts only non-strict inequalities, so Vehicle turned x < y into x ≤ y. A reported counterexample may sit exactly on a boundary.", METHOD));
    box.append(note);
  }
  for (const warning of parsed.warnings) box.append(el("p", "vw-note", `Warning: ${warning}`));
  if (job.mode === "train" && lastRun?.added) box.append(...trainedNetworks(lastRun.added, runner.info?.folder ? saveNetwork : null));
  if (job.mode === "verify" && rows.length && !(errored && rows.every((r) => r.verdict === "skipped"))) {
    const list = el("div", "vw-rows");
    list.append(...rows.map((row) => renderRow(row)));
    box.append(list);
  }
  if (Object.keys(job.plans ?? {}).length) box.append(renderQueries(job, parsed));
  const fallback = job.status !== "running" && !errored && !Object.keys(job.plans ?? {}).length && !parsed.properties.length && job.mode !== "train";
  box.append(renderFullOutput(job, fallback));
  return box;
}

/** A training example's steps, above the results (closed with a click, and stays closed). */
function renderSteps(steps) {
  const details = el("details", "vw-steps");
  details.open = view.stepsOpen;
  details.addEventListener("toggle", () => (view.stepsOpen = details.open));
  const list = el("ol");
  list.append(...steps.map((step) => el("li", "", step)));
  details.append(el("summary", "", "Steps"), list);
  if (!runner.info?.train) details.append(hint("Train needs the training image: tick Training in Get started."));
  return details;
}

function renderOutputPane(pane) {
  const found = declarations(form.specification);
  const parts = [];
  if (form.example?.steps) parts.push(renderSteps(form.example.steps));
  if (form.error) parts.push(el("p", "error-text", form.error));
  else if (folder.message) parts.push(hint(folder.message));
  if (!isConnected()) parts.push(renderAppState());
  if (runner.job) parts.push(renderResults(found));
  else if (isConnected()) {
    parts.push(hint(found.properties.length ? `${plural(selectedProperties(found).length, "property", "properties")} to verify.` : "Mark a Bool declaration with @property to verify it."));
  }
  pane.replaceChildren(...parts);
}

// ---- page -------------------------------------------------------------------------------------

export function renderVehiclePage() {
  if (!IN_APP) return renderVerifyLanding();
  if (!form.exampleLoaded && !form.specification) loadExample();

  const page = el("section", "page-flow vw-page");
  const toolbar = buildToolbar();
  const editor = el("textarea", "vw-editor");
  editor.value = form.specification;
  editor.spellcheck = false;
  editor.wrap = "off";
  editor.setAttribute("autocapitalize", "off");
  editor.setAttribute("aria-label", "Vehicle specification (.vcl)");
  editor.placeholder = "Write a Vehicle specification here, or open an example.";
  // Colours: a highlighted copy of the text under the (transparent) textarea, kept in step.
  const colours = el("pre", "vw-highlight");
  colours.setAttribute("aria-hidden", "true");
  const sync = () => {
    colours.scrollTop = editor.scrollTop;
    colours.scrollLeft = editor.scrollLeft;
  };
  const paint = () => {
    colours.innerHTML = highlightVehicle(editor.value);
    sync();
  };
  editor.addEventListener("scroll", sync);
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
  current = {
    page,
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
  };
  renderOutputPane(output);

  const layout = el("div", "vw-layout");
  const editorBox = el("div", "vw-editor-box");
  editorBox.append(colours, editor);
  layout.append(editorBox, output);
  page.append(toolbar.bar, layout);
  return page;
}
