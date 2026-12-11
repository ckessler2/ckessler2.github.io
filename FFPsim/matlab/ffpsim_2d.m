function out = ffpsim_2d(varargin)
%FFPSIM_2D  2D quasi-steady model of a freely falling thin plate (glider seed).
%
% Same equations and defaults as FFPsim (https://colinkessler.space/FFPsim/)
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
%   ffpsim_2d('check')           reproduce one of the paper's runs; prints PASS/FAIL
%
% MODEL
% A thin plate of chord l falls in still fluid. It moves in the vertical x-y
% plane (x horizontal, y up) and rotates by theta (pitch, positive nose up).
% The state is [v_x', v_y', omega, theta, x, y]: v_x', v_y' are the velocity
% components in the plate's frame (x' along the chord, y' normal to it),
% omega = dtheta/dt, and x, y the position in the lab frame. Forces: weight
% (net of buoyancy), added mass of the plate, and quasi-steady lift, drag,
% rotational lift and rotational damping, with a centre-of-pressure position
% that depends on the angle of attack alpha.
% Sign of alpha (Li et al.'s convention): alpha is the angle from x' to the
% velocity, so a plate flying nose-up relative to its path has alpha < 0.
% The usual aerofoil angle of attack is -alpha.
% Axes and signs are those of Li et al.'s figure 7: x' points from the plate's
% centre towards the CoM (the leading edge), theta is anticlockwise from the lab
% x axis, and alpha < 0 when the centre's velocity points below the x' axis.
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
%              inertia; Alsomitra: 0.4376.
%   p.gamma    gamma = rho_f/(rho_s - rho_f). Sets the buoyancy torque: buoyancy
%              acts at the plate's centre, the weight at the centre of mass,
%              so the pair gives a torque gamma*e_x*cos(theta). Small in air.
%              Alsomitra (paper): 0.2205.
%   p.I        Moment of inertia of the plate about its centre of mass, over
%              m22*l^2. The equations add the plate's added inertia (1/32) and
%              e_x^2 (added mass, offset from the CoM) to it.
%              Alsomitra (paper): 0.013986.
%   p.e_x      CoM offset from the chord's midpoint, towards the leading edge,
%              as a fraction of l. The main control parameter: as e_x grows the
%              plate goes from fluttering/tumbling to bounding, gliding and
%              diving. Alsomitra defaults (counting bounds by theta peaks,
%              t = 400-600): single bounds up to about 0.174 (0.1659 included),
%              double bounds (alternating long and short) about 0.1745-0.178,
%              single again to about 0.19, steep dive near 0.193. The paper's
%              code notes 0.1631 (fluttering to bounding), 0.1895 (bounding to
%              gliding) and 0.1965 (gliding to diving).
%   p.coeffs   9 aerodynamic coefficients of Li et al.'s model, in this order:
%              [C_L1 C_L2 C_D0 C_D1 C_Dpi2 C_CP0 C_CP1 C_CP2 C_R]
%              C_L1, C_L2: lift at small alpha (attached flow) and large alpha
%              (separated flow); C_D0, C_D1: drag at small alpha; C_Dpi2: drag
%              of the plate broadside on (alpha = pi/2), also used for the
%              rotational damping; C_CP0, C_CP1, C_CP2: centre-of-pressure
%              position; C_R: rotational lift. The defaults were fitted by the
%              paper (optimisation against Alsomitra flight experiments); they
%              describe the shape and Reynolds number, not the mass.
%   p.lcm_alpha_factor  see "KNOWN QUIRKS" below; 0.07 to match the paper.
%   p.y0       initial state [v_x' v_y' omega theta x y].
%   p.t_end    end time; p.dt output spacing (the solver chooses its own steps).
%   p.RelTol, p.AbsTol  ode45 tolerances.
%
% HOW THE ALSOMITRA VALUES WERE CALCULATED (paper's code)
%   m = 0.36 g, l = 70 mm, s = 174.5 mm, rho_f = 1.225 kg/m^3 (air), and an
%   elliptical cross-section with semi-axes a = 33.8 mm, b = 0.5 mm:
%     m'    = 4m/(pi*rho_f*l^2*s)               = 0.437608
%     rho_s = m/(pi*a*b)                        (no span: kg/m^2, see quirks)
%     gamma = rho_f/(rho_s - rho_f)             = 0.220500
%     I     = m*(a^2 + b^2)/(rho_f*l^4)         = 0.013986
%     e_x   fitted per seed; 0.1659 is one diaspore's value.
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
%      should be 1 (p.lcm_alpha_factor = 1); with 1 the Alsomitra case
%      single-bounds where the paper double-bounds. The force terms use
%      v_y' - omega*e_x (no 0.07).
%   b) Drag at small alpha uses C_D1*sin(alpha^2), as in the paper's MATLAB
%      code (its Python figure code uses sin(alpha)^2).
%   c) The paper's rho_s and I omit the span s (and I a factor pi):
%      consistent values would be gamma = 0.0326 and I = 0.0255.
%      Changing any of a)-c) changes the dynamics, so the coefficients
%      would need refitting.
%   d) The paper ran ode45 with default tolerances (RelTol 1e-3); this
%      file uses tighter ones by default.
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
p.m_prime = 0.437607764772948;
p.gamma   = 0.220499600429808;
p.I       = 0.013986294826135;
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

% Rotational damping: drag C_Dpi2 integrated along the chord, which turns
% about the CoM (offset e_x), hence these fourth powers.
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
% The paper's run in Data/Run_1_trajectory.m (saved as Data/0.1789.csv,
% though it used e_x = 0.1719): released at rest at theta = -0.5298.
% Its cycles after the transient: period 6.13, dx 8.10, dy -3.62,
% peak theta 0.229 (nondimensional), from that CSV. Checked to 2%.
p = default_params();
p.e_x = 0.1719;
p.y0 = [0 0 0 -0.529807192393236 0 0];
p.t_end = 60;
out = solve(p);
s = cycle_stats(out);
ref = [6.13 8.10 -3.62 0.229];
got = [s.period s.dx s.dy s.theta_max];
names = {'period', 'dx per cycle', 'dy per cycle', 'peak theta'};
ok = true;
for k = 1:4
    good = abs(got(k) - ref(k)) <= 0.02 * abs(ref(k));
    ok = ok && good;
    fprintf('%-13s %8.3f  (paper %7.3f)  %s\n', names{k}, got(k), ref(k), ...
            pass_text(good));
end
fprintf('Self-check: %s\n', pass_text(ok));
end

function s = cycle_stats(out)
% Cycles from the highest omega peaks after t = 20 (one per double-bound).
keep = out.t > 20;
t = out.t(keep); w = out.omega(keep);
i = find(w(2:end-1) > w(1:end-2) & w(2:end-1) >= w(3:end)) + 1;
big = i(w(i) > 0.5 * max(w(i)) + 0.5 * min(w(i)));
tt = t(big);
xs = interp1(out.t, out.x, tt); ys = interp1(out.t, out.y, tt);
s.period = mean(diff(tt));
s.dx = mean(diff(xs)); s.dy = mean(diff(ys));
s.theta_max = max(out.theta(out.t > 20));
end

function txt = pass_text(ok)
if ok, txt = 'PASS'; else, txt = 'FAIL'; end
end
