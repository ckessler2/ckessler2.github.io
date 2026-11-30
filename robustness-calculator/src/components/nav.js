// Navigation tabs (styles: .subtabs in style.css). The router decides which rows to show.

function link(href, text, className, current) {
  const a = document.createElement("a");
  a.href = href;
  a.className = current ? `${className} is-active` : className;
  a.textContent = text;
  if (current) a.setAttribute("aria-current", "page");
  return a;
}

/** A row of tabs: items [[routeKey, label]]; `active` is the key to mark. */
export function renderTabs(items, active, { label = "Page", className = "" } = {}) {
  const nav = document.createElement("nav");
  nav.className = `subtabs ${className}`.trim();
  nav.setAttribute("aria-label", label);
  for (const [key, text] of items) nav.append(link(`#/${key}`, text, "subtab", key === active));
  return nav;
}
