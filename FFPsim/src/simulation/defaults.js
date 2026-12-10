export function createDefaultConfig() {
  return {
    model: {
      m_prime: 0.437607764772948,
      gamma: 0.220499600429808,
      inertia:0.013986294826135,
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
      
      
      e_x: 0.0,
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

// Field labels are short HTML (sub- and superscripts), so they need no maths library.
export const modelFields = [
  { name: "m_prime", label: "m′" },
  { name: "gamma", label: "γ" },
  { name: "inertia", label: "I" },
  { name: "e_x", label: "e<sub>x</sub>" },
];

export const aeroCoefficientFields = [
  { name: "c1", label: "C<sub>L</sub><sup>1</sup>" },
  { name: "c2", label: "C<sub>L</sub><sup>2</sup>" },
  { name: "c3", label: "C<sub>D</sub><sup>0</sup>" },
  { name: "c4", label: "C<sub>D</sub><sup>1</sup>" },
  { name: "c5", label: "C<sub>D</sub><sup>π/2</sup>" },
  { name: "c6", label: "C<sub>CP</sub><sup>0</sup>" },
  { name: "c7", label: "C<sub>CP</sub><sup>1</sup>" },
  { name: "c8", label: "C<sub>CP</sub><sup>2</sup>" },
  { name: "c9", label: "C<sub>R</sub>" },
];

export const initialConditionFields = [
  { name: "v_xp0", label: "v<sub>x′</sub>" },
  { name: "v_yp0", label: "v<sub>y′</sub>" },
  { name: "omega0", label: "ω" },
  { name: "theta0", label: "θ" },
  { name: "x0", label: "x" },
  { name: "y0", label: "y" },
];

export const solverFields = [
  { name: "dt", label: "Δt" },
  { name: "t_end", label: "t<sub>end</sub>" },
];

// Only shown when the RK45 solver is selected.
export const adaptiveSolverFields = [
  { name: "relTol", label: "Rel. tol." },
  { name: "absTol", label: "Abs. tol." },
  { name: "maxStep", label: "Δt<sub>max</sub>" },
];

export const solverOptions = [
  { value: "rk4", label: "RK4 (fixed step)" },
  { value: "rk45", label: "RK45 (adaptive, ode45-like)" },
];
