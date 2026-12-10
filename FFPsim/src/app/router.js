import { renderNav } from "../components/nav.js";
import { renderSourcePage } from "../pages/source-page.js";
import { renderQuiescentPage } from "../pages/quiescent-page.js";
import { renderAboutPage } from "../pages/about-page.js";

// Tabs, in the order shown; the simulator is the default page.
const routes = {
  quiescent: {
    label: "Simulator",
    render: renderQuiescentPage,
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

/** Sans serif and Dark mode, as in vehicle_web_gui's header, and FoilSim style (foilsim.css). */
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
    toggle("Sans serif", appState.useSansSerif, (v) => state.setUseSansSerif(v)),
    toggle("Dark mode", appState.useDarkMode, (v) => state.setUseDarkMode(v)),
    toggle("FoilSim style", appState.useFoilSimStyle, (v) => state.setUseFoilSimStyle(v)),
  );
  return box;
}

function footer() {
  const node = document.createElement("footer");
  node.className = "site-footer";
  node.append(
    "By Colin Kessler (",
    link("Homepage", "https://colinkessler.space/"),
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
  function render() {
    const activeRoute = resolveRoute();
    const appState = state.getState();
    document.body.dataset.fontMode = appState.useSansSerif ? "sans" : "serif";
    document.body.dataset.theme = appState.useDarkMode ? "dark" : "light";
    document.body.dataset.style = appState.useFoilSimStyle ? "foilsim" : "default";
    document.title = TITLES[activeRoute];
    root.replaceChildren();

    const shell = document.createElement("div");
    shell.className = "site-shell";

    // Header: the logo (the title), the tagline, the display toggles, then the tabs.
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
    const tagline = document.createElement("span");
    tagline.className = "site-tagline";
    tagline.textContent = "Freely Falling Plate simulator";
    const spacer = document.createElement("span");
    spacer.className = "header-spacer";
    // The tabs sit in the bar, after the tagline (owner, 2026-12-10).
    bar.append(tagline, renderNav(routes, activeRoute), spacer, displayToggles(appState, state, render));
    header.append(brand, bar);

    const pageRoot = document.createElement("main");
    pageRoot.className = "page-stack";
    pageRoot.append(routes[activeRoute].render({ state }));

    shell.append(header, pageRoot, footer());
    root.append(shell);
  }

  return {
    start() {
      window.addEventListener("hashchange", render);
      render();
    },
  };
}
