import { renderMath } from "../app/math.js";

// The model's equations, written from the code the simulator runs (the paper's code,
// nondimfreelyfallingplate2.m). Text between $…$ is typeset inline; eq() is a display line.

function para(text) {
  const p = document.createElement("p");
  text.split(/(\$[^$]+\$)/).forEach((part) => {
    if (part.startsWith("$") && part.endsWith("$") && part.length > 1) {
      const span = document.createElement("span");
      renderMath(part.slice(1, -1), span);
      p.append(span);
    } else if (part) {
      p.append(part);
    }
  });
  return p;
}

function eq(tex) {
  const div = document.createElement("div");
  div.className = "equation";
  renderMath(tex, div, { inline: false });
  return div;
}

function section(title, ...children) {
  const node = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title;
  node.append(heading, ...children);
  return node;
}

export function renderEquationsPage() {
  const page = document.createElement("section");
  page.className = "page-flow about equations";
  page.append(
    section(
      "The model",
      para(
        "A thin plate of chord $\\ell$ and span $s$ falls through still fluid in the vertical plane. Its centre of mass (CoM) sits $\\ell_{CM}$ ahead of the chord's midpoint, towards the leading edge. The lab frame $(x, y)$ is fixed, with $y$ up; the body frame $(x', y')$ turns with the plate, $x'$ pointing from the midpoint to the CoM. The pitch angle $\\theta$ is anticlockwise from $x$ to $x'$, and $\\omega = \\dot\\theta$.",
      ),
      para(
        "The equations follow the CoM, whose velocity in the body frame is $(v_{x'}, v_{y'})$. The forces depend on the velocity of the midpoint, $\\boldsymbol{v}^{CV} = (v_{x'},\\, v_{y'} - \\omega \\ell_{CM})$, and the angle of attack is measured from $x'$ to it:",
      ),
      eq("\\alpha = \\operatorname{atan2}\\!\\left(v_{y'} - \\omega \\ell_{CM},\\; v_{x'}\\right)"),
      para(
        "So $\\alpha < 0$ when the plate flies nose-up relative to its path (Li et al.'s convention; the usual aerofoil angle of attack is $-\\alpha$).",
      ),
    ),
    section(
      "Dimensional equations (Li et al., 2022)",
      para(
        "With plate mass $m$, added mass $m_{22} = \\pi\\rho_f \\ell^2 s/4$ (none along the chord), plate volume $V$, moment of inertia $\\hat I$ about the CoM, and $\\tilde m g = (m - \\rho_f V)g$ the weight net of buoyancy:",
      ),
      eq("m\\,\\dot v_{x'} = (m + m_{22})\\,\\omega v_{y'} - m_{22}\\ell_{CM}\\,\\omega^2 + F_{x'} - \\tilde m g \\sin\\theta"),
      eq("(m + m_{22})\\,\\dot v_{y'} = -m\\,\\omega v_{x'} + m_{22}\\ell_{CM}\\,\\dot\\omega + F_{y'} - \\tilde m g \\cos\\theta"),
      eq("\\begin{aligned}\\left(\\hat I + \\tfrac{1}{32} m_{22}\\ell^2 + m_{22}\\ell_{CM}^2\\right)\\dot\\omega = {}& \\tau_R + (\\ell_{CP} - \\ell_{CM})\\left(L_{T,y'} + D_{y'}\\right) \\\\ & - \\rho_f V g\\,\\ell_{CM}\\cos\\theta\\end{aligned}"),
      eq("\\dot x = v_{x'}\\cos\\theta - v_{y'}\\sin\\theta, \\qquad \\dot y = v_{x'}\\sin\\theta + v_{y'}\\cos\\theta"),
      para(
        "The fluid force $\\boldsymbol F = \\boldsymbol L_T + \\boldsymbol L_R + \\boldsymbol D$ is translational lift, rotational lift and drag, each quasi-steady and acting at the centre of pressure, $\\ell_{CP}$ ahead of the midpoint:",
      ),
      eq("\\boldsymbol L_T = \\tfrac12\\rho_f s \\ell\\, C_L(\\alpha)\\,|\\boldsymbol v^{CV}|\\,\\big(v^{CV}_{y'},\\, -v_{x'}\\big)"),
      eq("\\boldsymbol L_R = -\\tfrac12\\rho_f s \\ell^2\\, C_R\\, \\omega\\,\\big(v^{CV}_{y'},\\, -v_{x'}\\big)"),
      eq("\\boldsymbol D = -\\tfrac12\\rho_f s \\ell\\, C_D(\\alpha)\\,|\\boldsymbol v^{CV}|\\,\\big(v_{x'},\\, v^{CV}_{y'}\\big)"),
      para(
        "The plate spinning in the fluid is damped by broadside drag along the chord, which turns about the CoM:",
      ),
      eq("\\tau_R = -\\tfrac{1}{128}\\rho_f s \\ell^4 C_D^{\\pi/2}\\, \\omega|\\omega|\\, P(e_x)"),
      eq("P(e_x) = \\big[(1+2e_x)^4 + (1-2e_x)^4\\big] \\pm \\big[(1+2e_x)^4 - (1-2e_x)^4\\big]"),
      para(
        "with + when $2e_x \\le 1$. The coefficients come from Li et al.'s fit, blending attached flow at small $|\\alpha|$ into separated flow, with $\\alpha_0 = 14^\\circ$ and $\\delta = 6^\\circ$. For $|\\alpha| \\le \\pi/2$:",
      ),
      eq("F(\\alpha) = \\tfrac12\\left[1 - \\tanh\\!\\left(\\frac{|\\alpha| - \\alpha_0}{\\delta}\\right)\\right]"),
      eq("C_L = F\\,C_L^1 \\sin\\alpha + (1 - F)\\,C_L^2 \\sin 2\\alpha"),
      eq("C_D = F\\left(C_D^0 + C_D^1 \\sin(\\alpha^2)\\right) + (1 - F)\\,C_D^{\\pi/2}\\sin^2\\alpha"),
      eq("\\frac{\\ell_{CP}}{\\ell} = F\\left(C_{CP}^0 - C_{CP}^1\\alpha^2\\right) + (1 - F)\\,C_{CP}^2\\left(1 - \\frac{|\\alpha|}{\\pi/2}\\right)"),
      para(
        "For $|\\alpha| > \\pi/2$ the flow comes from the trailing edge: the same forms are used with $\\pi - |\\alpha|$ in place of $|\\alpha|$, and the signs of $C_L$ and $\\ell_{CP}$ flip. The α plot on the Simulator tab draws all three.",
      ),
    ),
    section(
      "Nondimensionalisation",
      para(
        "Lengths are scaled by $\\ell$, masses by $m_{22}$ and forces by $\\tilde m g$, so time is scaled by $T = \\sqrt{m_{22}\\ell/(\\tilde m g)}$ and velocity by $U = \\ell/T$. The forces above then carry a factor $2/\\pi$. Four parameters remain:",
      ),
      eq("m' = \\frac{m}{m_{22}}, \\qquad I = \\frac{\\hat I}{m_{22}\\ell^2}, \\qquad \\gamma = \\frac{\\rho_f}{\\rho_s - \\rho_f}, \\qquad e_x = \\frac{\\ell_{CM}}{\\ell}"),
      para("and the equations the simulator solves are"),
      eq("m'\\,\\dot v_{x'} = (m' + 1)\\,\\omega v_{y'} - e_x\\omega^2 + L_{T,x'} + L_{R,x'} + D_{x'} - \\sin\\theta"),
      eq("(m' + 1)\\,\\dot v_{y'} = -m'\\omega v_{x'} + e_x\\dot\\omega + L_{T,y'} + L_{R,y'} + D_{y'} - \\cos\\theta"),
      eq("\\begin{aligned}\\left(I + \\tfrac{1}{32} + e_x^2\\right)\\dot\\omega = {}& -\\frac{C_D^{\\pi/2}}{32\\pi}\\,\\omega|\\omega|\\,P(e_x) \\\\ & + (\\epsilon - e_x)\\left(L_{T,y'} + D_{y'}\\right) - \\gamma e_x\\cos\\theta\\end{aligned}"),
      eq("\\boldsymbol L_T = \\tfrac{2}{\\pi} C_L |\\boldsymbol v^{CV}| \\big(v^{CV}_{y'}, -v_{x'}\\big), \\quad \\boldsymbol L_R = -\\tfrac{2}{\\pi} C_R\\,\\omega \\big(v^{CV}_{y'}, -v_{x'}\\big)"),
      eq("\\boldsymbol D = -\\tfrac{2}{\\pi} C_D |\\boldsymbol v^{CV}| \\big(v_{x'}, v^{CV}_{y'}\\big)"),
      para(
        "with $\\boldsymbol v^{CV} = (v_{x'}, v_{y'} - \\omega e_x)$ and $\\epsilon = \\ell_{CP}/\\ell$. $m'$ is the plate's mass against the fluid it carries along; $I$ its own rotational inertia; $\\gamma$ sets the torque from buoyancy acting at the midpoint while the weight acts at the CoM; $e_x$, the CoM offset, decides the flight mode (fluttering, bounding, gliding or diving).",
      ),
    ),
    section(
      "Values for Alsomitra",
      para(
        "As in the paper's code, from the means of its four seeds: $m = 0.3175$ g, $s = 174.5$ mm, an elliptical cross-section with semi-axes $a = 33.75$ mm and $b = 0.5$ mm, $\\ell = 70$ mm and $\\rho_f = 1.225$ kg/m³, with $\\rho_s = m/(\\pi a b)$ and $\\hat I = m(a^2 + b^2)/4$:",
      ),
      eq("m' = \\frac{4m}{\\pi\\rho_f\\ell^2 s} = 0.3859, \\qquad \\gamma = \\frac{\\rho_f}{\\rho_s - \\rho_f} = 0.2571"),
      eq("I = \\frac{m(a^2 + b^2)}{\\rho_f \\ell^4} = 0.01230"),
      para(
        "The aerodynamic coefficients were fitted by the paper to flight experiments, and $e_x$ for each seed. Two details of the paper's code are kept so its results are reproduced: the angle of attack uses $\\omega e_x \\cdot 0.07$ (the chord in metres) in place of $\\omega e_x$, and the drag uses $\\sin(\\alpha^2)$ rather than $\\sin^2\\alpha$. Its $\\rho_s$ and $I$ also leave out the span (and $I$ a factor $\\pi$), so they differ from the definitions above.",
      ),
    ),
  );
  return page;
}
