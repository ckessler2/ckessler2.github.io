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
        "A thin plate of chord $\\ell$ and span $s$ falls through still fluid in the vertical plane. Its centre of mass (CoM) sits $\\ell_{CM} = e_x \\ell$ ahead of the chord's midpoint, towards the leading edge. The lab frame $(x, y)$ is fixed, with $y$ up, and $(x, y)$ is the CoM's position; the body frame $(x', y')$ turns with the plate, $x'$ pointing from the midpoint to the CoM. The pitch angle $\\theta$ is anticlockwise from $x$ to $x'$, and $\\omega = \\dot\\theta$.",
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
        "With fluid density $\\rho_f$, gravity $g$, plate mass $m$, added mass $m_{22} = \\pi\\rho_f \\ell^2 s/4$ (none along the chord), plate volume $V$, moment of inertia $\\hat I$ about the CoM, and $\\tilde m g = (m - \\rho_f V)g$ the weight net of buoyancy:",
      ),
      eq("m\\,\\dot v_{x'} = (m + m_{22})\\,\\omega v_{y'} - m_{22}\\ell_{CM}\\,\\omega^2 + F_{x'} - \\tilde m g \\sin\\theta"),
      eq("(m + m_{22})\\,\\dot v_{y'} = -m\\,\\omega v_{x'} + m_{22}\\ell_{CM}\\,\\dot\\omega + F_{y'} - \\tilde m g \\cos\\theta"),
      eq("\\begin{aligned}\\left(\\hat I + \\tfrac{1}{32} m_{22}\\ell^2 + m_{22}\\ell_{CM}^2\\right)\\dot\\omega = {}& \\tau_R + (\\ell_{CP} - \\ell_{CM})\\left(L_{T,y'} + D_{y'}\\right) \\\\ & - \\rho_f V g\\,\\ell_{CM}\\cos\\theta\\end{aligned}"),
      eq("\\dot x = v_{x'}\\cos\\theta - v_{y'}\\sin\\theta, \\qquad \\dot y = v_{x'}\\sin\\theta + v_{y'}\\cos\\theta"),
      para(
        "The fluid force $\\boldsymbol F = \\boldsymbol L_T + \\boldsymbol L_R + \\boldsymbol D$ is translational lift, rotational lift and drag, each quasi-steady, with lift and drag acting at the centre of pressure, $\\ell_{CP}$ ahead of the midpoint; $C_R$ is the rotational lift coefficient:",
      ),
      eq("\\boldsymbol L_T = \\tfrac12\\rho_f s \\ell\\, C_L(\\alpha)\\,|\\boldsymbol v^{CV}|\\,\\big(v^{CV}_{y'},\\, -v_{x'}\\big)"),
      eq("\\boldsymbol L_R = -\\tfrac12\\rho_f s \\ell^2\\, C_R\\, \\omega\\,\\big(v^{CV}_{y'},\\, -v_{x'}\\big)"),
      eq("\\boldsymbol D = -\\tfrac12\\rho_f s \\ell\\, C_D(\\alpha)\\,|\\boldsymbol v^{CV}|\\,\\big(v_{x'},\\, v^{CV}_{y'}\\big)"),
      para(
        "Rotation is damped by the drag on each part of the chord as it turns about the CoM:",
      ),
      eq("\\tau_R = -\\tfrac{1}{128}\\rho_f s \\ell^4 C_D^{\\pi/2}\\, \\omega|\\omega|\\, P(e_x)"),
      eq("P(e_x) = \\big[(1+2e_x)^4 + (1-2e_x)^4\\big] \\pm \\big[(1+2e_x)^4 - (1-2e_x)^4\\big]"),
      para(
        "taking + when $2e_x \\le 1$ and − otherwise. $C_L$, $C_D$ and $\\ell_{CP}$ come from Li et al.'s fit, blending attached flow at small $|\\alpha|$ into separated flow, with $\\alpha_0 = 14^\\circ$ and $\\delta = 6^\\circ$; the constants $C_L^1, \\ldots, C_{CP}^2$ are the aerodynamic coefficients on the Simulator tab. For $|\\alpha| \\le \\pi/2$:",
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
      para("To be added once the paper it comes from is published."),
    ),
  );
  return page;
}
