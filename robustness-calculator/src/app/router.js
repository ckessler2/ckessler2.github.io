import { renderTabs } from "../components/nav.js";
import { el } from "../components/ui.js";
import { renderCheckPage } from "../pages/check-page.js";
import { renderMethodPage } from "../pages/method-page.js";
import { renderResultsPage } from "../pages/results-page.js";
import { renderVehiclePage } from "../pages/vehicle-page.js";
import { renderVehicleMethodPage } from "../pages/vehicle-method-page.js";
import { renderMath } from "./math.js";

// The app (served by the Docker container) is easyNNV alone: the editor, and its Method page reached
// from a link; no tabs. The public site: easyNNV's landing page and Method, and Estimate (a
// separate tool) in a third tab, whose own pages show in a second row.
const IN_APP = document.documentElement.dataset.app === "1";
export const APP_NAME = "easyNNV";

// Tabs, in nav order, grouped by tool. The group is shown as a label in the nav.
const routes = IN_APP
  ? {
      verify: { group: APP_NAME, label: "Editor", render: renderVehiclePage },
      "verify-method": { group: APP_NAME, label: "Method", render: renderVehicleMethodPage },
    }
  : {
      verify: { group: APP_NAME, label: "Get started", render: renderVehiclePage },
      "verify-method": { group: APP_NAME, label: "Method", render: renderVehicleMethodPage },
      estimate: { group: "Estimate", label: "Run", render: renderCheckPage },
      "estimate-method": { group: "Estimate", label: "Method", render: renderMethodPage },
      "estimate-results": { group: "Estimate", label: "Results", render: renderResultsPage },
    };

// Earlier tab names, so old links keep working.
const aliases = {
  check: "estimate",
  method: "estimate-method",
  results: "estimate-results",
  rapid: "estimate",
  "rapid-method": "estimate-method",
  "rapid-results": "estimate-results",
  vehicle: "verify",
  "vehicle-method": "verify-method",
};

const DEFAULT_ROUTE = "verify";

// Browser and search titles (30–60 characters).
const TITLES = {
  verify: "easyNNV: a web frontend for Vehicle network verification",
  "verify-method": "How easyNNV works: Vehicle and Marabou in Docker",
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
    link("Source", `${REPO}/tree/main/robustness-calculator`),
    " · ",
    link("Issues", `${REPO}/issues`),
    " · ",
    link("Cite", `${REPO}/blob/main/robustness-calculator/CITATION.cff`),
    " · ",
    link("MIT licence", `${REPO}/blob/main/robustness-calculator/LICENSE`),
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
    document.title = IN_APP ? APP_NAME : TITLES[activeRoute];

    const shell = el("div", "site-shell");
    const header = el("header", "site-header");
    const bar = el("div", "header-bar");
    if (IN_APP) {
      const title = el("a", "site-title", APP_NAME);
      title.href = "#/verify";
      bar.append(title);
      if (activeRoute !== "verify") {
        const back = el("a", "inline-link header-back", "← Back to the editor");
        back.href = "#/verify";
        bar.append(back);
      }
      bar.append(el("span", "header-spacer"), displayToggles(appState, state, render));
      header.append(bar);
    } else {
      // The landing page's main heading is the site title; other pages have their own <h1>.
      const brand = el(["verify", "estimate"].includes(activeRoute) ? "h1" : "p", "header-brand");
      const title = el("a", "site-title", APP_NAME);
      title.href = "#/verify";
      const vehicle = el("a", "inline-link", "Vehicle");
      vehicle.href = "https://vehicle-lang.readthedocs.io/";
      const tagline = el("span", "site-tagline");
      tagline.append("A web frontend for ", vehicle, ", running in Docker");
      brand.append(title);
      bar.append(brand, tagline, el("span", "header-spacer"), displayToggles(appState, state, render));
      const inEstimate = activeRoute.startsWith("estimate");
      header.append(
        bar,
        renderTabs(
          [
            ["verify", "Get started"],
            ["verify-method", "Method"],
            ["estimate", "Estimate (deprecated)"],
          ],
          inEstimate ? "estimate" : activeRoute,
        ),
      );
      if (inEstimate) {
        header.append(
          renderTabs(
            [
              ["estimate", "Run"],
              ["estimate-method", "Method"],
              ["estimate-results", "Results"],
            ],
            activeRoute,
            { label: "Estimate", className: "subtabs-secondary" },
          ),
        );
      }
    }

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
