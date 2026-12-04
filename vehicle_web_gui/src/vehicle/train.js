// Train (the image's `train` tag only): the settings panel, the headline while training, and the
// trained networks afterwards. The runner's train.py lowers the loss Vehicle compiles from the
// chosen properties and returns each network with new weights in the same ONNX graph; the page
// adds it to Networks ▾ as a new version.

import { el, button, hint, info } from "../components/ui.js";
import { downloadTextFile } from "../components/download.js";

const METHOD = "#/verify-method";
const LOGICS = ["Vehicle", "DL2"];
const short = (x) => (Math.abs(x) >= 1000 || (x !== 0 && Math.abs(x) < 0.001) ? x.toExponential(2) : String(Number(x.toPrecision(3))));

/** "property9 · 1 epoch · rate 0.001 · Vehicle": how a version was trained. */
export const trainingNote = (properties, s) =>
  `trained: ${properties.join(", ")} · ${s.epochs} epoch${s.epochs === 1 ? "" : "s"} · rate ${s.learningRate} · ${s.logic}`;

function numberField(label, settings, key, { min, step, whole }) {
  const row = el("label", "vw-train-row");
  const input = document.createElement("input");
  input.type = "number";
  input.className = "vw-number";
  input.min = String(min);
  input.step = String(step);
  input.value = String(settings[key]);
  input.addEventListener("change", () => {
    const value = whole ? Math.trunc(Number(input.value)) : Number(input.value);
    if (Number.isFinite(value) && value >= min) settings[key] = value;
    input.value = String(settings[key]);
  });
  row.append(el("span", "", label), input);
  return row;
}

/** The panel under Train: which properties, how to train, and which network versions it starts from. */
export function trainPanel(settings, properties, from, onStart) {
  settings.properties = settings.properties.filter((p) => properties.includes(p));
  if (!settings.properties.length && properties.length) settings.properties = [properties[0]];
  const start = button("Start training", { primary: true, onClick: onStart, disabled: !settings.properties.length });
  const boxes = el("div", "vw-train-props");
  for (const name of properties) {
    const row = el("label", "vw-prop-row");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = settings.properties.includes(name);
    box.addEventListener("change", () => {
      settings.properties = properties.filter((p) => (p === name ? box.checked : settings.properties.includes(p)));
      start.disabled = !settings.properties.length;
    });
    row.append(box, name);
    boxes.append(row);
  }
  const logicRow = el("label", "vw-train-row");
  const logic = document.createElement("select");
  logic.append(...LOGICS.map((o) => Object.assign(el("option", "", o), { value: o, selected: o === settings.logic })));
  logic.addEventListener("change", () => (settings.logic = logic.value));
  logicRow.append(el("span", "", "Logic"), logic, info("How Vehicle turns a property into a loss: its own logic, or DL2's.", METHOD));
  return [
    el("p", "vw-example-group", "Properties to train"),
    properties.length ? boxes : el("p", "", "No property declared."),
    numberField("Epochs", settings, "epochs", { min: 1, step: 1, whole: true }),
    numberField("Batch size", settings, "batch", { min: 1, step: 1, whole: true }),
    numberField("Learning rate", settings, "learningRate", { min: 0.000001, step: "any" }),
    logicRow,
    hint(`Starts from ${from || "the chosen networks"} (Networks ▾) and adds the result there. Verify it after.`),
    start,
  ];
}

export function trainHeadline(job) {
  const last = job.epochs[job.epochs.length - 1];
  if (job.status === "running") {
    if (!last) return { state: "busy", text: "Compiling the loss…" };
    return { state: "busy", text: `Training… epoch ${last.epoch} of ${job.epochCount} · loss ${short(last.loss)}` };
  }
  if (job.status === "failed") return { state: "error", text: `Failed: ${job.error}` };
  if (job.status === "cancelled" || job.outcome === "cancelled") return { state: "idle", text: "Cancelled" };
  if (job.outcome === "timeout") return { state: "warn", text: "Time limit reached; nothing saved" };
  if (job.exitCode !== 0 || !last) {
    const reason = job.output.trim().split("\n").pop();
    return { state: "error", text: `Training failed${reason ? `: ${reason}` : ""}` };
  }
  const first = job.epochs[0];
  return { state: "ok", text: `Trained ${last.epoch} epoch${last.epoch === 1 ? "" : "s"} · loss ${short(first.loss)} → ${short(last.loss)} · ${job.seconds} s` };
}

/** The versions a training run added: download one, or save it in your folder. */
export function trainedNetworks(added, saveNetwork) {
  return Object.entries(added).map(([name, version]) => {
    const row = el("div", "vw-trained");
    row.append(
      el("span", "vw-version-text", `${name} is now ${version.fileName}. Press Verify; switch back under Networks ▾.`),
      button("Download", { onClick: () => downloadTextFile(version.bytes, version.fileName, "application/octet-stream") }),
    );
    if (saveNetwork) row.append(button("Save in your folder…", { onClick: () => saveNetwork(version.bytes, version.fileName) }));
    return row;
  });
}
