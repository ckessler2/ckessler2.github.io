export function createDefaultConfig() {
  return {
    model: {
      m_prime: 0.385945736987253,
      gamma: 0.25714001399622,
      // From the means of the paper's four diaspores (as in the archive's Alsomitra_nondim5.m):
      // m = 0.3175 g, ellipse a = 33.75 mm, span s = 174.5 mm; with l = 70 mm, b = 0.5 mm, ρf = 1.225 and the
      // paper code's formulas m′ = 4m/(πρf l² s), γ = ρf/(ρs − ρf) with ρs = m/(πab), I = m(a² + b²)/(ρf l⁴).
      // The archive's equations file uses m = 0.36 g ("Fixed 18/6/25"), but the coefficients below were
      // optimised with 0.3175 g: only that mass reproduces the paper's figure 8 trajectories and the
      // measured glide slopes (owner, 2026-12-11).
      inertia: 0.0122986755093541,
    },
    initialConditions: {
      v_xp0: 2.2,
      v_yp0: 0,
      omega0: 0,
      theta0: -0.2,
      x0: 0,
      y0: 0,
    },
    aero: {
      type: "li_et_al_coefficients",
      coefficients: [5.182184521,	0.807506507,	0.105977518,	4.936811621,	1.499580107,	0.238565281,	2.852890077,	0.368933365,	1.730018894],
      
      
      e_x: 0.1659, // the paper's fitted value for one diaspore (owner, 2026-12-11)
    },
    solver: {
      dt: 0.1,
      t_end: 50,
      method: "rk4",
      relTol: 1e-6,
      absTol: 1e-9,
      minStep: 1e-8,
      maxStep: 0.1,
      maxRuntimeMs: 1000,
      maxAbsState: 1000000,
    },
  };
}

// Field labels: `labelTex` is typeset with KaTeX, `label` is plain text.
// `range` adds a slider (the number box still takes any value).
export const modelFields = [
  { name: "m_prime", labelTex: "m'", range: [0.01, 2] },
  { name: "gamma", labelTex: "\\gamma", range: [0, 1] },
  { name: "inertia", labelTex: "I", range: [0.001, 0.1] },
  { name: "e_x", labelTex: "e_x", range: [0, 0.5], min: 0 },
];

export const aeroCoefficientFields = [
  { name: "c1", labelTex: "C_{\\mathrm{L}}^{1}" },
  { name: "c2", labelTex: "C_{\\mathrm{L}}^{2}" },
  { name: "c3", labelTex: "C_{\\mathrm{D}}^{0}" },
  { name: "c4", labelTex: "C_{\\mathrm{D}}^{1}" },
  { name: "c5", labelTex: "C_{\\mathrm{D}}^{\\pi/2}" },
  { name: "c6", labelTex: "C_{\\mathrm{CP}}^{0}" },
  { name: "c7", labelTex: "C_{\\mathrm{CP}}^{1}" },
  { name: "c8", labelTex: "C_{\\mathrm{CP}}^{2}" },
  { name: "c9", labelTex: "C_{\\mathrm{R}}" },
];

export const initialConditionFields = [
  { name: "v_xp0", labelTex: "v_{x'}(0)", range: [-5, 5] },
  { name: "v_yp0", labelTex: "v_{y'}(0)", range: [-5, 5] },
  { name: "omega0", labelTex: "\\omega(0)", range: [-5, 5] },
  { name: "theta0", labelTex: "\\theta(0)", range: [-3.1416, 3.1416] },
  { name: "x0", labelTex: "x(0)", range: [-10, 10] },
  { name: "y0", labelTex: "y(0)", range: [-10, 10] },
];

export const solverFields = [
  { name: "dt", labelTex: "\\Delta t" },
  { name: "t_end", labelTex: "t_{\\mathrm{end}}" },
];

// Only shown when the RK45 solver is selected.
export const adaptiveSolverFields = [
  { name: "relTol", label: "Rel. tolerance" },
  { name: "absTol", label: "Abs. tolerance" },
  { name: "maxStep", labelTex: "\\Delta t_{\\max}" },
];

export const solverOptions = [
  { value: "rk4", label: "RK4" }, // fixed step
  { value: "rk45", label: "RK45" }, // adaptive, like MATLAB's ode45
];

// Validation cases from Andersen, Pesavento & Wang (2005), "Unsteady aerodynamics of fluttering and
// tumbling plates", J. Fluid Mech. 541, 65–90: aluminium plates (ρs = 2.7 g/cm³) in water.
// No centre-of-mass offset, so e_x = 0 (and γ, which only multiplies e_x, has no effect).
// Scales: mass m22 = πρf l²/4 (the plate's added mass), length l, force (ρs − ρf) h l g, so
//   m' = m/m22 = 4ρsβ/(πρf),  I = I*/8 (I* from the paper's table 1, rectangular cross-section),
//   velocity U = √(4(ρs/ρf − 1)hg/π),  time l/U.
// Coefficients from the paper's table 4, put in Li et al.'s form:
//   lift C_T sin 2α:  C_L1 = 2 C_T (attached, small α), C_L2 = C_T;
//   drag C_D(0) cos²α + C_D(π/2) sin²α:  C_D0 = C_D(0), C_D1 = C_D(π/2) − C_D(0), C_Dπ/2 = C_D(π/2);
//   C_R as in the paper;
//   centre of pressure: least-squares fit of Li's form to the arm that gives the paper's
//   ideal-fluid torque (m11 − m22) v_x' v_y' with l_τ = 0 (the paper leaves l_τ open).
// Released from rest at 10° (the paper gives no release angle for this plate).
// The tumbling plate (β = 1/5, figure 2c) was tried the same way (m' = 0.6876, I = 0.0596,
// C_D(0) = 0.28, C_R = 1.4, released at 60°): it tumbles, but irregularly and with far less
// sideways drift than measured, so it is not offered as a validation case.
const ANDERSEN_CASES = {
  // h = 0.081 cm, β = 1/14, I* = 0.16, Re = 1147; figure 2(a). Measured: ⟨|v_x|⟩ = 19.8 cm/s
  // (1.51 here), ⟨v_y⟩ = −9.0 cm/s (−0.69), ⟨|ω|⟩ = 6.8 rad/s (0.59); period 0.64 s (7.4 here).
  flutter: {
    model: { m_prime: 0.245558, inertia: 0.0205733 },
    coefficients: [2, 1, 0.08, 1.92, 2, 0.97, 9.5, 1.09, 1.1],
    theta0: 0.174533,
  },
};

export function createAndersenConfig(kind) {
  const config = createDefaultConfig();
  const plate = ANDERSEN_CASES[kind];
  config.model = { ...config.model, ...plate.model };
  config.aero.coefficients = [...plate.coefficients];
  config.aero.e_x = 0;
  config.initialConditions = { v_xp0: 0, v_yp0: 0, omega0: 0, theta0: plate.theta0, x0: 0, y0: 0 };
  return config;
}
