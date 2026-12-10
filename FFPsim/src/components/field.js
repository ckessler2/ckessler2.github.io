import { renderMath } from "../app/math.js";

/** A label and an input on one row (site.css .field). The label is TeX (`labelTex`) or plain text. */
export function createField({ name, label, labelTex, range, min, value, type = "number", wide = false, options = [] }) {
  const wrapper = document.createElement("div");
  wrapper.className = wide ? "field field-wide" : "field";

  const title = document.createElement("label");
  title.htmlFor = `field-${name}`;
  if (labelTex) renderMath(labelTex, title);
  else title.textContent = label;

  let input;
  if (type === "select") {
    input = document.createElement("select");
    for (const option of options) {
      const optionNode = document.createElement("option");
      optionNode.value = option.value;
      optionNode.textContent = option.label;
      optionNode.selected = option.value === value;
      input.append(optionNode);
    }
  } else {
    input = document.createElement("input");
    input.type = type;
    if (type === "number") input.step = "any";
    if (min !== undefined) input.min = String(min);
    input.value = String(value);
  }
  input.id = `field-${name}`;
  input.name = name;

  wrapper.append(title, input);

  // A slider beside the number box: moving it types into the box (which fires the box's events).
  if (range) {
    const [min, max] = range;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String((max - min) / 1000);
    slider.value = String(value);
    slider.setAttribute("aria-label", name);
    slider.addEventListener("input", () => {
      input.value = slider.value;
      input.dispatchEvent(new Event("input"));
    });
    input.addEventListener("input", () => {
      slider.value = input.value;
    });
    wrapper.classList.add("field-slider");
    title.after(slider);
  }
  return { wrapper, input };
}
