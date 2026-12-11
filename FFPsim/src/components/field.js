import { renderMath } from "../app/math.js";

// Long values (0.385945736987253) show as 6 significant figures; the exact value is kept and
// used until the box is edited, and shows on hover.
const short = (value) => {
  const number = Number(value);
  return value === "" || !Number.isFinite(number) ? String(value) : String(Number(number.toPrecision(6)));
};

export function setNumber(input, value) {
  const shown = short(value);
  input.value = shown;
  if (shown !== String(value)) {
    input.dataset.exact = String(value);
    input.dataset.shown = shown;
    input.title = String(value);
  } else {
    clearExact(input);
  }
}

function clearExact(input) {
  delete input.dataset.exact;
  delete input.dataset.shown;
  input.removeAttribute("title");
}

/** The box's value: the exact one while the shortened value is untouched. */
export function fieldValue(input) {
  return input.dataset.exact !== undefined && input.value === input.dataset.shown
    ? input.dataset.exact
    : input.value;
}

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
    if (type === "number") setNumber(input, value);
    else input.value = String(value);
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
      clearExact(input);
      input.value = short(slider.value);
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
