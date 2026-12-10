/** A label and an input on one row (site.css .field). `label` is trusted HTML from defaults.js. */
export function createField({ name, label, value, type = "number", wide = false, options = [] }) {
  const wrapper = document.createElement("div");
  wrapper.className = wide ? "field field-wide" : "field";

  const title = document.createElement("label");
  title.htmlFor = `field-${name}`;
  title.innerHTML = label;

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
    input.value = String(value);
  }
  input.id = `field-${name}`;
  input.name = name;

  wrapper.append(title, input);
  return { wrapper, input };
}
