function out = ffpsim_2d(varargin)
%FFPSIM_2D  2D quasi-steady model of a freely falling thin plate (glider seed).
%
% Same equations and defaults as FFPsim (https://ckessler2.github.io/FFPsim/)
% and as the code of the Alsomitra paper by Certini et al. (data and code:
% Edinburgh DataShare, doi:10.7488/ds/8109, file Data/nondimfreelyfallingplate2.m).
% The aerodynamic model is from Li et al. 2022, J. Fluid Mech. 937, A6
% (doi:10.1017/jfm.2022.89). Runs in MATLAB and in GNU Octave; no toolboxes.
%
% USAGE
%   ffpsim_2d                    default case (Alsomitra, e_x = 0.1659): solve and plot
%   out = ffpsim_2d(p)           solve with parameter struct p (see 'params')
%   p   = ffpsim_2d('params')    default parameter struct, to edit
%   p   = ffpsim_2d('geometry', g)  nondimensional parameters from a dimensional
%                                geometry g (fields below), on top of the defaults
%   ffpsim_2d('check')           check against the paper's results; prints PASS/FAIL
%
% MODEL (as FFPsim's Equations tab)
% A thin plate of chord l and span s falls through still fluid in the vertical
% plane. Its centre of mass (CoM) sits l_CM = e_x*l ahead of the chord's
% midpoint, towards the leading edge. The lab frame (x, y) is fixed, with y up,
% and (x, y) is the CoM's position; the body frame (x', y') turns with the
% plate, x' pointing from the midpoint to the CoM. The pitch angle theta is
% anticlockwise from x to x', and omega = dtheta/dt. (Li et al.'s figure 7.)
% The state is [v_x', v_y', omega, theta, x, y], with (v_x', v_y') the CoM's
% velocity in the body frame.
% The forces depend on the velocity of the midpoint,
%   v^CV = (v_x', v_y' - omega*l_CM),
% and the angle of attack is measured from x' to it:
%   alpha = atan2(v_y' - omega*l_CM, v_x')        (but see quirk a)
% So alpha < 0 when the plate flies nose-up relative to its path (Li et al.'s
% convention; the usual aerofoil angle of attack is -alpha).
%
% Dimensional equations (Li et al. 2022). Fluid density rho_f, gravity g,
% plate mass m, added mass m22 = pi*rho_f*l^2*s/4 (none along the chord),
% plate volume V, moment of inertia Ih about the CoM, and
% mt*g = (m - rho_f*V)*g the weight net of buoyancy:
%   m dv_x'/dt        = (m + m22) omega v_y' - m22 l_CM omega^2 + F_x' - mt g sin(theta)
%   (m + m22) dv_y'/dt = -m omega v_x' + m22 l_CM domega/dt + F_y' - mt g cos(theta)
%   (Ih + m22 l^2/32 + m22 l_CM^2) domega/dt = tau_R + (l_CP - l_CM)(L_T,y' + D_y')
%                                            - rho_f V g l_CM cos(theta)
%   dx/dt = v_x' cos(theta) - v_y' sin(theta),  dy/dt = v_x' sin(theta) + v_y' cos(theta)
% The fluid force F = L_T + L_R + D is translational lift, rotational lift and
% drag, each quasi-steady, with lift and drag acting at the centre of pressure,
% l_CP ahead of the midpoint; C_R is the rotational lift coefficient:
%   L_T =  1/2 rho_f s l   C_L(alpha) |v^CV| (v^CV_y', -v_x')
%   L_R = -1/2 rho_f s l^2 C_R omega       (v^CV_y', -v_x')
%   D   = -1/2 rho_f s l   C_D(alpha) |v^CV| (v_x', v^CV_y')
% Rotation is damped by the drag on each part of the chord as it turns about
% the CoM:
%   tau_R = -1/128 rho_f s l^4 C_Dpi2 omega|omega| P(e_x)
%   P(e_x) = [(1+2e_x)^4 + (1-2e_x)^4] +/- [(1+2e_x)^4 - (1-2e_x)^4]
% taking + when 2e_x <= 1 and - otherwise (see quirk e). C_L, C_D and l_CP
% come from Li et al.'s fit, blending attached flow at small |alpha| into
% separated flow, with alpha0 = 14 deg and delta = 6 deg; the constants
% C_L1 ... C_CP2 are p.coeffs. For |alpha| <= pi/2:
%   F(alpha) = 1/2 [1 - tanh((|alpha| - alpha0)/delta)]
%   C_L      = F C_L1 sin(alpha) + (1 - F) C_L2 sin(2 alpha)
%   C_D      = F (C_D0 + C_D1 sin(alpha^2)) + (1 - F) C_Dpi2 sin(alpha)^2   (quirk b)
%   l_CP/l   = F (C_CP0 - C_CP1 alpha^2) + (1 - F) C_CP2 (1 - |alpha|/(pi/2))
% For |alpha| > pi/2 the flow comes from the trailing edge: the same forms are
% used with pi - |alpha| in place of |alpha|, and the signs of C_L and l_CP flip.
%
% NONDIMENSIONALISATION (all variables in this file are nondimensional)
%   length  l                         (chord)
%   mass    m22 = pi*rho_f*l^2*s/4    (added mass of the plate moving normal to
%                                      itself; s is the span)
%   force   F = (m - rho_f*V)*g       (weight net of buoyancy; V = plate volume)
%   time    T = sqrt(m22*l/F),  velocity U = l/T
% Lift, drag and so on are 0.5*rho_f*U^2*l*s*C; in these units that becomes
% (2/pi)*C*|v|*v, which is where the 2/pi factors below come from.
% ffpsim_2d('geometry', g) returns T and U in p.scales, to turn results
% back into seconds and metres.
%
% PARAMETERS (struct p)
%   p.m_prime  m' = m/m22 = 4m/(pi*rho_f*l^2*s). Plate mass over its added
%              mass. Large m' (heavy plate) means little effect from the fluid's
%              inertia; Alsomitra: 0.3859.
%   p.gamma    gamma = rho_f/(rho_s - rho_f). Sets the buoyancy torque: buoyancy
%              acts at the plate's centre, the weight at the centre of mass,
%              so the pair gives a torque gamma*e_x*cos(theta). Small in air
%              if rho_s is a true density (see quirk c). Alsomitra: 0.2571.
%   p.I        Moment of inertia of the plate about its centre of mass, over
%              m22*l^2. The equations add the plate's added inertia (1/32) and
%              e_x^2 (added mass, offset from the CoM) to it.
%              Alsomitra: 0.012299.
%   p.e_x      CoM offset from the chord's midpoint, towards the leading edge,
%              as a fraction of l. The main control parameter: as e_x grows the
%              plate goes from fluttering/tumbling to bounding, gliding and
%              diving. Alsomitra defaults, from the default start, after
%              t = 400 (bounds counted by theta peaks): fluttering (v_x'
%              reverses) below about 0.153, single bounds to about 0.16,
%              double bounds (long and short alternating) about 0.165-0.17,
%              single bounds about 0.175-0.18, steady glide about 0.185-0.19,
%              steep dive by 0.195. The paper's four seeds: 0.1719, 0.1582,
%              0.1716, 0.1659.
%   p.coeffs   9 aerodynamic coefficients of Li et al.'s model, in this order:
%              [C_L1 C_L2 C_D0 C_D1 C_Dpi2 C_CP0 C_CP1 C_CP2 C_R]
%              C_L1, C_L2: lift at small alpha (attached flow) and large alpha
%              (separated flow); C_D0, C_D1: drag at small alpha; C_Dpi2: drag
%              of the plate broadside on (alpha = pi/2), also used for the
%              rotational damping; C_CP0, C_CP1, C_CP2: centre-of-pressure
%              position; C_R: rotational lift. The defaults were fitted by the
%              paper (optimisation against Alsomitra flight experiments:
%              glide slope, period and amplitude) together with m', gamma and
%              I below, so they only hold as a set: changing the mass without
%              refitting them breaks the match (see HOW ... CALCULATED).
%   p.lcm_alpha_factor  see "KNOWN QUIRKS" below; 0.07 to match the paper.
%   p.y0       initial state [v_x' v_y' omega theta x y].
%   p.t_end    end time; p.dt output spacing (the solver chooses its own steps).
%   p.RelTol, p.AbsTol  ode45 tolerances.
%
% HOW THE ALSOMITRA VALUES WERE CALCULATED (paper's code)
%   Means of the paper's four diaspores (listed in the archive's
%   Data/Data_Processed/Alsomitra_nondim5.m): mass m = 0.3175 g, span
%   s = 174.5 mm, ellipse semi-axis a = 33.75 mm (half the mean chord); with
%   l = 70 mm, b = 0.5 mm and rho_f = 1.225 kg/m^3 (air):
%     m'    = 4m/(pi*rho_f*l^2*s)               = 0.385946
%     rho_s = m/(pi*a*b)                        (no span: kg/m^2, see quirks)
%     gamma = rho_f/(rho_s - rho_f)             = 0.257140
%     I     = m*(a^2 + b^2)/(rho_f*l^4)         = 0.012299
%     e_x   fitted per seed; 0.1659 is one diaspore's value.
%   The archive's equations file (Data/nondimfreelyfallingplate2.m) has
%   m = 0.36 g ("Fixed 18/6/25"), which gives m' 0.4376, gamma 0.2205,
%   I 0.013986. The coefficients were optimised with 0.3175 g: only that
%   mass reproduces the paper's trajectory figure for all four seeds (to
%   2.5-7.5 mm RMS over 2 m) and the measured glide slopes (e.g. -0.338
%   against -0.336 at e_x 0.1719, where 0.36 g gives -0.444).
%
% FITTING A DIFFERENT GEOMETRY OR USE CASE
%   1. Measure m, l, s, the thickness profile and the CoM position.
%   2. p = ffpsim_2d('geometry', g) gives m', gamma, I and e_x, with
%      g.m [kg], g.l [m], g.s [m], g.a, g.b [m] (semi-axes of the elliptical
%      cross-section: a about l/2, b half the thickness), g.rho_f [kg/m^3],
%      g.x_cm [m] (CoM distance ahead of the chord's midpoint), and
%      g.convention = 'paper' (reproduce the paper's formulas, default) or
%      'consistent' (formulas that follow from the scales above; see quirks).
%      For a different cross-section, replace the volume (pi*a*b*s) and
%      the moment of inertia (m*(a^2+b^2)/4) in geometry_to_params.
%   3. The aerodynamic coefficients depend on the plate's shape (camber,
%      edges, aspect ratio) and Reynolds number (U*l/nu). For a similar shape
%      and Re the defaults are a starting point; otherwise refit them, e.g.
%      with fminsearch on the difference between simulated and measured
%      glide slope, period and amplitude (what the paper did), or take them
%      from force measurements or CFD on a plate held at fixed alpha.
%   4. Check the regime against observations by sweeping e_x.
%
% KNOWN QUIRKS (kept on purpose so results match the paper)
%   a) Angle of attack: alpha = atan2(v_y' - omega*e_x*0.07, v_x'). The 0.07
%      is l in metres, left in a nondimensional formula. Physically it
%      should be 1 (p.lcm_alpha_factor = 1), but the paper's results need
%      0.07 (the coefficients were fitted with it). The force terms use
%      v_y' - omega*e_x (no 0.07).
%   b) Drag at small alpha uses C_D1*sin(alpha^2), as in the paper's MATLAB
%      code (its Python figure code uses sin(alpha)^2).
%   c) The paper's rho_s and I omit the span s (and I a factor pi):
%      consistent values would be gamma = 0.0370 and I = 0.0224.
%      Changing any of a)-c) changes the dynamics, so the coefficients
%      would need refitting.
%   d) The paper ran ode45 with default tolerances (RelTol 1e-3); this
%      file uses tighter ones by default.
%   e) Rotational damping: for 2e_x <= 1, P = 2(1+2e_x)^4, twice the
%      (1+2e_x)^4 + (1-2e_x)^4 that integrating the drag along the chord
%      gives (about 1.9 times the damping at e_x 0.166). As in the paper.
%
% OUTPUT (struct out)
%   out.t, out.v_xp, out.v_yp, out.omega, out.theta, out.x, out.y, out.alpha
%   (column vectors), out.p (the parameters used).
%
% Written for FFPsim by Colin Kessler; the equations follow the paper's code.

