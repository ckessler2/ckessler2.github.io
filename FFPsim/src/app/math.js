// Typesets LaTeX with KaTeX (loaded in index.html). Falls back to the raw TeX if KaTeX is missing.
export function renderMath(tex, container, { inline = true } = {}) {
  if (!container) {
    return;
  }
  container.replaceChildren();
  if (!tex) {
    return;
  }
  if (!window.katex) {
    container.textContent = tex;
    return;
  }
  window.katex.render(tex, container, { displayMode: !inline, throwOnError: false });
}
