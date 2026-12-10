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

// The simulator: a toolbar, the parameters on the left, one result view on the right.

const VIEWS = [
  ["trajectory", "Trajectory"],
  ["states", "Over time"],
  ["animation", "3D"],
];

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

  const solver = fieldGroup("Solver", solverFields);
  solver.querySelector(".field-grid").prepend(solverMethod.wrapper);

  const more = el("details", "more-settings");
  more.append(
    el("summary", "", "More settings"),
    fieldGroup("Aerodynamic coefficients", aeroCoefficientFields),
    solver,
    adaptive,
  );

  const params = el("div", "params");
  params.append(
    fieldGroup("Plate", modelFields),
    fieldGroup("Starting state", initialConditionFields),
    more,
  );

  // ---------- Results: one view at a time ----------

  const trajectory = createPlotSection();
  const states = createPlotSection();
  const animation = createPlateAnimation();
  const panels = { trajectory: trajectory.panel, states: states.panel, animation: animation.panel };

  const switcher = el("div", "segmented");
  switcher.setAttribute("role", "tablist");
  const viewButtons = {};
  for (const [key, label] of VIEWS) {
    const button = el("button", "", label);
    button.type = "button";
    button.setAttribute("role", "tab");
    button.addEventListener("click", () => showView(key));
    viewButtons[key] = button;
    switcher.append(button);
  }

  const view = el("div", "result-view");
  view.append(...Object.values(panels));

  // Draws the visible plot only; uPlot sizes itself to its container, so hidden plots wait.
  function refreshPlots() {
    const result = state.getState().quiescentResult;
    if (!result) return;
    if (!trajectory.panel.hidden) renderTrajectoryPlot(trajectory.plot, result);
    if (!states.panel.hidden) renderStatePlot(states.plot, result);
  }

  function showView(key) {
    state.setView(key);
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== key;
      viewButtons[name].setAttribute("aria-selected", String(name === key));
      viewButtons[name].classList.toggle("is-active", name === key);
    }
    animation.setOpen(key === "animation");
    if (key !== "animation") window.requestAnimationFrame(refreshPlots);
  }

  const results = el("div", "results");
  results.append(switcher, view);

  // ---------- Toolbar ----------

  const run = el("button", "run-button", "Run simulation");
  run.type = "button";
  run.addEventListener("click", execute);

  const autoRun = el("label", "checkbox");
  const autoRunToggle = document.createElement("input");
  autoRunToggle.type = "checkbox";
  autoRunToggle.checked = true;
  autoRun.append(autoRunToggle, "Auto-run");

  const cases = createMenu("Cases ▾", [
    {
      text: "Alsomitra (default)",
      onClick: () => {
        applyValues(flattenConfig(createDefaultConfig()));
        execute();
      },
    },
  ]);

  const exportMenu = createMenu("Export ▾", [
    {
      text: "Results (.csv)",
      onClick: () => exportQuiescentResultCsv(state.getState().quiescentResult, "ffpsim-results.csv"),
    },
    {
      text: "Trajectory (.svg)",
      onClick: () =>
        exportQuiescentTrajectorySvg(state.getState().quiescentResult, "ffpsim-trajectory.svg"),
    },
  ]);

  const status = el("span", "status", "No run yet.");
  const finalState = el("pre", "mono final-state");
  const details = createMenu("ⓘ", finalState, { align: "right" });
  details.classList.add("info-menu");
  details.querySelector("summary").setAttribute("aria-label", "Final state");
  finalState.textContent = "Run the simulation to see its final state.";

  const toolbar = el("div", "toolbar ffp-toolbar");
  const statusGroup = el("span", "status-group");
  statusGroup.append(status, details);
  toolbar.append(run, autoRun, cases, exportMenu, statusGroup);

  // ---------- Running ----------

  function applyValues(next) {
    for (const [name, input] of Object.entries(inputMap)) {
      if (name in next) input.value = String(next[name]);
    }
    syncAdaptive();
  }

  function scheduleAutoRun() {
    if (!autoRunToggle.checked) return;
    window.clearTimeout(autoRunTimer);
    autoRunTimer = window.setTimeout(execute, 120);
  }

  function showResult(result) {
    status.textContent = `${result.metadata.stepCount.toLocaleString()} steps in ${formatRuntimeMs(result.metadata.runtimeMs)} ms`;
    finalState.textContent = `Final state\n${JSON.stringify(result.finalState, null, 2)}`;
    const latestConfig = state.getState().config;
    animation.setResult(result, { e_x: latestConfig.aero.e_x, config: latestConfig });
    refreshPlots();
  }

  function execute() {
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

  const layout = el("div", "sim-layout");
  layout.append(params, results);
  const page = el("section", "page-flow simulator");
  page.append(toolbar, layout);

  showView(state.getState().view ?? "trajectory");
  const existing = state.getState().quiescentResult;
  if (existing) {
    showResult(existing);
  } else {
    execute();
  }
  return page;
}