if nargin == 0
    out = solve(default_params());
    plot_result(out);
    if nargout == 0, clear out; end
    return
end

arg = varargin{1};
if isstruct(arg)
    out = solve(fill_defaults(arg));
elseif strcmpi(arg, 'params')
    out = default_params();
elseif strcmpi(arg, 'geometry')
    out = geometry_to_params(varargin{2});
elseif strcmpi(arg, 'check')
    out = self_check();
    if nargout == 0, clear out; end
else
    error('ffpsim_2d: unknown argument. Use no argument, a struct, ''params'', ''geometry'' or ''check''.');
end
end

% ---------------------------------------------------------------------------
function p = default_params()
% Alsomitra macrocarpa, as in the paper's code and FFPsim's defaults.
p.m_prime = 0.385945736987253;   % from m = 0.3175 g (see header)
p.gamma   = 0.25714001399622;
p.I       = 0.0122986755093541;
p.e_x     = 0.1659;
p.coeffs  = [5.182184521 0.807506507 0.105977518 4.936811621 1.499580107 ...
             0.238565281 2.852890077 0.368933365 1.730018894];
p.lcm_alpha_factor = 0.07;     % quirk a); 1 would be physically consistent
p.y0      = [2.2 0 0 -0.2 0 0]; % FFPsim's default start [v_x' v_y' omega theta x y]
p.t_end   = 50;
p.dt      = 0.01;
p.RelTol  = 1e-8;
p.AbsTol  = 1e-10;
end

