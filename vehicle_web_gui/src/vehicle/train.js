// Train (the image's `train` tag only): the settings panel, the headline while training, and the
// trained networks afterwards. The runner's train.py lowers the loss Vehicle compiles from one
// property and returns each network with new weights in the same ONNX graph.

import { el, button, hint, info } from "../components/ui.js";
import { downloadTextFile } from "../components/download.js";

const METHOD = "#/verify-method";
const LOGICS = ["Vehicle", "DL2"];
const short = (x) => (Math.abs(x) >= 1000 || (x !== 0 && Math.abs(x) < 0.001) ? x.toExponential(2) : String(Number(x.toPrecision(3))));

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

/** The panel under Train: which property, and how to train. */
export function trainPanel(settings, properties, onStart) {
  if (!properties.includes(settings.property)) settings.property = properties[0] ?? null;
  const pick = (label, options, key) => {
    const row = el("label", "vw-train-row");
    const select = document.createElement("select");
    select.append(...options.map((o) => Object.assign(el("option", "", o), { value: o, selected: o === settings[key] })));
    select.addEventListener("change", () => (settings[key] = select.value));
    row.append(el("span", "", label), select);
    return row;
  };
  const logic = pick("Logic", LOGICS, "logic");
  logic.append(info("How Vehicle turns the property into a loss: its own logic, or DL2's.", METHOD));
  const start = button("Start training", { primary: true, onClick: onStart, disabled: !settings.property });
  return [
    properties.length ? pick("Property", properties, "property") : el("p", "", "No property chosen."),
    numberField("Epochs", settings, "epochs", { min: 1, step: 1, whole: true }),
    numberField("Batch size", settings, "batch", { min: 1, step: 1, whole: true }),
    numberField("Learning rate", settings, "learningRate", { min: 0.000001, step: "any" }),
    logic,
    hint("Changes the network's weights to make the property hold more often. Verify the result."),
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
  if (job.exitCode !== 0 || !last) return { state: "error", text: "Training failed: see Full output" };
  const first = job.epochs[0];
  return { state: "ok", text: `Trained ${last.epoch} epochs · loss ${short(first.loss)} → ${short(last.loss)} · ${job.seconds} s` };
}

/** Each trained network: use it for Verify, download it, or save it in your folder. */
export function trainedNetworks(job, run, { useNetwork, saveNetwork }) {
  return Object.entries(job.trained).map(([name, bytes]) => {
    const original = (run?.job.networks[name]?.fileName ?? `${name}.onnx`).replace(/ \(example\)$/, "").split("/").pop();
    const fileName = `trained-${original.endsWith(".onnx") ? original : `${original}.onnx`}`;
    const row = el("div", "vw-trained");
    row.append(
      el("span", "vw-row-name", name),
      button("Use for Verify", { primary: true, onClick: () => useNetwork(name, bytes, fileName) }),
      button("Download", { onClick: () => downloadTextFile(bytes, fileName, "application/octet-stream") }),
    );
    if (saveNetwork) row.append(button("Save in your folder…", { onClick: () => saveNetwork(name, bytes, fileName) }));
    return row;
  });
}
