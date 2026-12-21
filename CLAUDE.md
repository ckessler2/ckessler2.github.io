# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/ (the custom
domain colinkessler.space is not used for now: CNAME deleted and every link points to github.io,
owner 2026-12-16).
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages. The root
`package.json` has no dependencies, only `dev`/`start` scripts running `serve.mjs` (a 35-line Node static server, `$PORT` or 8000;
browsercode's in-browser Python could not run `http.server`)
for editors that expect npm (owner trying browsercode.io, 2026-12-10; not published).
Folders renamed: `robustness-calculator/` → `easyNNV/` (2026-12-02) → `vehicle_web_gui/`
(2026-12-04, owner); `plate-model/` → `FFPsim/`. The old folders hold only a redirect `index.html`
each (keep them, so old links work). **Estimate** (deprecated) moved out into its own folder
`Estimate/` on 2026-12-02 (own tabs, helpers, tests and `node_modules`; kept as it was).
vehicle_web_gui no longer mentions Estimate (owner, 2026-12-04); Estimate still links to it.
**vehicle_web_gui** moved to its own repository, github.com/ckessler2/vehicle_web_gui (2026-12-16,
owner), with its own CLAUDE.md, LOG.md and STATE.md (older history stays in LOG.md here). The site
shows its README at `readme.html?repo=vehicle_web_gui`; `vehicle_web_gui/` keeps only a redirect
`index.html` there and `logo.png` (main-page sidebar).
**FFPsim** (`FFPsim/`, a falling-plate simulator) shares vehicle_web_gui's look: the same header, tabs
(Simulator | Equations | About | Source code; reworked 2026-12-10, owner: one toolbar (on phones, Export and Debugging move below the boxes, owner 2026-12-11) (Validation cases ▾: Alsomitra, and Andersen et al. 2005's fluttering plate (β = 1/14, added 2026-12-11; derivation and the dropped tumbling case in `defaults.js`), Export
result ▾, Debugging ▾; no Run button or Auto-run: every change re-runs, and a red "Reset to default (Alsomitra)" button shows only after a failed run, owner 2026-12-10); the owner's original names kept; TeX labels typeset with KaTeX (replaced
MathJax); four quadrants like NASA's FoilSim (owner): a compact frame (max 1120 px, grey fill) of boxed panels
in two columns that end level, with the toolbar as the frame's top row (owner, 2026-12-10) (owner, 2026-12-10: boxes fit their content, no longer equal quadrants), the one exception to "no boxes" (owner, 2026-12-10): left: 3D animation (480 px, owner 2026-12-10; plate span 2.5 chords (Alsomitra's s/l), owner 2026-12-12; speed 2× by default, owner 2026-12-11; view defaults to Follow plate with the 2D side-on lock on (owner 2026-12-11; follow zoom 1, plate outline 3 px (sienna #a0461d in the site look, #f2a65a in its dark mode; white in FoilSim style), CoM icon inverted: black disc, white quarters), as the trajectory plot shows the whole path; its Settings panel sits above everything with a × close button), Timewise plot box (235 px), then the α plot (300 px, added 2026-12-11 at the owner's suggestion: C_L, C_D and l_CP/l from the Li et al. fit, on one set of axes against α from −π to π (owner 2026-12-11, was three stacked plots), dashed like the timewise lines, y title on its side (owner 2026-12-12), y axis rounded out to a half, a quarter more with its own end tick when a curve comes within 0.05 (−1 to 1.75 by default, owner 2026-12-12), with a red line and dots at the plate's α at the animation's time; `src/plots/aero-plot.js`); right: settings
(nondimensional parameters, then after a gap the initial values, labelled v(0), θ(0) …; each with a slider, on its own line on phones and shown there only once the settings box is tapped (owner 2026-12-12); ranges chosen by Claude in
`defaults.js`; e_x ≥ 0 (owner: slider 0–0.5, below 0 is refused); dragging re-runs live, at most every 80 ms), then in the same box (merged 2026-12-11, owner) the aerodynamic
coefficients (two per row on phones too, owner 2026-12-12) and solver ( Solver (RK4 or RK45), Δt and t_end on one row); both plot boxes have a Reset view button, shown only in the box last clicked (owner 2026-12-12) (drag zooms: Timewise in t, Trajectory in x and y, widened to a square, owner 2026-12-10; the Trajectory's equal x and y axes end on ticks, owner 2026-12-11), then the Trajectory plot filling the rest of the right column (2026-12-11: all inputs in one box on the right; the trajectory keeps about 400 px); the Timewise plot shows θ wrapped to ±π, its y limits by the α plot's rule (owner 2026-12-12); x titles centred under each plot area; below the Trajectory plot, the dot's x and y at the animation's time, not the point under the mouse (owner 2026-12-12); with a break at each wrap (owner 2026-12-11); the header ends at the frame's right edge (1120 px, owner 2026-12-11); an Equations tab (after Simulator; written 2026-12-12: the model and α, then Li et al.'s dimensional equations; KaTeX, 90ch wide, long equations on two lines, each scrolls sideways on phones; `src/pages/equations-page.js`. The Nondimensionalisation and Alsomitra-values sections were removed the same day (owner): they are the Alsomitra paper's unpublished work, so the section says "To be added once the paper … is published"; restore them from commit 7a560f2 once it is out (accepted, with the editor, 2026-12-12)); About (no heading, owner 2026-12-12) names the Andersen case and has a Download MATLAB link (`matlab/ffpsim_2d.m`, owner 2026-12-11); number boxes show 6 significant figures, keeping the exact value until edited (full value on hover); timewise lines in Okabe–Ito colours with dashes; a failed run's message in dark red; focus ring on every control; 24 px slider handles on touch screens (all 2026-12-11)
(the Timewise plot box is black in FoilSim style,
axis titles (y title on its side), legend centred above the plot, y ticks at each whole number plus a limit that isn't one (−1.5; owner 2026-12-12);
kept square, owner 2026-12-10: owner chose this, option 2, 2026-12-10, over a plot switch); no headings in the boxes: each box's title shows on hover only, sitting on its top border so it covers no input (the 3D view's stays inside; owner 2026-12-10), and the 3D view's buttons and time slider show only on hover
(always on touch screens) (owner, 2026-12-10); plots linked by time: markers follow the animation, clicking a plot
moves it; header (Dark mode and FoilSim style boxes; Sans serif box removed, owner 2026-12-11): logo as tall as the whole header, at least 76 px (60 on phones), growing when the tabs and checkboxes wrap (both tools; the router keeps the bar's height in `--logo-size`, owner 2026-12-11) on a plain white tile with a border, in every look and dark mode (all tool headers, `site.css`, owner 2026-12-11), then the tabs in the same row, aligned to the logo's bottom (owner 2026-12-10; on phones the checkboxes go above them) (no tagline; the footer reads "FFPsim: Freely Falling Plate Simulator by Colin Kessler (Homepage) · Source · Preview"); one text size everywhere (1rem, plot ticks included; owner 2026-12-10); plot frames as thick as the ticks (2 px); Export result ▾ also gives the three graphs as one SVG or PNG, vector-drawn on white without time markers (`src/export/export-graphs.js`, owner 2026-12-11); on phones the tabs wrap to a second line, and Source code moves from the header to the bottom of the page (owner 2026-12-11); "FoilSim style" header box, on by default (owner, 2026-12-10): `foilsim.css`, scoped to
`body[data-style="foilsim"]`, copies FoilSim III's look (grey frame, grey panels, black 3D view via `--anim-*` and black plot boxes,
2 px path lines, x/y arrows at the origin in the fixed (right) view, labelled x and y, 25% of the path's span, view framed to fit
them (animation Settings, on by default), serif text, black labels, blue links, red buttons and sliders (#ff2a45: the time slider's blue turned towards red, owner 2026-12-10, replaced orange-red #e2531f); Dark mode works in it too (`--fs-*` colours redefined for `body[data-theme="dark"]`, owner 2026-12-10)); unticked gives the
site look, which keeps the red sliders, time bar, markers and Reset button (`--ffp-red`, owner 2026-12-11); no header panel in FoilSim style (tried and removed 2026-12-11, owner; the logo keeps its white tile); About ends by crediting NASA's FoilSim (link from a search result; nasa.gov is blocked in the sandbox); About text is the owner's original) and footer (Homepage · Source · Preview; Preview, added 2026-12-10 (owner), opens the repo in BrowserCode,
which shows the newest commit in about 10 s while Pages takes minutes; all three footers dropped Issues, Cite
and licence links on 2026-12-04, owner).
- **Estimate (deprecated):** a separate tool in `Estimate/`: in-browser bounds on robust accuracy
  for ONNX models (`cd Estimate && npm install && npm test`, 36 tests).

**People:** Colin Kessler (owner). Claude sessions work on branches named `claude/…`.

**Owner's preferences:** keep `.md` files off the published site (`_config.yml` excludes them).

**Conventions:**

- **Git:** finished, tested work is pushed to `main` and to the session branch. Keep model names
  out of commits and code; end commits with the attribution trailer from the session's
  instructions.
- **Writing:** plain, short sentences in UI and docs.
- **Before reporting:** run the tests of what changed and a browser check at 1280 px and 375 px
  (no horizontal scroll, no page errors).
- **Commands:**
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
- **Cloud sandbox notes:**
  - jsDelivr and unpkg are blocked: in Playwright, route them to local npm copies
    (`Estimate/node_modules` for Estimate).
  - Playwright is preinstalled; don't install it.

## Current state

- **Site design (2026-12-09, owner):** every page links `site.css`: colour
  tokens (dark mode from the system, or a page's toggle via `body[data-theme]`), Inter, type
  scale, 4/8 px spacing, and the shared header, tabs, footer, panels, `.run-button` /
  `.secondary-button` and `.field` (36 px, 44 px on touch screens). Page CSS holds only its own
  rules (tools set denser text sizes). Inter is hosted (`fonts/`, Latin, upright and italic,
  OFL); accent sky blue (2026-12-09, owner: coral read like vwg's red "fails"): `--accent` #1d6fa5 (#6cb6e8 in dark mode), buttons `--accent-strong` #1d6fa5 in both modes (white text 5.4:1). Every page is minimal like the main page (owner, 2026-12-09): white background, no borders, shadows, dividing lines or grey areas (owner: the UI is minimal enough without them); `.card` and `.panel` are plain sections. Tabs are bold (owner, 2026-12-11). Links are blue, not underlined; underline on hover and keyboard focus (owner, 2026-12-10, option A; dark-mode blue vs body text is about 2:1, accepted). Only the code editor and code blocks keep a fill; inputs, tables and popovers keep borders. Main page (owner,
  2026-12-09): plain background, no photo (owner, 2026-12-11: background photos, denoising, grain and boxes were tried 2026-12-10/11 and removed; files are in git history before this); Dark mode checkbox (`theme.js`: system default, choice kept in localStorage `site-theme`), square photo, "Browser tools" (renamed from "Client-side web tools", owner 2026-12-16) in a sticky sidebar (no boxes or intro line, owner 2026-12-09)
  (below the intro on phones). Software projects (2026-12-16, owner): a second list in the main-page sidebar, text only; each links to `readme.html?repo=NAME`, which fetches github.com/ckessler2/NAME's README from raw.githubusercontent.com when opened (nothing from the repo is kept here), renders it with marked and DOMPurify, code coloured by highlight.js 11.12.0 (+ MATLAB; colours in `style_index.css`, light and dark) (all jsDelivr, SRI), points relative links and images back at GitHub, and retypes SVGs (GitHub serves them as text); no photo or name (owner, 2026-12-17), only a top row: ← Back, View on GitHub, Dark mode. First entry: SAIV_2025_Alsomitra, titled "SAIV 2025 Case Study" (owner). Headings get GitHub's ids, so a README's #links work; tables scroll sideways on phones; code blocks wrap long lines (copying keeps them one line) and have a Copy button, shown on hover (always on touch screens) (owner, 2026-12-16). The vehicle_web_gui tool entry opens its README here. Photography (2026-12-09, owner) uses the same head and switch, photos in two columns (one on phones). Each page gets a square image top left (`.page-image`: on reading pages the photo spans the name and links, 136 px square; on phones 104 px wide, cropped portrait to the header height; in tool headers 112 px (88 on phones), left of the header spanning the bar and the tabs, where the logo is the title: inside the `h1` link, alt text = name, tagline "Name: a …"). FFPsim and vehicle_web_gui have `logo.png` (512 px, transparent) in their folders, also in the main-page sidebar, 70 px, on a white tile with a border like the header logos (owner, 2026-12-11), left of one short line, name in bold (owner, 2026-12-10: "FFPsim: Freely Falling Plate Simulator", "vehicle_web_gui: Browser neural network verification") (`.tool-image`); Dandidrone generator: `dandidrone-generator/logo.png`, its default shape with wider filaments, slate #5b6b80, transparent (2026-12-10), also in its page header. Its "Open filament ends" tick (off by default, owner 2026-12-21) leaves out the line across each filament's outer end: preview, DXF (open LWPOLYLINEs) and SVG (polylines) become one open line per gap; it forces an outline (Solid outline is disabled) and says so if the filaments touch at their ends. The MATLAB reference (`generate_dandelion_dxf.m`) has no such option. Preview at most 290 px wide (a third of the page, owner 2026-12-21). Its `index.html` loads `app.js` and `style.css` with `?v=DATE`: bump it on each edit, or browsers may keep the old script for 10 minutes. The vehicle_web_gui repository keeps its own copy of `site.css` and `fonts/` (no longer synced).

**Open, waiting on the owner:**
- the Alsomitra paper (reviewed and accepted, with the editor, 2026-12-12): once published, add its nondimensionalisation and values back to the Equations tab (commit 7a560f2);

- FFPsim: matching Andersen et al. 2005 better (future work, owner 2026-12-11): the torque model is the gap (needs the companion paper, JFM 541, 91–104); the tumbling plate is left out until then;
- FFPsim's rotational damping: the paper's code uses P = 2(1+2e_x)⁴ for 2e_x ≤ 1, twice the (1+2e_x)⁴ + (1−2e_x)⁴ that integrating drag along the chord gives (about 1.9× the damping at e_x 0.166); kept to match the paper; owner's call (2026-12-12);
- FFPsim's 0.07 in α and sin(α²) in the drag: kept to match the paper, though not physically consistent; whether to correct them is the owner's call (see Settled);
- the other design questions in `LOG.md`.

**Settled (FFPsim model, 2026-12-11, owner):** FFPsim runs the paper's equations, those in its DataShare
code (doi:10.7488/ds/8109, `Data/nondimfreelyfallingplate2.m`):
- α = atan2(v_y′ − ω·0.07·e_x, v_x′), with l_CM = e_x·l in metres (`L_CM_CHORD`), and C_D1·sin(α²) in the drag;
- a 2026-11-10 "physics fix" had changed both;
- defaults (owner, 2026-12-11): m′ 0.385946, γ 0.257140, I 0.012299, from the means of the four diaspores in the archive's `Data/Data_Processed/Alsomitra_nondim5.m` (m 0.3175 g, a 33.75 mm, s 174.5 mm) with l 70 mm, b 0.5 mm, ρf 1.225 and the code's formulas; e_x 0.1659;
- why not the archive's m 0.36 g ("Fixed 18/6/25" in `Data/nondimfreelyfallingplate2.m`): the coefficients were optimised with 0.3175 g. Only 0.3175 g reproduces the paper's figure 8 for all four seeds (shape, any start point; 0.1719/0.1582/0.1716/0.1659 within 2.5/6.8/5.8/7.5 mm RMS over 2 m, also with FFPsim's own defaults, RK4 Δt 0.1) and the measured glide slopes (−0.338/−0.504/−0.329/−0.474 against −0.336/−0.455/−0.331/−0.449; 0.36 g gives −0.44 to −0.60). 0.36 g matches the regime boundaries noted in the code (0.1631, 0.1895, 0.1965), so those were computed after the change; with 0.3175 g: flutter below ~0.153, double bounds ~0.165–0.17, glide ~0.185–0.19, dive by 0.195;
- the fitting work was deleted (owner, 2026-12-12); LOG.md 2026-12-12 says how to redo it;
- the paper ran ode45 with default tolerances (relative 1e-3); the archive's `0.1789.csv` is a 0.36 g run at e_x 0.1719;
- MATLAB/Octave copy for other projects: `FFPsim/matlab/ffpsim_2d.m` (one file; header gives the Equations tab's model and equations (2026-12-16), each parameter, the scales, how to refit a new geometry, and the quirks above); matches FFPsim to 1e-7; `ffpsim_2d('check')` checks the 0.1659 double bound and the 0.1719 glide slope (2026-12-11).

**Key files:**

- `readme.html`, `style_index.css` (Software projects)
- `FFPsim/src/`, `FFPsim/matlab/ffpsim_2d.m`
- `LOG.md`