function p = fill_defaults(p)
d = default_params();
names = fieldnames(d);
for k = 1:numel(names)
    if ~isfield(p, names{k}), p.(names{k}) = d.(names{k}); end
end
end

% ---------------------------------------------------------------------------
function p = geometry_to_params(g)
% Nondimensional parameters from a dimensional geometry (SI units).
% Elliptical cross-section with semi-axes a (along the chord) and b.
p = default_params();
if ~isfield(g, 'convention'), g.convention = 'paper'; end
if ~isfield(g, 'rho_f'), g.rho_f = 1.225; end
if ~isfield(g, 'g'), g.g = 9.81; end
V    = pi * g.a * g.b * g.s;            % plate volume
m22  = pi * g.rho_f * g.l^2 * g.s / 4;  % added mass, the mass scale
p.m_prime = g.m / m22;
switch lower(g.convention)
    case 'paper'       % the paper's formulas (see quirk c)
        rho_s = g.m / (pi * g.a * g.b);
        p.I   = g.m * (g.a^2 + g.b^2) / (g.rho_f * g.l^4);
    case 'consistent'  % follow from the scales in the header
        rho_s = g.m / V;
        p.I   = (g.m * (g.a^2 + g.b^2) / 4) / (m22 * g.l^2);
    otherwise
        error('ffpsim_2d: g.convention must be ''paper'' or ''consistent''.');
