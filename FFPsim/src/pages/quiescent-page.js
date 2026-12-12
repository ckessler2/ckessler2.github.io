import { createField, fieldValue, setNumber } from "../components/field.js";
import { createMenu } from "../components/menu.js";
import { createPlotSection } from "../components/plot-section.js";
import { readConfigFromForm } from "../simulation/config.js";
import { exportQuiescentResultCsv } from "../export/export-quiescent-csv.js";
import { exportQuiescentTrajectorySvg } from "../export/export-xy-svg.js";
import { exportGraphs } from "../export/export-graphs.js";
import {
  adaptiveSolverFields,
  aeroCoefficientFields,
  createAndersenConfig,
  createDefaultConfig,
  initialConditionFields,
  modelFields,
  solverFields,
  solverOptions,
} from "../simulation/defaults.js";
import { runQuiescentSimulation } from "../simulation/run-quiescent.js";
import { renderTrajectoryPlot } from "../plots/trajectory-plot.js";
import { renderStatePlot } from "../plots/state-plot.js";
import { renderAeroPlot } from "../plots/aero-plot.js";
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

// The box last clicked or tabbed into is "active" (owner, 2026-12-12): only it shows its
// Reset view button, and on phones only the settings box, once active, shows its sliders.
// Clicking anywhere else makes it inactive again. One listener for the whole page.
let activeBoxWatched = false;
function watchActiveBox() {
  if (activeBoxWatched) return;
  activeBoxWatched = true;
  const activate = (event) => {
    const box = event.target instanceof Element ? event.target.closest(".quadrant") : null;
    const anchor = event.target instanceof Element ? event.target : null;
    const before = anchor?.getBoundingClientRect().top;
    let changed = false;
    for (const other of document.querySelectorAll(".quadrant.is-active")) {
      if (other !== box) {
        other.classList.remove("is-active");
        changed = true;
      }
    }
    if (box && !box.classList.contains("is-active")) {
      box.classList.add("is-active");
      changed = true;
    }
    // Showing or hiding the sliders moves things: keep what was tapped under the finger.
    if (changed && anchor?.isConnected && before != null) {
      const shift = anchor.getBoundingClientRect().top - before;
      if (shift) window.scrollBy(0, shift);
    }
  };
  document.addEventListener("pointerdown", activate, true);
  document.addEventListener("focusin", activate, true);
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
  // Solver, Δt and t_end share one row.
  const solverRow = solver.querySelector(".field-grid");
  solverRow.classList.add("solver-row");
  solverRow.prepend(solverMethod.wrapper);

  // ---------- Four quadrants, as in NASA's FoilSim ----------
  // Top: the 3D animation and the main settings. Bottom: more settings and the graphs.

  const trajectory = createPlotSection();
  const states = createPlotSection();
  const aero = createPlotSection();
  const animation = createPlateAnimation({
    onTime: (time) => [trajectory.plot, states.plot, aero.plot].forEach((plot) => plot._setTime?.(time)),
  });
  const seek = (time) => animation.seek(time);

  // Each panel's title floats over its top edge and shows only on hover (or keyboard focus).
  function quadrant(className, title, ...content) {
    const box = el("section", `quadrant ${className}`);
    box.setAttribute("aria-label", title);
    box.append(el("span", "quadrant-title", title), ...content);
    return box;
  }

  const solverGroup = el("div", "param-group");
  solverGroup.append(solver, adaptive);

  // Two columns of boxes, each box as tall as its content needs. The trajectory plot fills
  // what is left at the bottom right.
  states.panel.classList.add("anim-strip");

  watchActiveBox();

  // Drag across a plot to zoom in; "Reset view" (top right, on hover) draws it afresh.
  function withReset(box) {
    const reset = el("button", "plot-reset", "Reset view");
    reset.type = "button";
    reset.addEventListener("click", refreshPlots);
    box.append(reset);
    return box;
  }

  // Two per row on phones too (owner, 2026-12-12), to save height
  const coefficients = (group) => {
    group.classList.add("param-coefs");
    return group;
  };

  const sliders = (group) => {
    group.classList.add("param-sliders");
    return group;
  };

  const column = (...boxes) => {
    const node = el("div", "q-col");
    node.append(...boxes);
    return node;
  };
  const quadrants = el("div", "quadrants");
  // Left: the 3D view and the two plots linked to it. Right: every input, then the trajectory.
  quadrants.append(
    column(
      quadrant("q-animation", "3D animation", animation.panel),
      withReset(quadrant("q-timewise", "Timewise plot", states.panel)),
      quadrant("q-aero", "Lift, drag and centre of pressure against angle of attack", aero.panel),
    ),
    column(
      // All inputs in one box (owner, 2026-12-11): parameters and initial values with sliders,
      // then the aerodynamic coefficients and the solver.
      quadrant(
        "q-settings",
        "Parameters · Initial values · Aerodynamic coefficients · Solver",
        sliders(fieldGroup("", modelFields)),
        sliders(fieldGroup("", initialConditionFields)),
        coefficients(fieldGroup("", aeroCoefficientFields)),
        solverGroup,
      ),
      withReset(quadrant("q-graphs", "Trajectory plot", trajectory.panel)),
    ),
  );

  // Plots size themselves to their half of the panel, so they are drawn once the page is on
  // screen, and again when the panels change width.
  function refreshPlots() {
    const result = state.getState().quiescentResult;
    if (!result) return;
    if (!quadrants.isConnected) {
      window.requestAnimationFrame(refreshPlots);
      return;
    }
    renderTrajectoryPlot(trajectory.plot, result, { onSeek: seek });
    renderStatePlot(states.plot, result, { onSeek: seek, compact: true });
    renderAeroPlot(aero.plot, result, state.getState().config);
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

  // Every change re-runs the simulation, so there is no Run button (owner, 2026-12-10). A reset
  // button shows only after a run fails.
  const reset = el("button", "run-button", "Reset to default (Alsomitra)");
  reset.type = "button";
  reset.hidden = true;
  reset.addEventListener("click", resetToDefault);

  const loadCase = (config) => {
    applyValues(flattenConfig(config));
    execute();
  };
  const cases = createMenu("Validation cases ▾", [
    { text: "Alsomitra (default)", onClick: resetToDefault },
    {
      text: "Andersen et al. 2005: fluttering plate (β = 1/14)",
      onClick: () => loadCase(createAndersenConfig("flutter")),
    },
  ]);

  const graphPlots = () => ({
    timewise: states.plot._uplot,
    aero: aero.plot._uplot,
    trajectory: trajectory.plot._uplot,
  });
  const exportMenu = createMenu("Export result ▾", [
    {
      text: "Export .csv",
      onClick: () => exportQuiescentResultCsv(state.getState().quiescentResult, "ffpsim-results.csv"),
    },
    {
      text: "Export XY svg",
      onClick: () =>
        exportQuiescentTrajectorySvg(state.getState().quiescentResult, "ffpsim-trajectory.svg"),
    },
    // The three graphs as one picture, as they are shown (zoom included), without the time markers.
    { text: "Export graphs .svg", onClick: () => exportGraphs(graphPlots(), "svg") },
    { text: "Export graphs .png", onClick: () => exportGraphs(graphPlots(), "png") },
  ]);

  const status = el("span", "status", "No run yet.");
  const finalState = el("pre", "mono final-state");
  const details = createMenu("Debugging ▾", finalState, { align: "right" });
  finalState.textContent = "Run the simulation to see its final state.";

  const toolbar = el("div", "toolbar ffp-toolbar");
  // Two groups, so on phones Export and Debugging can move below everything (owner, 2026-12-11).
  const toolbarStart = el("div", "toolbar-start");
  toolbarStart.append(cases, reset, status); // the status stays by Reset, for a failed run's message
  const toolbarEnd = el("div", "toolbar-end");
  toolbarEnd.append(exportMenu, details);
  toolbar.append(toolbarStart, toolbarEnd);

  // ---------- Running ----------

  function applyValues(next) {
    for (const [name, input] of Object.entries(inputMap)) {
      if (name in next) {
        if (input.type === "number") setNumber(input, next[name]);
        else input.value = String(next[name]);
        input.dispatchEvent(new Event("input")); // moves its slider
      }
    }
    syncAdaptive();
  }

  function resetToDefault() {
    applyValues(flattenConfig(createDefaultConfig()));
    execute();
  }

  // Runs at most every 80 ms, so dragging a slider updates the results as it moves. After a slow
  // failure (diverged or over the time limit) it waits until typing stops, so each keystroke
  // doesn't repeat the slow run.
  let lastRun = 0;
  let slowFailure = false;
  function scheduleAutoRun() {
    window.clearTimeout(autoRunTimer);
    const delay = slowFailure ? 600 : Math.max(0, 80 - (performance.now() - lastRun));
    autoRunTimer = window.setTimeout(execute, delay);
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
        Object.entries(inputMap).map(([name, input]) => [name, fieldValue(input)]),
      );
      const nextConfig = readConfigFromForm(formValues);
      const result = runQuiescentSimulation(nextConfig);
      state.setConfig(nextConfig);
      state.setQuiescentResult(result);
      showResult(result);
      slowFailure = false;
      reset.hidden = true;
      status.classList.remove("is-error");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown simulation error.";
      slowFailure = message.includes("runtime limit") || message.includes("diverged");
      reset.hidden = false;
      status.textContent = message;
      status.classList.add("is-error");
    }
  }

  const page = el("section", "page-flow simulator");
  // The toolbar is the frame's top row, above both columns.
  quadrants.prepend(toolbar);
  page.append(quadrants);

  animation.setOpen(true);
  const existing = state.getState().quiescentResult;
  if (existing) {
    showResult(existing);
  } else {
    execute();
  }
  return page;
}
