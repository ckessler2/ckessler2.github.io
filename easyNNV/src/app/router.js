import { renderTabs } from "../components/nav.js";
import { el } from "../components/ui.js";
import { renderVehiclePage } from "../pages/vehicle-page.js";
import { renderVehicleMethodPage } from "../pages/vehicle-method-page.js";

// The app (served by the Docker container) has two tabs, Editor and About; the public site has Get
// started and About. Estimate, which used to be a third tab here, is its own site at ../Estimate/.
const IN_APP = document.documentElement.dataset.app === "1";
export const APP_NAME = "easyNNV";

// Tabs, in nav order, grouped by tool. The group is shown as a label in the nav.
const routes = IN_APP
  ? {
      verify: { group: APP_NAME, label: "Editor", render: renderVehiclePage },
      "verify-method": { group: APP_NAME, label: "About", render: renderVehicleMethodPage },
    }
  : {
      verify: { group: APP_NAME, label: "Get started", render: renderVehiclePage },
      "verify-method": { group: APP_NAME, label: "About", render: renderVehicleMethodPage },
    };

// Earlier tab names, so old links keep working.
const aliases = {
  vehicle: "verify",
  "vehicle-method": "verify-method",
};

// Estimate's old addresses here (#/estimate…, #/check…, #/rapid…) now live at ../Estimate/.
const ESTIMATE_ROUTES = /^(estimate|estimate-method|estimate-results|check|method|results|rapid|rapid-method|rapid-results)$/;

const DEFAULT_ROUTE = "verify";

// Browser and search titles (30–60 characters).
const TITLES = {
  verify: "easyNNV: web interface for Vehicle and verifiers, in Docker",
  "verify-method": "About easyNNV: Vehicle and its verifiers in Docker",
};

function resolveRoute() {
  const key = window.location.hash.replace(/^#\/?/, "").split("?")[0] || DEFAULT_ROUTE;
  const routeKey = aliases[key] ?? key;
  return routes[routeKey] ? routeKey : DEFAULT_ROUTE;
}

function displayToggles(appState, state, render) {
  const toggle = (text, checked, onChange) => {
    const label = el("label", "header-check");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    label.append(input, " ", text);
    return label;
  };
  const box = el("div", "header-checks");
  box.append(
    toggle("Sans serif", appState.useSansSerif, (v) => {
      state.set("useSansSerif", v);
      render();
    }),
    toggle("Dark mode", appState.useDarkMode, (v) => {
      state.set("useDarkMode", v);
      render();
    }),
  );
  return box;
}

const REPO = "https://github.com/ckessler2/ckessler2.github.io";

function footer() {
  const node = el("footer", "site-footer");
  const link = (text, href) => {
    const a = el("a", "inline-link", text);
    a.href = href;
    return a;
  };
  node.append(
    "By Colin Kessler (",
    link("Homepage", "https://ckessler2.github.io/"),
    ") · ",
    link("Source", `${REPO}/tree/main/easyNNV`),
    " · ",
    link("Issues", `${REPO}/issues`),
    " · ",
    link("Cite", `${REPO}/blob/main/easyNNV/CITATION.cff`),
    " · ",
    link("MIT licence", `${REPO}/blob/main/easyNNV/LICENSE`),
  );
  return node;
}

export function createRouter(root, state) {
  function render() {
    const requested = window.location.hash.replace(/^#\/?/, "").split("?")[0];
    if (!IN_APP && ESTIMATE_ROUTES.test(requested)) {
      window.location.replace(`../Estimate/${window.location.hash}`);
      return;
    }
    const activeRoute = resolveRoute();
    const appState = state.getState();
    document.body.dataset.fontMode = appState.useSansSerif ? "sans" : "serif";
    document.body.dataset.theme = appState.useDarkMode ? "dark" : "light";
    try {
      localStorage.setItem(
        "easynnv-display",
        JSON.stringify({ useDarkMode: appState.useDarkMode, useSansSerif: appState.useSansSerif }),
      );
    } catch {
      /* storage unavailable: the settings last for this visit */
    }
    root.replaceChildren();
    document.title = TITLES[activeRoute]; // the same in the app and on the site

    const shell = el("div", "site-shell");
    const header = el("header", "site-header");
    const bar = el("div", "header-bar");
    // The landing page's main heading is the site title; other pages have their own <h1>.
    const brand = el(activeRoute === "verify" ? "h1" : "p", "header-brand");
    const title = el("a", "site-title", APP_NAME);
    title.href = "#/verify";
    const vehicle = el("a", "inline-link", "Vehicle");
    vehicle.href = "https://vehicle-lang.readthedocs.io/";
    const tagline = el("span", "site-tagline");
    tagline.append("Web interface for ", vehicle, " and verifiers, running in Docker");
    brand.append(title);
    bar.append(brand, tagline, el("span", "header-spacer"), displayToggles(appState, state, render));
    header.append(bar, renderTabs(Object.entries(routes).map(([key, route]) => [key, route.label]), activeRoute));

    const pageRoot = document.createElement("main");
    pageRoot.className = "page-stack";
    pageRoot.append(routes[activeRoute].render({ state, rerender: render }));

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