end
p.gamma = g.rho_f / (rho_s - g.rho_f);
if isfield(g, 'x_cm'), p.e_x = g.x_cm / g.l; end
F = (g.m - g.rho_f * V) * g.g;          % weight net of buoyancy, the force scale
p.scales.T = sqrt(m22 * g.l / F);       % seconds per unit of nondimensional time
p.scales.L = g.l;                       % metres per unit of nondimensional length
p.scales.U = g.l / p.scales.T;          % m/s per unit of nondimensional velocity
end

% ---------------------------------------------------------------------------
function out = solve(p)
opts = odeset('RelTol', p.RelTol, 'AbsTol', p.AbsTol);
tspan = 0:p.dt:p.t_end;
[t, y] = ode45(@(t, y) rhs(t, y, p), tspan, p.y0(:), opts);
out.t = t;
out.v_xp = y(:, 1); out.v_yp = y(:, 2); out.omega = y(:, 3);
out.theta = y(:, 4); out.x = y(:, 5); out.y = y(:, 6);
out.alpha = atan2(out.v_yp - out.omega * p.e_x * p.lcm_alpha_factor, out.v_xp);
out.p = p;
end

function dydt = rhs(~, y, p)
v_xp = y(1); v_yp = y(2); omega = y(3); theta = y(4);
e_x = p.e_x; m_p = p.m_prime;
C_Dpi2 = p.coeffs(5); C_R = p.coeffs(9);

