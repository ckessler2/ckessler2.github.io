# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://colinkessler.space/ (custom
domain, `CNAME`, set by the owner 2026-12-10; https://ckessler2.github.io/ forwards there).
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages. The root
`package.json` has no dependencies, only `dev`/`start` scripts running `serve.mjs` (a 35-line Node static server, `$PORT` or 8000;
browsercode's in-browser Python could not run `http.server`)
for editors that expect npm (owner trying browsercode.io, 2026-12-10; not published).
Folders renamed: `robustness-calculator/` → `easyNNV/` (2026-12-02) → `vehicle_web_gui/`
(2026-12-04, owner); `plate-model/` → `FFPsim/`. The old folders hold only a redirect `index.html`
each (keep them, so old links work). **Estimate** (deprecated) moved out into its own folder
`Estimate/` on 2026-12-02 (own tabs, helpers, tests and `node_modules`; kept as it was).
vehicle_web_gui no longer mentions Estimate (owner, 2026-12-04); Estimate still links to it.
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
Most work so far is on **vehicle_web_gui** (`vehicle_web_gui/`, see its README):

- **vehicle_web_gui** (formerly "Verify", then easyNNV; named after the Vehicle team's
  `vehicle_gui`, as the owner will suggest it for Vehicle's documentation): a web frontend for Vehicle, as an app in one Docker image
  (`vehicle_web_gui/runner/`, image `ghcr.io/ckessler2/vehicle-web-gui`, rebuilt daily by
  `.github/workflows/runner-image.yml`). It serves the page and runs Vehicle and Marabou, like
  JupyterLab. Marabou only (one image, 650 MB). Optional folder mount (`/work`) for opening and
  saving files; given a command, the image runs it instead (`vehicle-web-gui-verify` for CI). The app
  and the site both have two tabs (Editor or Get started, then About) and the same header and
  browser-tab title. Header as FFPsim's (owner, 2026-12-10): 76 px boxed logo, tabs in the same row at the logo's bottom, no
  tagline; the description opens the footer. Get started has the start steps with two checkboxes (Use this folder, Open
  in browser); everything else is on the About page (route `verify-method`, with an "On this
  page" box). About is one file (`src/pages/vehicle-method-page.js`), identical in the app and on
  the site. No FAQ (owner). One text size, 1rem, code editor included (owner, 2026-12-10; headings and
  the query graph's SVG labels keep their own sizes).
- **Estimate (deprecated):** a separate tool in `Estimate/`: in-browser bounds on robust accuracy
  for ONNX models (`cd Estimate && npm install && npm test`, 36 tests).

**People:** Colin Kessler (owner). Claude sessions work on branches named `claude/…`.

**Owner's preferences for vehicle_web_gui** (don't re-open these):

- **A thin wrapper:** as little code as possible.
- **Always the newest tools:** Vehicle, Marabou and the image are unpinned and rebuilt daily.
  Reproducibility comes from revision tags and run records.
- **Minimal UI with details on demand:** ⓘ popovers and disclosures. Keep the look; Method pages
  are structured, not collapsed.
- **Names:** vehicle_web_gui is the Vehicle frontend (image `vehicle-web-gui`, CLI
  `vehicle-web-gui-verify`). Estimate is separate. Internal route keys stay `verify` and
  `verify-method`. The workflow also publishes the old image name `easynnv-runner`, and the image
  keeps `easynnv-verify` as an alias, so old commands and run records work; drop them later.
- **Text:** keep it short; secondary detail goes behind ⓘ.
- **Later, only when asked:** a GPU training image, and VNNLIB verifiers.
- **The app lives and dies with its tab:** beacon on close, heartbeat every 5 s, 120 s idle stop,
  Stop vehicle_web_gui button.
- **Keep the public site as a landing page plus Estimate.** The landing page explains everything,
  with quick starts for Windows and Linux.
- **Keep `.md` files off the published site** (`_config.yml` excludes them).
- **Accepted, documented security limits:**
  - no cooldown on new releases;
  - outbound network allowed from the container.
- **Licence:** MIT, chosen by Claude; confirm with the owner if it comes up.

**Conventions:**

- **Git:** finished, tested work is pushed to `main` and to the session branch. Keep model names
  out of commits and code; end commits with the attribution trailer from the session's
  instructions.
- **Writing:** plain, short sentences in UI and docs.
- **Before reporting:** run `npm test`, the smoke test, and a browser check at 1280 px and 375 px
  (no horizontal scroll, no page errors).
- **Commands:**
  - `cd vehicle_web_gui && npm test` (18 tests, no dependencies).
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
  - Runner: `docker build --platform linux/amd64 --target marabou -f runner/Dockerfile -t
    vehicle-web-gui:test .`, then `python3 runner/smoke_test.py vehicle-web-gui:test` (63 checks;
    68 on `--target train`),
    then `node runner/check_parser.mjs <events file>` (`VEHICLE_WEB_GUI_SMOKE_OUTPUT`), then
    `node runner/tutorial_test.mjs vehicle-web-gui:test` (every example, about 7 min, port 8765).
  - **Releasing a version:** the version and date live in `index.html` (JSON-LD
    `softwareVersion`, `dateModified`), `CITATION.cff` and `llms.txt`.
- **Cloud sandbox notes:**
  - Start Docker with `(dockerd > /tmp/dockerd.log 2>&1 &)`.
  - pip inside `docker build` needs the proxy CA: re-tag a local `python:3.11-slim` with it added,
    and never change the real Dockerfile for this.
  - jsDelivr and unpkg are blocked: in Playwright, route them to `Estimate/node_modules`
    (Estimate only; vehicle_web_gui loads no libraries).
  - Playwright is preinstalled; don't install it.
  - Vehicle sources for reference are under `/home/user/vehicle-lang/`; clone them if missing.
  - The training image needs download.pytorch.org and download-r2.pytorch.org (allowed in the
    "Website" environment) and `docker build --network host --build-arg
    https_proxy=http://127.0.0.1:<proxy port> --build-arg NO_PROXY="$NO_PROXY" --target train …`.

## Current state

**Settled (2026-12-03):**

- **vehicle_web_gui is a self-contained app:** one container serves the page (libraries bundled, works
  offline) and runs Vehicle and Marabou. The user runs one command and opens the printed link
  (one-time key). It stops when the tab closes. **Works on Windows**, Open in browser included
  (owner, 2026-12-03).
- **Simplified (2026-12-03, owner, after an adversarial review):** Marabou only. Removed:
  the α,β-CROWN and GPU images and adapter, the file-size charts ("Inside vehicle_web_gui") and the
  command builder (now two checkboxes). See STATE.md and
  git history if any is wanted back.
- **Added (2026-12-03):**
  - **your folder:** `-v "${PWD}:/work"` (and `--user` on Linux); Open lists its `.vcl` files,
    inputs offer its `.onnx`/`.idx` files, Save writes `.vcl` back (`/files`, `/file`);
  - **command-line mode:** `docker run … IMAGE vehicle-web-gui-verify <vehicle verify args>`, exit code
    0/1/2 for CI; run records' repeat command uses it;
  - **pinned tags:** `vehicle-X.Y.Z` per Vehicle release, never overwritten;
  - **tutorial test** in CI: every example must give its recorded verdicts (`expect` in
    `src/vehicle/examples.js`);
  - **About:** "Why vehicle_web_gui" (Marabou has no pip wheels for Windows, Apple Silicon or Python
    3.12+; `vehicle_gui` 0.3.1 doesn't start with current Vehicle), Your folder, Scripts and CI.
- **Vehicle's JSON mode:** the app runs `vehicle --json verify --cache` and reads its events,
  plans (query counts only) and saved counterexamples (`src/vehicle/results.js`), with a
  progress bar.
- **SEO:** static `<h1>`, nav, meta description and Open Graph tags in `index.html`, with
  `screenshot.png`; `llms.txt` (here and at the site root), `robots.txt`, `sitemap.xml`. Version
  2026.12.03. Tagline: "Web interface for Vehicle and Marabou, running in Docker" (owner, 2026-12-04).
- **Skeleton app (2026-12-03, owner):** the folder went from about 9,100 to 6,200 lines without
  `.md` files (browser code 3,983 → 2,521; CSS 3,002 → 1,706). Removed: dead code left from
  Estimate, counterexample pictures and the network check (so no onnxruntime and
  no libraries in the image), the Marabou options menu (options: command-line mode), the status
  menu, the "changed since this run" bar, Copy/Download and "Go to line". Kept: syntax colours
  (restored as 17 lines), examples,
  folder, inputs, properties, time limit, verdict rows with counterexample values, progress, Full
  output, run records. `screenshot.png` retaken from the new app. Later the same day: dropped
  the examples' unused `detail` text and the `#/estimate…` forwarding, simplified plan reading
  and the start-up handshake (one heartbeat loop).
- **vehicle_gui's features (2026-12-04, owner; not its native window):** Compile
  (`vehicle compile queries`) and a Queries graph per property (`src/vehicle/query-graph.js`:
  and/or/query boxes, coloured by Marabou's answers, click for the query text), counterexamples as
  pictures with a Picture/Values choice (`src/vehicle/renderers.js`), New file. App code 4,020 →
  4,463 lines; whole folder 6,698 (vehicle_gui: 4,642).
- **Renamed to vehicle_web_gui (2026-12-04, owner):** folder, image, CLI, headers, environment
  variables; footer links trimmed; About's screenshot retaken (2400×1302: header, verdicts,
  counterexample, query graph). Version 2026.12.04.
- **Honest status (2026-12-04, owner):** the owner may not touch it again for a long time, so
  every claim must hold without maintenance. About says "Not actively maintained": tested with
  Vehicle 0.30.0 / Marabou 2.0.0; the daily build publishes only images that pass every tutorial
  example; a breaking release, or 60 days without a commit (GitHub pauses scheduled workflows;
  re-enable under Actions), leaves the last working image. Same in llms.txt and the README.
- **Query graph drawn sideways** (property left, queries stacked right; and/or as small pills), so
  it fits the pane at 375 px and long query lists scroll down. Screenshot 2400×1136.
- **Tested (Vehicle 0.30.0, Marabou 2.0.0, PyTorch 2.15.0):** 18 unit tests, smoke test 63 checks
  (68 on the training image), tutorial test (18 examples; 7 training rounds), browser checks at 1280 and 375 px
  (light and dark) with a folder, Train included.

- **Training (2026-12-04, owner: CPU now, GPU later):** image tag `train` (Dockerfile stage
  `train`: CPU PyTorch, `runner/train.py`, 2 GB on disk, about 380 MB to download). Train ▾ in the
  toolbar (only when `/status` says `train`): property, epochs, batch size, learning rate, logic
  (Vehicle or DL2). `train.py` runs the ONNX graph in PyTorch, lowers Vehicle's loss for the
  property (no label loss) and writes the weights back into the same graph. Then Networks ▾,
  Download, or save in the folder (`PUT /file` takes `.onnx` too). Get started has a Training
  box; the remove command is now one `docker image prune -a` by label. About has a Training
  section. Folder: 6,702 → 7,239 lines.
- **Networks ▾ and Training examples (2026-12-04, owner):** each trained network becomes a new
  version under Networks ▾ (`src/vehicle/networks.js`), chosen for Verify; the list keeps every
  version with its last result, to switch and compare. Train takes several properties (losses
  summed). Open has three Training examples with steps beside the results (tiny, two points,
  ACAS Xu 1_8 property 9): verify fails, weak training still fails, more training holds. CI runs
  their rounds (`tutorial_test.mjs … --training`). Folder 7,239 → 7,554 lines.

- **Site design (2026-12-09, owner):** every page links `site.css`: colour
  tokens (dark mode from the system, or a page's toggle via `body[data-theme]`), Inter, type
  scale, 4/8 px spacing, and the shared header, tabs, footer, panels, `.run-button` /
  `.secondary-button` and `.field` (36 px, 44 px on touch screens). Page CSS holds only its own
  rules (tools set denser text sizes). Inter is hosted (`fonts/`, Latin, upright and italic,
  OFL); accent sky blue (2026-12-09, owner: coral read like vwg's red "fails"): `--accent` #1d6fa5 (#6cb6e8 in dark mode), buttons `--accent-strong` #1d6fa5 in both modes (white text 5.4:1). Every page is minimal like the main page (owner, 2026-12-09): white background, no borders, shadows, dividing lines or grey areas (owner: the UI is minimal enough without them); `.card` and `.panel` are plain sections. Tabs are bold (owner, 2026-12-11). Links are blue, not underlined; underline on hover and keyboard focus (owner, 2026-12-10, option A; dark-mode blue vs body text is about 2:1, accepted). Only the code editor and code blocks keep a fill; inputs, tables and popovers keep borders. Main page (owner,
  2026-12-09): plain background, no photo (owner, 2026-12-11: background photos, denoising, grain and boxes were tried 2026-12-10/11 and removed; files are in git history before this); Dark mode checkbox (`theme.js`: system default, choice kept in localStorage `site-theme`), square photo, "Client-side web tools" in a sticky sidebar (no boxes or intro line, owner 2026-12-09)
  (below the intro on phones). Software projects (2026-12-16, owner): a second list in the main-page sidebar, text only; each links to `readme.html?repo=NAME`, which fetches github.com/ckessler2/NAME's README from raw.githubusercontent.com when opened (nothing from the repo is kept here), renders it with marked and DOMPurify, code coloured by highlight.js 11.12.0 (+ MATLAB; colours in `style_index.css`, light and dark) (all jsDelivr, SRI), points relative links and images back at GitHub, and retypes SVGs (GitHub serves them as text); header with ← Back and View on GitHub. First entry: SAIV_2025_Alsomitra, titled "SAIV 2025 Case Study" (owner). Photography (2026-12-09, owner) uses the same head and switch, photos in two columns (one on phones). Each page gets a square image top left (`.page-image`: on reading pages the photo spans the name and links, 136 px square; on phones 104 px wide, cropped portrait to the header height; in tool headers 112 px (88 on phones), left of the header spanning the bar and the tabs, where the logo is the title: inside the `h1` link, alt text = name, tagline "Name: a …"). FFPsim and vehicle_web_gui have `logo.png` (512 px, transparent) in their folders, also in the main-page sidebar, 70 px, on a white tile with a border like the header logos (owner, 2026-12-11), left of one short line, name in bold (owner, 2026-12-10: "FFPsim: Freely Falling Plate Simulator", "vehicle_web_gui: Browser neural network verification") (`.tool-image`; vwg's is copied into the image and checked by the smoke test); Dandidrone generator: `dandidrone-generator/logo.png`, its default shape with wider filaments, slate #5b6b80, transparent (2026-12-10), also in its page header. `vehicle_web_gui/site.css` is a copy (the image holds only that folder); a unit test
  keeps it and `fonts/` identical: after editing, run `cp site.css vehicle_web_gui/` (and
  `cp fonts/* vehicle_web_gui/fonts/`).

**Open, waiting on the owner:**
- the Alsomitra paper (reviewed and accepted, with the editor, 2026-12-12): once published, add its nondimensionalisation and values back to the Equations tab (commit 7a560f2);

- macOS (Apple Silicon) testing;
- contacting the Vehicle team (owner will do it);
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

**Backlog:** see `STATE.md`, which also has the security model, CI details, example timings and
hard-won facts.

**Key files:**

- `vehicle_web_gui/README.md`
- `vehicle_web_gui/runner/server.py`, `vehicle_web_gui/runner/vehicle-web-gui-verify`, `vehicle_web_gui/runner/Dockerfile`
- `vehicle_web_gui/runner/smoke_test.py`, `vehicle_web_gui/runner/tutorial_test.mjs`
- `vehicle_web_gui/src/vehicle/command.js` (`buildCommand`, `cliCommand`)
- `vehicle_web_gui/src/pages/vehicle-page.js`, `vehicle-method-page.js`, `verify-landing-page.js`
- `STATE.md`
- `LOG.md`
