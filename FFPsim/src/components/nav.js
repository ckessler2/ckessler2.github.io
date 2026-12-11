export function renderNav(routes, activeRoute) {
  const nav = document.createElement("nav");
  nav.className = "subtabs";
  nav.setAttribute("aria-label", "Page");

  for (const [routeKey, route] of Object.entries(routes)) {
    const link = document.createElement("a");
    link.href = `#/${routeKey}`;
    link.className = routeKey === activeRoute ? "subtab is-active" : "subtab";
    if (routeKey === activeRoute) link.setAttribute("aria-current", "page");
    link.textContent = route.label;
    link.dataset.route = routeKey;
    nav.append(link);
  }

  return nav;
}
