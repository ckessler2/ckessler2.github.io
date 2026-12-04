// Networks ▾: every version of each network in this tab (the file loaded, and each trained one),
// with its last Verify result. The chosen version is the one Verify and Train use, so a trained
// network can be compared with the one it came from by switching and verifying again.

import { el } from "../components/ui.js";

/** A version of a network: its file, how it came about, and its last Verify result. */
export const networkVersion = (fileName, bytes, note) => ({ fileName, bytes, note, result: null });

/** The name a trained version gets: model.onnx → model-trained-1.onnx, -2, … */
export function trainedName(versions, original) {
  const base = original.replace(/ \(example\)$/, "").replace(/, first \d+$/, "").split("/").pop().replace(/-trained-\d+\.onnx$|\.onnx$/, "");
  const taken = new Set(versions.map((v) => v.fileName));
  let n = 1;
  while (taken.has(`${base}-trained-${n}.onnx`)) n++;
  return `${base}-trained-${n}.onnx`;
}

/** The panel: one list per network, a radio button per version. */
export function networksPanel(versions, chosen, onPick) {
  const names = Object.keys(versions).filter((name) => versions[name].length);
  const parts = [];
  for (const name of names) {
    if (names.length > 1) parts.push(el("p", "vw-example-group", name));
    for (const v of versions[name]) {
      const row = el("label", "vw-version");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `network-${name}`;
      radio.checked = chosen[name] === v;
      radio.addEventListener("change", () => onPick(name, v));
      const text = el("span", "vw-version-text");
      const detail = [v.note, v.result ? `last Verify: ${v.result}` : "not verified yet"].filter(Boolean).join(" · ");
      text.append(el("span", "vw-version-name", v.fileName), el("span", "vw-version-note", detail));
      row.append(radio, text);
      parts.push(row);
    }
  }
  return parts.length ? parts : [el("p", "", "No networks loaded.")];
}
