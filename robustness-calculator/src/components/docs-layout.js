// Building blocks for the documentation pages (Estimate Method and Results, Verify Method):
// a page with an "On this page" table of contents, sections that open with a one-sentence summary,
// an "In short" box, small cards, definition lists and scrolling tables. Styles: css/docs.css.

import { el } from "./ui.js";

/** Append mixed content (strings, nodes, arrays of either) to a node. */
function fill(node, content) {
  for (const part of [].concat(content ?? [])) {
    if (part === null || part === undefined || part === false) continue;
    node.append(typeof part === "string" ? document.createTextNode(part) : part);
  }
  return node;
}

/** A paragraph from mixed content. */
export function p(...parts) {
  return fill(el("p"), parts);
}

/** The "In short" box at the top of a page. */
export function inShort(...content) {
  const box = el("section", "docs-short");
  box.setAttribute("aria-label", "In short");
  box.append(el("p", "docs-eyebrow", "In short"));
  return fill(box, content);
}

/** Small cards side by side: [{ title, text, tone? }]; tone adds a coloured marker (certified, counterexample, unknown). */
export function cards(items, className = "") {
  const list = el("ul", `docs-cards ${className}`.trim());
  for (const item of items) {
    const li = el("li", item.tone ? `docs-card tone-${item.tone}` : "docs-card");
    const title = el("strong", "docs-card-title");
    fill(title, item.title);
    li.append(title, fill(el("p"), item.text));
    list.append(li);
  }
  return list;
}

/** A definition list: [[term, description], …]; term and description can be strings or nodes. */
export function defs(items, className = "") {
  const dl = el("dl", `docs-defs ${className}`.trim());
  for (const [term, description] of items) {
    dl.append(fill(el("dt"), term), fill(el("dd"), description));
  }
  return dl;
}

/** Bullet or numbered list from mixed items. */
export function bullets(items, { ordered = false, className = "" } = {}) {
  const list = el(ordered ? "ol" : "ul", `bullet-list docs-list ${className}`.trim());
  for (const item of items) list.append(fill(el("li"), item));
  return list;
}

/** A small table that scrolls inside its own frame: head [labels], rows [[cells]]. */
export function table(head, rows, { className = "", caption } = {}) {
  const wrap = el("div", `docs-table-wrap ${className}`.trim());
  const t = el("table", "data-table docs-table");
  if (caption) t.append(fill(el("caption"), caption));
  const tr = el("tr");
  for (const h of head) tr.append(fill(el("th"), h));
  const thead = el("thead");
  thead.append(tr);
  const tbody = el("tbody");
  for (const row of rows) {
    const r = el("tr");
    for (const cell of row) r.append(fill(el("td"), cell));
    tbody.append(r);
  }
  t.append(thead, tbody);
  wrap.append(t);
  return wrap;
}

/** A sub-heading inside a section. */
export function subhead(text, ...extra) {
  const h = el("h3", "docs-h3", text);
  for (const node of extra) h.append(" ", node);
  return h;
}

/** A note with a left rule (warnings and recorded decisions). */
export function callout(content, tone = "warn") {
  return fill(el("div", `docs-callout tone-${tone}`), content);
}

/**
 * A documentation page.
 * header: nodes above the sections (title, "In short").
 * sections: [{ id, title?, summary, body: [nodes] }]; the summary is the section's first, plain-words sentence.
 */
export function docsPage({ header = [], sections, className = "" }) {
  const layout = el("div", `docs-layout ${className}`.trim());
  const article = el("article", "page-card prose docs-article");
  fill(article, header);
  for (const s of sections) {
    const section = el("section", "docs-section");
    section.id = `docs-${s.id}`;
    if (s.title) section.append(el("h2", "", s.title));
    else section.classList.add("docs-section-untitled");
    if (s.summary) section.append(fill(el("p", "docs-summary"), s.summary));
    fill(section, s.body);
    article.append(section);
  }
  layout.append(article);
  return layout;
}


/** Page title with an optional one-line subtitle. */
export function pageTitle(title, subtitle) {
  const head = el("header", "docs-title");
  head.append(el("h1", "", title));
  if (subtitle) head.append(fill(el("p", "docs-subtitle"), subtitle));
  return head;
}
