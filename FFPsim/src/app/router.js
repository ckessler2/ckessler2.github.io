import { renderNav } from "../components/nav.js";
import { renderSourcePage } from "../pages/source-page.js";
import { renderQuiescentPage } from "../pages/quiescent-page.js";
import { renderAboutPage } from "../pages/about-page.js";
import { renderEquationsPage } from "../pages/equations-page.js";

// Tabs, in the order shown; the simulator is the default page.
const routes = {
  quiescent: {
    label: "Simulator",
    render: renderQuiescentPage,
  },
  equations: {
    label: "Equations",
    render: renderEquationsPage,
  },
  about: {
    label: "About",
    render: renderAboutPage,
  },
  source: {
    label: "Source code",
    render: renderSourcePage,
  },
};

const REPO = "https://github.com/ckessler2/ckessler2.github.io";
const TITLES = {
  quiescent: "FFPsim: a simulator for two-dimensional falling plates",
  equations: "FFPsim equations: the falling plate model",
  about: "About FFPsim: the falling plate model and its sources",
  source: "FFPsim source code: the falling plate model in MATLAB",
};

function link(text, href, className = "inline-link") {
  const a = document.createElement("a");
  a.className = className;
  a.textContent = text;
  a.href = href;
  return a;
}

/** Dark mode, as in vehicle_web_gui's header, and FoilSim style (foilsim.css). No Sans serif box (owner, 2026-12-11). */
function displayToggles(appState, state, render) {
  const toggle = (text, checked, onChange) => {
    const label = document.createElement("label");
    label.className = "header-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => {
      onChange(input.checked);
      render();
    });
    label.append(input, " ", text);
    return label;
  };
  const box = document.createElement("div");
  box.className = "header-checks";
  box.append(
    toggle("Dark mode", appState.useDarkMode, (v) => state.setUseDarkMode(v)),
    toggle("FoilSim style", appState.useFoilSimStyle, (v) => state.setUseFoilSimStyle(v)),
  );
  return box;
}

function footer() {
  const node = document.createElement("footer");
  node.className = "site-footer";
  node.append(
    "FFPsim: Freely Falling Plate Simulator by Colin Kessler (",
    link("Homepage", "https://ckessler2.github.io/"),
    ") · ",
    link("Source", `${REPO}/tree/main/FFPsim`),
    " · ",
    Object.assign(link("Preview", "https://browsercode.io/github/ckessler2/ckessler2.github.io"), { title: "Newest version from GitHub, running in your browser (BrowserCode)" }),
  );
  return node;
}

function resolveRoute() {
  const routeKey = window.location.hash.replace(/^#\/?/, "") || "quiescent";
  return routes[routeKey] ? routeKey : "quiescent";
}

export function createRouter(root, state) {
  // The logo is as tall as the header, however the tabs and checkboxes wrap (owner, 2026-12-11):
  // CSS sizes it from the bar's height, kept in --logo-size.
  const barSize = new ResizeObserver(([entry]) =>
    entry.target.parentElement.style.setProperty("--logo-size", `${entry.target.offsetHeight}px`));

  function render() {
    const activeRoute = resolveRoute();
    const appState = state.getState();
    document.body.dataset.theme = appState.useDarkMode ? "dark" : "light";
    document.body.dataset.style = appState.useFoilSimStyle ? "foilsim" : "default";
    document.title = TITLES[activeRoute];
    root.replaceChildren();

    const shell = document.createElement("div");
    shell.className = "site-shell";

    // Header: the logo (the title), the tabs, then the display toggles.
    const header = document.createElement("header");
    header.className = "site-header";
    const bar = document.createElement("div");
    bar.className = "header-bar";
    // The logo carries the name (its alt text is the page's main heading).
    const logo = document.createElement("img");
    logo.className = "page-image";
    logo.src = "logo.png";
    logo.alt = "FFPsim";
    const brand = document.createElement("h1");
    brand.className = "header-brand";
    const home = link("", "#/quiescent", "site-title");
    home.append(logo);
    brand.append(home);
    const spacer = document.createElement("span");
    spacer.className = "header-spacer";
    // The tabs sit in the bar beside the logo; the name is in the footer (owner, 2026-12-10).
    bar.append(renderNav(routes, activeRoute), spacer, displayToggles(appState, state, render));
    header.append(brand, bar);
    barSize.disconnect();
    barSize.observe(bar);

    const pageRoot = document.createElement("main");
    pageRoot.className = "page-stack";
    pageRoot.append(routes[activeRoute].render({ state }));

    // Phones: the Source code tab sits at the bottom instead (owner, 2026-12-11; CSS shows one or the other).
    const bottomTabs = renderNav({ source: routes.source }, activeRoute);
    bottomTabs.classList.add("bottom-tabs");

    shell.append(header, pageRoot, bottomTabs, footer());
    root.append(shell);
  }

  return {
    start() {
      window.addEventListener("hashchange", render);
      render();
    },
  };
}