alpha = atan2(v_yp - omega * e_x * p.lcm_alpha_factor, v_xp);
[C_L, C_D, eps_cp] = aero(alpha, p.coeffs);

% Velocity of the plate's midpoint (where the forces act) in the plate frame
% is (v_x', v_y' - omega*e_x); forces are (2/pi)*C*|v|*v in these units.
vy_c  = v_yp - omega * e_x;
speed = sqrt(v_xp^2 + vy_c^2);
L_T = (2/pi) * C_L * speed;  L_Tx = L_T * vy_c;  L_Ty = -L_T * v_xp;   % lift
L_R = -(2/pi) * C_R * omega; L_Rx = L_R * vy_c;  L_Ry = -L_R * v_xp;   % rotational lift
D   = -(2/pi) * C_D * speed; D_x  = D * v_xp;    D_y  = D * vy_c;      % drag

% Rotational damping: drag C_Dpi2 along the chord, which turns about the CoM
% (offset e_x), hence these fourth powers; P = ep +/- em (quirk e).
ep = (2*e_x + 1)^4 + (2*e_x - 1)^4;
em = (2*e_x + 1)^4 - (2*e_x - 1)^4;
if 2*e_x <= 1, pm = ep + em; else, pm = ep - em; end
I_tot = p.I + 1/32 + e_x^2;   % plate + added inertia + added mass at offset e_x

domega = (-(C_Dpi2/(32*pi)) * omega * abs(omega) * pm ...   % rotational damping
          + (L_Ty + D_y) * (eps_cp - e_x) ...                % aerodynamic torque
          - p.gamma * e_x * cos(theta)) / I_tot;             % buoyancy torque
dv_xp = ((m_p + 1) * omega * v_yp - e_x * omega^2 + L_Tx + L_Rx + D_x - sin(theta)) / m_p;
dv_yp = (-m_p * omega * v_xp + domega * e_x + L_Ty + L_Ry + D_y - cos(theta)) / (m_p + 1);
dx = v_xp * cos(theta) - v_yp * sin(theta);
dy = v_xp * sin(theta) + v_yp * cos(theta);
dydt = [dv_xp; dv_yp; domega; omega; dx; dy];
end

function [C_L, C_D, eps_cp] = aero(alpha, c)
% Li et al.'s quasi-steady coefficients, with tanh blends between attached
% flow (|alpha| or pi-|alpha| below alpha0 = 14 deg) and separated flow.
% C_L, C_D: lift and drag coefficients; eps_cp: centre of pressure ahead of
% the midpoint, over l. Branches cover the four quadrants of alpha.
C_L1 = c(1); C_L2 = c(2); C_D0 = c(3); C_D1 = c(4); C_Dpi2 = c(5);
C_CP0 = c(6); C_CP1 = c(7); C_CP2 = c(8);
a0 = 14*pi/180; dl = 6*pi/180;
aa = abs(alpha);
F1 = (1 - tanh((pi - aa - a0)/dl))/2;
F2 = (1 - tanh((aa - a0)/dl))/2;
F3 = (1 - tanh((alpha - a0)/dl))/2;
F4 = (1 - tanh((pi - alpha - a0)/dl))/2;

if alpha <= -pi/2
    C_L = F1*C_L1*sin(pi - aa) + (1 - F1)*C_L2*sin(2*(pi - aa));
elseif alpha <= 0
    C_L = -(F2*C_L1*sin(aa) + (1 - F2)*C_L2*sin(2*aa));
