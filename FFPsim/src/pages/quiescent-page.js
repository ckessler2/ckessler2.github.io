import { createField } from "../components/field.js";
import { createMenu } from "../components/menu.js";
import { createPlotSection } from "../components/plot-section.js";
import { readConfigFromForm } from "../simulation/config.js";
import { exportQuiescentResultCsv } from "../export/export-quiescent-csv.js";
import { exportQuiescentTrajectorySvg } from "../export/export-xy-svg.js";
import {
  adaptiveSolverFields,
  aeroCoefficientFields,
  createDefaultConfig,
  initialConditionFields,
  modelFields,
  solverFields,
  solverOptions,
} from "../simulation/defaults.js";
import { runQuiescentSimulation } from "../simulation/run-quiescent.js";
import { renderTrajectoryPlot } from "../plots/trajectory-plot.js";
import { renderStatePlot } from "../plots/state-plot.js";
import { createPlateAnimation } from "../plots/plate-animation.js";

// The simulator: a toolbar over four quadrants (3D animation, settings, more settings,
// graphs). The graphs and the animation are linked by time.

function flattenConfig(config) {
  const coeffs = Object.fromEntries(
    config.aero.coefficients.map((value, index) => [`c${index + 1}`, value]),
  );
  return {
    ...config.model,
    ...config.initialConditions,
    ...coeffs,
    e_x: config.aero.e_x,
    dt: config.solver.dt,
    t_end: config.solver.t_end,
    solverMethod: config.solver.method,
    relTol: config.solver.relTol,
    absTol: config.solver.absTol,
    maxStep: config.solver.maxStep,
  };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatRuntimeMs(runtimeMs) {
  return Number.isFinite(runtimeMs) && runtimeMs > 0 ? Number(runtimeMs).toPrecision(3) : "0";
}

export function renderQuiescentPage({ state }) {
  const config = state.getState().config ?? createDefaultConfig();
  const values = flattenConfig(config);
  const inputMap = {};
  let autoRunTimer = null;

  // ---------- Parameters ----------

  function fieldGroup(title, fields) {
    const group = el("div", "param-group");
    const grid = el("div", "field-grid");
    for (const field of fields) {
      const { wrapper, input } = createField({ ...field, value: values[field.name] });
      inputMap[field.name] = input;
      input.addEventListener("input", scheduleAutoRun);
      input.addEventListener("change", scheduleAutoRun);
      grid.append(wrapper);
    }
    if (title) group.append(el("h3", "param-heading", title));
    group.append(grid);
    return group;
  }

  const solverMethod = createField({
    name: "solverMethod",
    label: "Solver",
    value: values.solverMethod,
    type: "select",
    wide: true,
    options: solverOptions,
  });
  inputMap.solverMethod = solverMethod.input;
  // Tolerances only apply to the adaptive solver, so they are hidden for fixed-step RK4.
  const adaptive = fieldGroup("", adaptiveSolverFields);
  const syncAdaptive = () => {
    adaptive.hidden = solverMethod.input.value !== "rk45";
  };
  solverMethod.input.addEventListener("change", () => {
    syncAdaptive();
    scheduleAutoRun();
  });
  syncAdaptive();

  const solver = fieldGroup("", solverFields);
  solver.querySelector(".field-grid").prepend(solverMethod.wrapper);

  // ---------- Four quadrants, as in NASA's FoilSim ----------
  // Top: the 3D animation and the main settings. Bottom: more settings and the graphs.

  const trajectory = createPlotSection();
  const states = createPlotSection();
  const plots = { trajectory, states };
  const animation = createPlateAnimation({
    onTime: (time) => Object.values(plots).forEach(({ plot }) => plot._setTime?.(time)),
  });
  const seek = (time) => animation.seek(time);

  function quadrant(className, ...content) {
    const box = el("section", `quadrant ${className}`);
    box.append(...content);
    return box;
  }

  // The graphs quadrant shows one graph at a time, chosen by the buttons above it.
  let graph = "trajectory";
  const graphButtons = el("div", "graph-switch");
  graphButtons.setAttribute("role", "tablist");
  for (const [key, label] of [["trajectory", "Trajectory plot"], ["states", "Timewise plot"]]) {
    const button = el("button", "", label);
    button.type = "button";
    button.setAttribute("role", "tab");
    button.dataset.graph = key;
    button.addEventListener("click", () => showGraph(key));
    graphButtons.append(button);
  }

  const quadrants = el("div", "quadrants");
  quadrants.append(
    quadrant("q-animation", el("h3", "param-heading", "3D animation"), animation.panel),
    quadrant(
      "q-settings",
      fieldGroup("Nondimensional parameters", modelFields),
      fieldGroup("Initial values", initialConditionFields),
    ),
    quadrant(
      "q-more",
      fieldGroup("Aerodynamic coefficients", aeroCoefficientFields),
      (() => {
        const group = el("div", "param-group");
        group.append(el("h3", "param-heading", "Solver settings"), solver, adaptive);
        return group;
      })(),
    ),
    quadrant("q-graphs", graphButtons, trajectory.panel, states.panel),
  );

  // Plots size themselves to their quadrant, so only the shown one is drawn, once the page
  // is on screen, and again when the quadrant changes width.
  function refreshPlots() {
    const result = state.getState().quiescentResult;
    if (!result) return;
    if (!quadrants.isConnected) {
      window.requestAnimationFrame(refreshPlots);
      return;
    }
    const render = graph === "trajectory" ? renderTrajectoryPlot : renderStatePlot;
    render(plots[graph].plot, result, { onSeek: seek });
  }

  function showGraph(key) {
    graph = key;
    for (const [name, { panel }] of Object.entries(plots)) panel.hidden = name !== key;
    for (const button of graphButtons.children) {
      const active = button.dataset.graph === key;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    }
    refreshPlots();
  }

  let lastWidth = 0;
  new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    if (width !== lastWidth) {
      lastWidth = width;
      refreshPlots();
    }
  }).observe(quadrants);

  // ---------- Toolbar ----------

  const run = el("button", "run-button", "Run simulation");
  run.type = "button";
  run.addEventListener("click", execute);

  const autoRun = el("label", "checkbox");
  const autoRunToggle = document.createElement("input");
  autoRunToggle.type = "checkbox";
  autoRunToggle.checked = true;
  autoRun.append(autoRunToggle, "Auto-run");

  const cases = createMenu("Validation cases ▾", [
    {
      text: "Alsomitra (default)",
      onClick: () => {
        applyValues(flattenConfig(createDefaultConfig()));
        execute();
      },
    },
  ]);

  const exportMenu = createMenu("Export results ▾", [
    {
      text: "Export .csv",
      onClick: () => exportQuiescentResultCsv(state.getState().quiescentResult, "ffpsim-results.csv"),
    },
    {
      text: "Export XY svg",
      onClick: () =>
        exportQuiescentTrajectorySvg(state.getState().quiescentResult, "ffpsim-trajectory.svg"),
    },
  ]);

  const status = el("span", "status", "No run yet.");
  const finalState = el("pre", "mono final-state");
  const details = createMenu("Debugging ▾", finalState, { align: "right" });
  finalState.textContent = "Run the simulation to see its final state.";

  const toolbar = el("div", "toolbar ffp-toolbar");
  const statusGroup = el("span", "status-group");
  statusGroup.append(status, details);
  toolbar.append(run, autoRun, cases, exportMenu, statusGroup);

  // ---------- Running ----------

  function applyValues(next) {
    for (const [name, input] of Object.entries(inputMap)) {
      if (name in next) {
        input.value = String(next[name]);
        input.dispatchEvent(new Event("input")); // moves its slider
      }
    }
    syncAdaptive();
  }

  // Runs at most every 80 ms, so dragging a slider updates the results as it moves.
  let lastRun = 0;
  function scheduleAutoRun() {
    if (!autoRunToggle.checked) return;
    window.clearTimeout(autoRunTimer);
    autoRunTimer = window.setTimeout(execute, Math.max(0, 80 - (performance.now() - lastRun)));
  }

  function showResult(result) {
    status.textContent = `${result.metadata.stepCount.toLocaleString()} steps in ${formatRuntimeMs(result.metadata.runtimeMs)} ms`;
    finalState.textContent = `Final state\n${JSON.stringify(result.finalState, null, 2)}`;
    const latestConfig = state.getState().config;
    animation.setResult(result, { e_x: latestConfig.aero.e_x, config: latestConfig });
    refreshPlots();
  }

  function execute() {
    lastRun = performance.now();
    try {
      const formValues = Object.fromEntries(
        Object.entries(inputMap).map(([name, input]) => [name, input.value]),
      );
      const nextConfig = readConfigFromForm(formValues);
      const result = runQuiescentSimulation(nextConfig);
      state.setConfig(nextConfig);
      state.setQuiescentResult(result);
      showResult(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown simulation error.";
      // A run that diverges or takes too long would repeat on every keystroke.
      if (message.includes("runtime limit") || message.includes("diverged")) {
        autoRunToggle.checked = false;
      }
      status.textContent = message;
    }
  }

  const page = el("section", "page-flow simulator");
  page.append(toolbar, quadrants);

  animation.setOpen(true);
  showGraph(graph);
  const existing = state.getState().quiescentResult;
  if (existing) {
    showResult(existing);
  } else {
    execute();
  }
  return page;
}
