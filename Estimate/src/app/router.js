import { renderTabs } from "../components/nav.js";
import { el } from "../components/ui.js";
import { renderCheckPage } from "../pages/check-page.js";
import { renderMethodPage } from "../pages/method-page.js";
import { renderResultsPage } from "../pages/results-page.js";
import { renderMath } from "./math.js";

// Estimate (deprecated): in-browser bounds on robust accuracy for ONNX models. It moved here from
// easyNNV's site on 2026-12-02 and is kept as it was; easyNNV is the maintained tool.
export const APP_NAME = "Estimate";

const routes = {
  estimate: { label: "Run", render: renderCheckPage },
  "estimate-method": { label: "Method", render: renderMethodPage },
  "estimate-results": { label: "Results", render: renderResultsPage },
};

// Earlier tab names, so old links keep working.
const aliases = {
  check: "estimate",
  method: "estimate-method",
  results: "estimate-results",
  rapid: "estimate",
  "rapid-method": "estimate-method",
  "rapid-results": "estimate-results",
};

const DEFAULT_ROUTE = "estimate";

// Browser and search titles (30–60 characters).
const TITLES = {
  estimate: "Estimate: robustness bounds for ONNX models in the browser",
  "estimate-method": "Estimate method: CROWN bounds and PGD attacks",
  "estimate-results": "Estimate results on VNN-COMP benchmarks",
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
    link("Source", `${REPO}/tree/main/Estimate`),
    " · ",
    link("Issues", `${REPO}/issues`),
    " · ",
    link("MIT licence", `${REPO}/blob/main/Estimate/LICENSE`),
  );
  return node;
}

export function createRouter(root, state, worker) {
  function render() {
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
    document.title = TITLES[activeRoute];

    const shell = el("div", "site-shell");
    const header = el("header", "site-header");
    const bar = el("div", "header-bar");
    const brand = el(activeRoute === "estimate" ? "h1" : "p", "header-brand");
    const title = el("a", "site-title", APP_NAME);
    title.href = "#/estimate";
    brand.append(title);
    const easy = el("a", "inline-link", "easyNNV");
    easy.href = "../easyNNV/";
    const tagline = el("span", "site-tagline");
    tagline.append("Deprecated: in-browser robustness bounds for ONNX models. For complete verification, use ", easy, ".");
    bar.append(brand, tagline, el("span", "header-spacer"), displayToggles(appState, state, render));
    header.append(
      bar,
      renderTabs(Object.entries(routes).map(([key, route]) => [key, route.label]), activeRoute),
    );

    const pageRoot = document.createElement("main");
    pageRoot.className = "page-stack";
    pageRoot.append(routes[activeRoute].render({ state, worker, renderMath, rerender: render }));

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