elseif alpha <= pi/2
    C_L = F3*C_L1*sin(alpha) + (1 - F3)*C_L2*sin(2*alpha);
else
    C_L = -(F4*C_L1*sin(pi - alpha) + (1 - F4)*C_L2*sin(2*(pi - alpha)));
end

% sin(x^2), not sin(x)^2, in the C_D1 term: quirk b)
if alpha < -pi/2
    C_D = F1*(C_D0 + C_D1*sin((pi - aa)^2)) + (1 - F1)*C_Dpi2*sin(pi - aa)^2;
elseif alpha < 0
    C_D = F2*(C_D0 + C_D1*sin(aa^2)) + (1 - F2)*C_Dpi2*sin(aa)^2;
elseif alpha < pi/2
    C_D = F3*(C_D0 + C_D1*sin(alpha^2)) + (1 - F3)*C_Dpi2*sin(alpha)^2;
else
    C_D = F4*(C_D0 + C_D1*sin((pi - alpha)^2)) + (1 - F4)*C_Dpi2*sin(pi - alpha)^2;
end

if alpha <= -pi/2
    eps_cp = -(F1*(C_CP0 - C_CP1*(pi - aa)^2) + (1 - F1)*C_CP2*(1 - (pi - aa)/(pi/2)));
elseif alpha <= 0
    eps_cp = F2*(C_CP0 - C_CP1*aa^2) + (1 - F2)*C_CP2*(1 - aa/(pi/2));
elseif alpha <= pi/2
    eps_cp = F3*(C_CP0 - C_CP1*alpha^2) + (1 - F3)*C_CP2*(1 - alpha/(pi/2));
else
    eps_cp = -(F4*(C_CP0 - C_CP1*(pi - alpha)^2) + (1 - F4)*C_CP2*(1 - (pi - alpha)/(pi/2)));
end
end

% ---------------------------------------------------------------------------
function plot_result(out)
figure;
subplot(2, 1, 1);
plot(out.x, out.y, 'k'); axis equal; grid on;
xlabel('x'); ylabel('y');
title(sprintf('Trajectory, e_x = %.4g', out.p.e_x));
subplot(2, 1, 2);
plot(out.t, out.v_xp, out.t, out.v_yp, out.t, out.omega, out.t, out.theta); grid on;
xlabel('t'); legend('v_{x''}', 'v_{y''}', '\omega', '\theta');
end

% ---------------------------------------------------------------------------
function ok = self_check()
% Checks against the paper. (1) e_x 0.1659 double-bounds: after the start,
% theta peaks alternate between two heights, as in the paper's trajectory
% figure (about 0.17 and 0.26 here). (2) e_x 0.1719 settles to the measured
% glide slope -0.3363 (Run_1_trajectory.m, p1), within 2%.
ok = true;
p = default_params(); p.t_end = 200; p.dt = 0.01;
o = solve(p);
th = o.theta(o.t > 100);
i = find(th(2:end-1) > th(1:end-2) & th(2:end-1) >= th(3:end)) + 1;
pk = th(i);
lo = mean(pk(1:2:end)); hi = mean(pk(2:2:end));
if lo > hi, [lo, hi] = deal(hi, lo); end
good = (hi - lo) > 0.05 && std(pk(1:2:end)) < 0.005 && std(pk(2:2:end)) < 0.005;
fprintf('e_x 0.1659: theta peaks alternate %.3f / %.3f (double bound)  %s\n', lo, hi, pass_text(good));
ok = ok && good;
p.e_x = 0.1719; p.t_end = 400;
o = solve(p);
k = o.t > 100;
slope = (o.y(end) - o.y(find(k, 1))) / (o.x(end) - o.x(find(k, 1)));
good = abs(slope + 0.3363) <= 0.02 * 0.3363;
fprintf('e_x 0.1719: glide slope %.4f (measured -0.3363)  %s\n', slope, pass_text(good));
ok = ok && good;
fprintf('Self-check: %s\n', pass_text(ok));
end

function txt = pass_text(ok)
if ok, txt = 'PASS'; else, txt = 'FAIL'; end
end
