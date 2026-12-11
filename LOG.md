# LOG

Newest entry at the bottom. Entries before 2026-11-30 were reconstructed from git history.

## 2026-11-13 to 2026-11-17 (Colin)
- Built the robustness calculator: CROWN certification, benchmarks, Results tab. Renamed it to
  easyNNV and added a VehicleWrapper design tab.

## 2026-11-18 (Claude)
- Added the VehicleWrapper runner (`robustness-calculator/runner/`) and the daily image build.
  Hardened it after a security review, and documented the accepted limits.
- Redesigned the UI: slim header, a nav tab per tool, details on demand.
- Renamed the tools to **Estimate** and **Verify**, and added a Disconnect button.

## 2026-11-19 (Claude)
- Added the Vehicle tutorial examples. Fixed parsing of Vehicle output that ends lines with `\r`.
- Ran an adversarial review with five agents (precedents, audience, engineering, science, UX) and
  implemented the straightforward fixes:
  - the page served by the runner as a fallback;
  - counterexample images;
  - run records;
  - CI checks;
  - honest wording in Estimate;
  - a guard for one-output models;
  - LICENSE (MIT) and CITATION.cff.
- Wrote handover notes (moved to `STATE.md` on 2026-11-30).

## 2026-11-30 (Claude)
- Created `CLAUDE.md` and this `LOG.md` (the organisation's project rules). Moved
  `robustness-calculator/HANDOVER.md` into `STATE.md`, since separate handover files are not
  allowed.
- Discussed reworking Verify into a self-contained Docker app with a built-in web interface (the
  Jupyter pattern).
- **Decided by the owner:**
  - stop when the tab closes;
  - keep github.io as a landing page plus Estimate, with Windows and Linux quick starts;
  - keep `.md` files off the site.
- **Implemented:**
  - `runner/server.py`:
    - makes and prints a one-time key link;
    - same-origin only (no CORS);
    - serves the page with its libraries bundled from `/vendor`;
    - waits 10 min at start for the link to be opened;
    - reports its limits.
  - `runner/Dockerfile`: a `vendor` stage (`npm pack`).
  - `runner/smoke_test.py`: 39 checks.
  - `src/vehicle/runner-client.js`, `src/pages/vehicle-page.js`,
    `src/pages/vehicle-method-page.js` and `src/app/router.js` updated.
  - New `src/pages/verify-landing-page.js`.
  - `css/vehicle.css` updated.
  - README updated.
  - `_config.yml` excludes `.md` files from Pages; checked with a local Jekyll 3.10 build.
- **Open design questions:**
  - the image name;
  - Windows and macOS testing;
  - a screenshot on the landing page;
  - whether the app should keep running across reloads longer than 10 s.

## 2026-11-30, later (Claude)
- **Owner's requests:**
  - rename Verify to easyNNV, and treat Estimate as a separate tool;
  - no tabs in the app;
  - much shorter text;
  - settings in the landing page's step 2 to build the command.
- **Implemented:**
  - `src/app/router.js`: the app has no tabs; github.io has easyNNV and Estimate, easyNNV first.
  - `src/components/nav.js`.
  - `src/pages/verify-landing-page.js`: 824 → 291 words, ⓘ for detail, and a command builder (memory,
    CPUs, port, version, updates, sudo).
  - `src/vehicle/runner-client.js`: `buildCommand`.
  - `src/pages/vehicle-method-page.js`: rewritten, 2163 → 862 words.
  - `vehicle-page.js` strings, example details, and the server's start message.
  - By a sub-agent: Estimate's `method-page.js`, `results-page.js` and `check-page.js` about 30%
    shorter, with the easyNNV name removed from Estimate.
  - READMEs updated.
- **Proposed names** (not decided): Dashboard, Garage, Test Drive, Chauffeur, Carport.

## 2026-11-30, evening (Claude)
- **Owner's decisions:** keep the name easyNNV; the header title is easyNNV again; Estimate becomes a
  third tab (Get started | Method | Estimate) with its pages in a second row; the landing page's
  What/Needs/Where/Until cards are removed.
- **Implemented:**
  - `src/app/router.js` and `src/components/nav.js` (`renderTabs`).
  - `style.css`: `.subtabs-secondary`.
  - `verify-landing-page.js`: cards removed.
  - Syntax highlighting in the editor: new `src/vehicle/highlight.js`, ported from the Vehicle team's
    TextMate grammar (MIT, Wen Kokke) plus the standard-library names; an overlay `<pre>`, with
    `.vcl-*` colours for light and dark in `css/vehicle.css`.
  - `tests/highlight.test.js` (41 tests now).
- **Compared** with Vehicle's own GUI (vehicle-specification-editor). Its extra features: line numbers,
  inline error marks, the cursor position, New/Save, a Compile button with a query-graph view,
  browsing counterexamples one by one, plug-in renderers, a choice of verifier, and a progress bar.

## 2026-11-30, night (Claude)
- **Owner's requests:** a Compile button and queries viewer like Vehicle's GUI, a progress bar,
  backend options, the subtitle moved into the header, and SEO fixes (meta description, H1,
  nav, title length, Open Graph).
- **Server** (`runner/server.py`):
  - verify runs `vehicle --json verify --cache cache`;
  - streams JSON events, plans (watched as Vehicle writes them; reduced to and/or/query trees),
    query files and assignments (IDX in base64);
  - JSON errors on stderr become "Error: …" text;
  - new `POST /compile` (`vehicle compile queries -f MarabouQueries`);
  - `solverOptions` (workers, queryTimeout, snc, seed, tightening) → `--solver-args`, checked
    against an allowlist.
- **Page:**
  - `src/vehicle/results.js` (new) builds the rows, progress and query statuses from the events;
  - `vehicle-page.js`: Compile, the Solver menu, the progress bar, the Results | Queries switch
    and query files;
  - `runner-client.js` collects the new events and writes readable Full output lines.
- **Smoke test:** 42 checks. `check_parser.mjs` now checks `results.js` on the real events.
- **SEO:** `index.html` meta tags and a static header; `og-image.png` (an app screenshot, 1200×630);
  per-tab titles in `router.js`; the header H1 on the landing and Estimate Run pages.
- **Found:**
  - in JSON mode Vehicle prints no counterexample text; they are IDX files in
    `<property>-assignments/`;
  - plans can be about 6 MB per dataset element (MNIST), so the server sends only their structure;
  - Vehicle compiles every element before verifying, so the progress bar starts after that.
- **Not possible yet:** other backends. Vehicle's `vibecheck` isn't published, and no packaged
  solver speaks VNN-LIB 2.0. Adding α,β-CROWN etc. needs an adapter (`--name`, `--version`,
  sat/unsat output).

## 2026-11-30, late night (Claude)
- The daily image build failed on f296aaa: Vehicle 0.30.0 (released today) changed the cache's
  plan files (`propertyPlan`, queries under `partitions` with their own `queryAddress`). Plans
  came back empty, so the progress bar and Queries view would have been blank. The parser check
  stopped the image from being published; the live image stayed on 0.29.
- **Fixed:** `runner/server.py` reads both formats (query numbers from the addresses);
  `src/vehicle/results.js` keeps counterexample wording when a plan has no readable queries;
  `runner/smoke_test.py` checks the plans (43 checks).
- **Checked on 0.30.0:** smoke test, parser check, 43 unit tests; ACAS Xu 1_8 (7 queries, 1 of 4
  hold) and and/or/exists specs give the right trees. The CLI is otherwise unchanged.

## 2026-11-30, end of day (Claude)
- **Owner's requests:** drop the landing page's "Quick start" heading, move the Mac note off the
  landing page, and mark Estimate as deprecated.
- **Done:** `docs-layout.js` allows untitled sections (`toc` still names them; `css/docs.css`
  `.docs-section-untitled`); `verify-landing-page.js` has no heading or Mac note; the Mac line
  is in Method's "Using it" step 1 (`vehicle-method-page.js`); the tab and `index.html`'s static
  nav say "Estimate (deprecated)" (`router.js`). Tests and browser check at 1280/375 px pass.
- Later: the landing page hides its "On this page" box on phones (`css/docs.css`,
  `.docs-landing .docs-toc-inline`); the Method pages keep theirs.
- Later: removed the "On this page" contents box from every page (`docs-layout.js`, `css/docs.css`).
  The landing page is now only the start steps; its Features, Troubleshooting and Privacy
  sections moved to easyNNV's Method page (Features first, Troubleshooting after Reading the
  results, the privacy bullets at the top of Security). Proposed renaming Method (not decided).
- Later still:
  - the home page (`index.html`) calls easyNNV "a browser interface for neural network
    verification", without Estimate, and no longer calls the tools client-side;
  - landing steps: step 3 is "Open the generated link" (ⓘ explains the one-time key),
    "pick an example"
    removed; ⓘ notes that Linux needs only Docker Engine and that Windows can use Docker Engine
    inside WSL 2 instead of Docker Desktop;
  - the app has tabs Editor | Method and the site's tagline (`router.js`), replacing the back link.

## 2026-11-30, α,β-CROWN and the landing page (Claude)
- **Owner's decisions:** add α,β-CROWN as a heavier alternative to Marabou (Marabou stays the
  default), chosen in a dropdown before the command; one web interface for all solvers; two
  images (recommended over one 3 GB image for everyone).
- **α,β-CROWN:** `runner/Dockerfile` has targets `marabou` and `abcrown` (its newest commit in
  `/opt/abcrown` with CPU-only PyTorch); `runner/vehicle-abcrown` adapts it to Vehicle's VNN-LIB
  solver protocol (query rewriting to the ONNX shapes, `real`, a network copy with explicit
  padding and batch-flexible reshapes, fallbacks for its kfsb and patches defaults, results back
  in Vehicle's shapes); `server.py` offers only the solvers the image has, each with its own
  option allowlist; the page's Solver menu, run records and verdict text follow the solver; a
  solver timeout shows as ⏱. New tests: `runner/test_adapter.py`, `runner/example/conv.onnx`
  (`conv.vcl`), smoke checks per variant, `tests/command.test.js`, results tests. CI: a matrix
  over both variants; tags with `-abcrown`. Measured on the tutorial: same verdicts as Marabou,
  slower (ACAS Xu 35 s vs 5 s; MNIST 140 s vs 38 s); the trained ACAS network timed out on 2 of 4.
- **Landing page:** the new tagline; Quick facts; a terminal-style command block, settings in a
  panel, a primary Copy button with a "✓ Copied" state, first-start download times; a screenshot;
  Questions and answers; schema.org SoftwareApplication and FAQPage JSON-LD in `index.html`
  (read by `src/app/site-data.js`); `llms.txt`, `robots.txt`, `sitemap.xml`; CITATION.cff version
  2026.11.30; more room in the header; no overflow at 320 px.
- Later: **owner's decisions:** no Quick facts; the screenshot moves to the Method tab; the FAQ
  is collapsible; the α,β-CROWN image has no Marabou (one solver per image).
  - `runner/Dockerfile`: a shared `app` stage; `marabou` adds maraboupy, `abcrown` adds
    α,β-CROWN. `server.py` offers Marabou only if it is installed and defaults to the image's
    solver. The page picks the image's solver (`useAvailableSolver`) and lists the other as "not
    in this version". The smoke test runs every check with the image's solver (48 / 51 checks);
    CI checks each variant's own packages and parser output.
  - Landing page: Quick facts removed; FAQ as `<details>`; the dropdown is "Solver". Method page:
    the screenshot at the top (site only).
  - Suggested renaming Method to "Guide" (not decided).
- Later: the FAQ collapses as a whole; sudo starts unchecked (the saved settings key is now
  `easynnv-command-v2`, so old saved settings start fresh); a shorter header tagline; how to free
  the disk space (step 4's ⓘ, the FAQ, Method's Troubleshooting, `llms.txt`). The app's toolbar
  has one **Settings** menu (time limit, solver, its options) in place of the Solver and Time
  limit buttons; it fits the screen down to 320 px. GPU for α,β-CROWN: discussed, not built.
- Later: **owner's decisions:** a step 5 with the commands to remove easyNNV, per solver; build
  α,β-CROWN for NVIDIA GPUs as a third solver option (the owner will test it on a GPU).
  - `runner/Dockerfile`: `abcrown-src` (one fetch), installed by `runner/install-abcrown.sh` with
    CPU PyTorch (`abcrown`) or CUDA 12.8 PyTorch (`abcrown-gpu`, `--gpus all`).
  - `runner/vehicle-abcrown` uses `--device cuda` in the GPU image when the container has a GPU,
    else the CPU; `server.py` reports `gpu` and warns at start when the GPU image has none.
  - `src/vehicle/command.js`: tags per variant, `--gpus all`, `removeCommands` (image rm, then a
    prune of easyNNV's label only). Landing page: three solver options with notes, step 5.
  - Tests: 50 unit tests; smoke test variants marabou (49), abcrown (52) and abcrown-gpu on its
    CPU fallback (52, locally with a CUDA build of PyTorch); CI matrix of three, with a disk
    clean-up for the GPU build.

## 2026-12-01 (Claude)
- The owner is testing the GPU image on Windows 11 with a GTX 1080 Ti. Found: PyTorch's CUDA 12.8
  builds dropped Pascal (sm_61) and Volta GPUs, so that card could not have worked.
  - `runner/Dockerfile`: the GPU image now uses CUDA 12.6 PyTorch (GTX 900 to RTX 40 series; not
    RTX 50, which needs CUDA 12.8+). PyTorch plans to stop CUDA 12.6 builds at 2.15.
  - `runner/server.py` (`gpu_check`): at start, the GPU image asks PyTorch whether it can use the
    GPU (and whether this build supports its architecture); sets `EASYNNV_DEVICE` for the adapter,
    reports `gpu`, `gpuName`, `gpuNote` in /status, and warns at start when it falls back to the CPU.
  - Windows step 1: "Install and start Docker Desktop" (it must be running).
- Later: the Method tab is now **About** (owner), in the site and the app; page heading "About
  easyNNV"; the route key stays `verify-method`. Estimate's own Method tab is unchanged.
- Later: the owner's GTX 1080 Ti (sm_61) was refused by the GPU check, wrongly: CUDA code built for
  sm_60 runs on sm_61. `server.arch_supported` now applies CUDA's rule (same major, equal or
  higher minor; PTX on newer GPUs); tests in `runner/test_adapter.py` (14).
- Later: tagline "Web interface for Vehicle and verifiers, running in Docker" (owner: the old one
  suggested easyNNV verifies); the description in index.html, its JSON-LD and both llms.txt match.
- Later: the owner ran the GPU image on Linux (it needed NVIDIA's container toolkit first). GPU use
  was 10–30% with gaps: expected for the tutorial's small networks and per-query PyTorch starts.
  Added α,β-CROWN's **batch size** (`--batch_size`, default 64) to Settings and the server's
  allowlist. The GPU check now reports the GPU's memory, and Settings suggests a batch size from it
  (`src/vehicle/gpu.js`: 8 GB 2048, 11–12 GB 4096, 16 GB 8192, 24 GB 16384; scaled from
  α,β-CROWN's own configs, tuned on 24 GB GPUs), with a "Use" button. Tests: 51 unit tests.

## 2026-12-02 (Claude)
- **Renamed folders** (owner): `robustness-calculator/` → `easyNNV/`, `plate-model/` → `FFPsim/`
  (`git mv`). Every reference updated (site links, canonical and Open Graph URLs, JSON-LD,
  `llms.txt`, `sitemap.xml`, `_config.yml`, the image workflow's paths, READMEs, CLAUDE.md,
  STATE.md); this log's older entries keep the old names. The old paths keep a redirect page that
  preserves the `#/…` route. npm package name `easynnv`.
- **FFPsim restyled like easyNNV** (no behaviour changes): header "FFPsim" with the tagline
  "Simulator for two-dimensional quasi-steady falling plates", Sans serif / Dark mode toggles on
  the right, underlined tabs Simulator | Source code (simulator first), a footer (Homepage ·
  Source · Issues), page titles and a meta description; export file names start `ffpsim-`; the
  source page's code no longer widens the page on phones. Not added: Cite and a licence (the
  owner to decide; the MATLAB sources may not be only his).
- Tested: easyNNV 51 unit tests, 14 adapter tests, Marabou smoke test (49) from the new folder;
  browser checks of both tools and the redirects at 1280, 375 and 320 px.
- Later: a **bug review** as a workflow (5 area reviewers + 5 adversarial verifiers, read-only)
  found 33 issues (30 after merging). The owner approved fixing 1–13, 16 and 17:
  1. dataset properties never matched their plans/query files (`robust-3` vs `robust!3`): progress
     stuck at 0, chips grey; fixed in `server.py` (`property_key`) and `results.js` (`addressKey`
     reverses indices); new smoke example `runner/example/points.vcl` + `points.idx`;
  2. GPU note claimed a CPU fallback that `--gpus all` prevents; 3. rank-0 (scalar) counterexamples
     were "(unreadable)"; 4. a Mac tab (Docker Desktop, no sudo, no GPU option); 5. upload limit
     is now 200 MB of files per run (server allows the base64 size), and the page says so before
     uploading (`maxFilesMB` in /status); 6. CI pushes the content tag last; 7. the key is
     "valid until easyNNV stops", not "one-time"; 8. three failed heartbeats, not one, before
     "stopped"; 9. α,β-CROWN's early "timeout" is reported as undecided (`gave_up_early`);
     10. the adapter handles declarations Vehicle wraps over lines; 11. docs (FAQ, llms.txt,
     README, About) brought up to date; 12. "works offline" now excepts tutorial examples;
     13. datasets IDX only (picker and server); 16. output parsing cached and Full output keeps
     its scroll position; 17. parsed datasets cached.
  - Not done (owner's choice): items 14, 15, 18–30 (see the review in this log's session).
  - Tests: 53 unit, 17 adapter, smoke 52 (Marabou) and 55 (α,β-CROWN, local image); browser
    checks of the dataset example's Queries view and the landing page at 1280, 375, 320 px.
- Later (owner): **Estimate moved to its own folder `Estimate/`** (`git mv` of its pages, maths,
  components, tests, CSS, brief, `package-lock.json`; copies of 11 shared helpers; its own
  `index.html`, router (header "Estimate", tabs Run | Method | Results, footer) and README; its
  `node_modules`). easyNNV no longer has the Estimate tab; old `#/estimate…` links forward to
  `../Estimate/`; About ends with a short Estimate section. easyNNV's image bundles only
  onnxruntime-web now (TensorFlow.js and MathJax were Estimate's). Tests: easyNNV 17, Estimate 36.
- The **FAQ moved to About**; Get started is only the steps. The **browser-tab title** is the same
  in the app and on the site ("easyNNV: web interface for Vehicle and verifiers, in Docker"); the
  visible header already matched. **One image** (`screenshot.png`, 2400×1260, the current app
  with a counterexample open) serves the About page and link previews; `og-image.png` deleted.
- Later (owner): **About page.** New section "Inside easyNNV" (site only; `src/pages/about-size.js`):
  the easyNNV folder's sizes read live from GitHub's git tree API, as donuts by part and by kind
  of file, each part's subsections, and a tree of what each folder does; a short note if GitHub
  can't be reached. The **"On this page" box is back** (`docsPage({ toc: true })` in
  `src/components/docs-layout.js`; sidebar from 1100 px, inline below). The page is **24%
  shorter** (1,604 → 1,217 words): result subheads merged into one list, Solvers its own section
  (table of the three versions; timings and adapter detail behind ⓘ), Security condensed. It now
  names **α,β-CROWN and the GPU version** wherever it named only Marabou (subtitle, features,
  options, versions, new releases, `--gpus all`, GPU troubleshooting). Tests: 17 unit, 17 adapter,
  smoke 52; browser checks at 1280, 375, 320 px (light, dark, GitHub unreachable) and in the app.
- Later (owner): **ⓘ inside menus fixed:** only one popover could be open, so an ⓘ in Settings
  closed Settings. `src/components/ui.js` now keeps a stack: an ⓘ opens on top of its menu; a
  click outside or Esc closes the innermost first. **"Open in browser"** toggle in the command
  builder (off by default; `open`/`os` in `buildCommand`): Linux and Mac pipe Docker's output
  through `while read -r l; …` and run `xdg-open` (in the background) or `open` on the link line;
  Windows uses `ForEach-Object { …Start-Process… }` (untested: no PowerShell here). Tested with
  bash and dash and the real image (link opened; Ctrl+C still stops and removes the container).
  Tests: 18 unit, smoke 52; browser checks of Settings ⓘ and the toggle at 1280 and 375 px.
- Later (owner): **FAQ removed** (About section, `src/app/site-data.js`, and the FAQPage JSON-LD in
  `index.html`, which search engines want visible on the page). **About is identical in the app
  and on the site:** the site-only switches in `vehicle-method-page.js` are gone, so the app also
  shows the screenshot (now copied into the image; the server serves `.png`) and Inside easyNNV
  (read from GitHub; a note if offline). Checked: same text in both at 1280 and 375 px; smoke 52.
- Later (owner cropped `screenshot.png` to 2400×1013): its og:image height and the About image's
  width/height attributes now match.
- Later (owner): About's title and subtitle removed (the page opens with the screenshot); the
  header's "easyNNV" is now the <h1> on every page (`src/app/router.js`). Smoke 52.

## 2026-12-03

- Owner asked for the simplification proposed after the adversarial review, plus items 1, 2, 4,
  5 and 6 of its "missing" list. Owner reports easyNNV works on Windows.
- Removed: α,β-CROWN (CPU and GPU images, `runner/vehicle-abcrown`, `install-abcrown.sh`,
  `test_adapter.py`, `src/vehicle/gpu.js`), Compile and the Queries tree, "Inside easyNNV"
  (`src/pages/about-size.js`), the command builder (now Use this folder and Open in browser), and
  their CSS. CI builds one image, no matrix.
- Added: folder mount at `/work` (`/files`, `/file`, Save; `--user` on Linux); command-line mode
  (`server.py` execs its arguments; `runner/easynnv-verify` exits 0/1/2); `vehicle-X.Y.Z` tags;
  `runner/tutorial_test.mjs` in CI with `expect` verdicts in `examples.js`; About sections "Why
  easyNNV", "Your folder", "Scripts and CI"; run records repeat via `easynnv-verify`.
- Docs: README, both `llms.txt`, `index.html` JSON-LD, `CITATION.cff` (version 2026.12.03),
  CLAUDE.md, STATE.md.
- Tests: 16 unit, smoke 65, parser check, tutorial 15/15, browser checks at 1280 and 375 px
  (open, inputs and save with a mounted folder; Settings ⓘ).
- Later: owner confirms Windows works, Open in browser included. Size review: easyNNV has 55
  files, 9,091 lines without `.md` (code about 5,000: `src/` 3,983, `server.py` 894; CSS 3,002;
  tests and test data about 870). vehicle_gui 0.3.1 has about 4,500 lines of Python, no tests and
  no CSS (Qt draws it). Unused: `src/components/accordion.js` and `field.js`, and about 100 CSS
  classes, mostly in `style.css` and `css/docs.css`. The simplification removed a net 1,100 lines.
- Later (owner: "cut the dead code and onnx reader… aim for a skeleton version"): easyNNV went from
  about 9,100 to 6,200 lines without `.md` (46 files). Browser code 3,983 → 2,521 (editor page
  1,309 → 735), CSS 3,002 → 1,706, server 894 → 845.
  - Removed: unused modules (`accordion.js`, `field.js`, `file-input.js`, dead helpers), the ONNX
    reader (`src/onnx/`), counterexample pictures and the in-browser network check
    (`counterexample.js`, `src/lib/cdn.js`, the image's onnxruntime `vendor` stage and the server's
    `/vendor/` serving), syntax colours (`highlight.js`), the Marabou options menu (page and
    server; options now only via the command-line mode), the status menu (now a pill and Stop),
    the "changed since this run" bar, Copy/Download, "Go to line", the text parser's verdict
    reading (`output.js` now reads only warnings and errors), and about 1,300 lines of CSS.
  - Kept: examples, folder open/save and input pickers, inputs, properties, time limit, verdict
    rows with counterexample values, progress (a `<progress>` element), Full output, run records.
  - `screenshot.png` retaken from the new app (2400×1012). About, README, STATE.md, CLAUDE.md
    updated.
  - Tests: 14 unit, smoke 58, parser check, tutorial 15/15, browser checks at 1280 and 375 px
    (light and dark; open from folder, input picker, verify, counterexample), landing and About.

## 2026-12-03 (syntax colours back)

- Restored Vehicle syntax colours, now compact: `src/vehicle/highlight.js` (17 lines, token kinds
  from the Vehicle team's TextMate grammar), a `<pre>` under the transparent textarea, about 50
  lines of CSS (light and dark), and `tests/highlight.test.js`. Not loaded from a CDN: no library
  has a Vehicle grammar, and the app must work offline.
- Files: `src/pages/vehicle-page.js`, `css/vehicle.css`, README, CLAUDE.md.
- Tests: 15 unit; browser checks at 1280 and 375 px, light and dark (overlay aligned, scroll in
  step). Server unchanged, so no image rebuild.

## 2026-12-04 (smaller handshake and plans)

- Owner chose: drop the examples' unused `detail` text and the old `#/estimate…` forwarding (they
  now open Get started), keep the progress bar but simplify it, and simplify the start-up
  handshake. Kept: the toggles, "On this page", everything else.
- Plans: the server sends each property's query count and a "negated" flag (counterexample or
  witness) instead of a query tree; reads only Vehicle 0.30+ plans. Handshake: one heartbeat loop
  (first beat connects; lost after 3 failures in a row, about 15 s; wrong key at once), no
  separate retry loop; the page no longer sends unused `solver` fields.
- Files: `runner/server.py`, `runner/check_parser.mjs`, `src/vehicle/runner-client.js`,
  `results.js`, `examples.js`, `src/app/router.js`, `tests/results.test.js`, README, STATE.md,
  CLAUDE.md.
- Size (no `.md`, no binaries): 6,297 → 6,203 lines, 43 files.
- Tests: 15 unit, smoke 58, parser check, tutorial test, browser checks at 1280 and 375 px
  (folder, witness wording, reload keeps the key, wrong key, no key, app killed → Stopped in 13 s;
  public site pages).

## 2026-12-04 (vehicle_gui's features)

- Compared with vehicle_gui (4,642 lines of Python, no tests): owner asked for all its missing
  features except the native window.
- Added: **Compile** (server mode `compile`: `vehicle --json compile queries --format
  MarabouQueries`, `--declaration` per chosen property); plan events carry the query tree again
  and the server sends each query file's text (200 KB each, 20 MB in all; Vehicle also writes them
  during Verify). **Queries** (`src/vehicle/query-graph.js`): per property, an SVG graph of
  property → and/or → query boxes, coloured from QueryStart/QueryFinish (green supports the
  property, red breaks it), click or Enter for the text. **Pictures** (`src/vehicle/renderers.js`):
  2-D values, or 3-D with 1 or 3 channels, drawn grey (0–1) or red/blue (signed); a Picture/Values
  choice per variable. **New file** under Open.
- Files: `runner/server.py`, `smoke_test.py`, `check_parser.mjs`, `src/vehicle/runner-client.js`,
  `results.js`, `query-graph.js`, `renderers.js`, `src/pages/vehicle-page.js`,
  `vehicle-method-page.js`, `css/vehicle.css`, `tests/`, `index.html`, README, CLAUDE.md.
- Size: 6,203 → 6,698 lines (46 files); app code 4,020 → 4,463.
- Tests: 18 unit, smoke 61, parser check, tutorial 15/15, browser checks at 1280 and 375 px, light
  and dark (compile, graph, query text, colours after Verify, Fashion-MNIST picture, New file,
  public pages).

## 2026-12-04 (footers)

- Owner: removed Issues, Cite and MIT licence from the footers of easyNNV (app and site), Estimate
  and FFPsim; each now reads "By Colin Kessler (Homepage) · Source". The owner will suggest
  easyNNV for Vehicle's documentation. `LICENSE` and `CITATION.cff` stay in the repo.
- Files: `easyNNV/src/app/router.js`, `Estimate/src/app/router.js`, `FFPsim/src/app/router.js`.
- Tests: 18 unit; browser check of all four pages at 1280 and 375 px (no errors, no horizontal
  scroll). Server unchanged, so no image rebuild.
- Open: a new name, closer to `vehicle_gui` (options sent to the owner).

## 2026-12-04 (renamed to vehicle_web_gui)

- Owner chose the name **vehicle_web_gui** (after the Vehicle team's `vehicle_gui`; the owner will
  suggest it for Vehicle's documentation). Renamed everywhere: folder `easyNNV/` →
  `vehicle_web_gui/` (redirect left at `easyNNV/`; `robustness-calculator/` now points straight to
  the new folder), image `ghcr.io/ckessler2/vehicle-web-gui`, CLI `vehicle-web-gui-verify`, headers
  `X-Vehicle-Web-Gui-*`, environment variables `VEHICLE_WEB_GUI_*`, titles, SEO, citation, llms.txt,
  sitemap. Kept for old commands and run records: the workflow also publishes
  `ghcr.io/ckessler2/easynnv-runner` (with its own never-overwritten `vehicle-X.Y.Z` tags), and the
  image has `easynnv-verify` as an alias. Version 2026.12.04.
- Removed Estimate from vehicle_web_gui: the About section, README lines, a roadmap item, a code
  comment. Estimate itself is unchanged and still links to vehicle_web_gui.
- About's screenshot retaken from the app (2400×1302): header with the new name, toolbar with
  Compile, the tiny example verified, its counterexample and its query graph.
- Fixes found while checking: graph boxes widened (a 16-letter bold name overflowed) with the full
  name on hover; choosing a property or query keeps Queries open (the toggle event can arrive after
  a redraw).
- Tests: 18 unit, smoke 61, parser check, tutorial 15/15, the old CLI name (exit 1 as expected),
  browser checks at 1280 and 375 px (app: compile, graph, colours, pictures, New file, dark mode;
  site: all pages, both redirects keep the address, About's image).

## 2026-12-04 (About: an honest claim)

- About said "vehicle_web_gui is maintained against the newest Vehicle". Only the automatic part is
  guaranteed (daily rebuild with the newest Vehicle, published only if every tutorial example
  passes; so far only Vehicle 0.30.0 has been seen). Now it says that, and that a breaking release
  leaves the last working image in use until vehicle_web_gui is updated.
- Files: `vehicle_web_gui/src/pages/vehicle-method-page.js`. Tests: 18 unit; About checked at 1280
  and 375 px. Text only, so no image rebuild beyond CI's.

## 2026-12-04 (claims that hold unmaintained; sideways graph)

- Owner: claims must stay true if nobody touches the project again. About's "Why" now says "Not
  actively maintained", the tested versions (Vehicle 0.30.0, Marabou 2.0.0), that the daily build
  publishes only images that pass every tutorial example, and (behind ⓘ) that a breaking release
  or 60 days without a commit (GitHub pauses scheduled workflows in public repositories) leaves
  the last working image. vehicle_gui's status is dated ("in December 2026"). "Newest image" →
  "latest published image". Same facts in llms.txt; the README says how to re-enable the build.
- Query graph: drawn sideways, as the MNIST example (9 queries per property) overflowed the pane
  after four boxes. Width now depends on depth only (334 px for property → or → query); long
  lists scroll down (box max-height 480 px). Names over 14 characters are cut (full name on hover
  and in the property list).
- Screenshot retaken (2400×1154). Files: `vehicle-method-page.js`, `query-graph.js`,
  `css/vehicle.css`, `llms.txt`, `README.md`, `index.html`, `screenshot.png`, CLAUDE.md.
- Tests: 18 unit; app at 1280 and 375 px with the MNIST example and the and/or spec (no sideways
  scroll in the graph or the page, no errors); About at both widths. Server unchanged.

## 2026-12-04 (tagline)

- Owner: the tagline said "and verifiers", but the app runs Marabou only. Now "Web interface for
  Vehicle and Marabou, running in Docker"; browser-tab titles to match ("… Vehicle and Marabou, in
  Docker", "About vehicle_web_gui: Vehicle and Marabou in Docker"). "Other verifiers may be added
  later" in About and the README stays (it is true). Open question about the tagline closed.
- Files: `src/app/router.js`, `index.html`, `screenshot.png` (retaken, same 2400×1154), CLAUDE.md.
- Tests: 18 unit; all pages at 1280 and 375 px (no sideways scroll, no errors).

## 2026-12-04 (training on the CPU)

- Owner: build training on the CPU now, GPU later. Asked first how hard it would be (estimate
  ~650 lines, 3 new files; a button, not a tab) and about GPUs (another ~100 lines, but a 5–6 GB
  image, NVIDIA setup per OS, no GPU in CI, and PyTorch's CUDA builds keep dropping old cards).
- Built:
  - `runner/train.py` (new): runs each network's ONNX graph in PyTorch (common ops: Gemm,
    MatMul, Conv, Relu, Reshape, …) with its float initializers as weights, lowers Vehicle's loss
    for one property (`vehicle_lang.loss.pytorch`, logic Vehicle or DL2, Adam), and writes the
    weights back into the same graph, so Marabou reads it as before. Only the property's loss.
  - `runner/Dockerfile`: stage `train` (CPU PyTorch from download.pytorch.org, onnx, and what
    Vehicle's loss code imports; `--no-deps`). 2.0 GB on disk, about 380 MB to download.
  - `runner/server.py`: job mode `train` (settings checked), `train` and `trained` events,
    `/status` says `train`, versions list torch; `PUT /file` also saves `.onnx`.
  - Page: Train ▾ (only in the training image) with property, epochs, batch size, learning rate,
    logic; progress per epoch; then Use for Verify, Download, Save in your folder
    (`src/vehicle/train.js` new, `vehicle-page.js`, `runner-client.js`, `css/vehicle.css`).
  - `command.js`: `train` option (tag `train`, or `<tag>-train`); Get started has a Training box
    with the download size; the remove command is now one `docker image prune -a` by label
    (checked: removes every tag, nothing else).
  - Workflow: builds, smoke-tests and publishes the training image after the main one.
  - About: Training section; README, llms.txt, STATE.md (facts about Vehicle's loss API).
- Found: in Vehicle 0.30.0 `j != label => …` compiles to a loss that is always 0, so the chapter 4
  Fashion-MNIST spec trains nothing; the tutorial's own training spec (with `>=`) trains (loss
  1.57 → 0.64 in 2 epochs on 50 images, ~15 s per epoch). Documented under About › Training › Limits.
- Environment: allowed download.pytorch.org and download-r2.pytorch.org in "Website".
- Tests: 18 unit; smoke test 63 (main) and 68 (training: tiny and conv examples trained, then
  proved by Marabou); tutorial test; browser at 1280 and 375 px, light and dark: train, use,
  verify (2 of 2 hold), save to folder; main image shows no Train. Folder 6,702 → 7,239 lines.

## 2026-12-04 — Networks ▾ and Training examples

- Asked (owner): a window to pick between a network and its trained versions and compare their
  results; Training examples where a naive network fails, a trained one holds, and settings matter.
- Built:
  - `src/vehicle/networks.js` (new): Networks ▾ in the toolbar lists each network's versions
    (loaded, then each trained one with how it was trained and from what) and the last Verify
    result of each; the chosen version is what Verify and Train use. The results show which
    version ran once there is a choice. Replaces "Use for Verify": a trained network is added and
    chosen at once.
  - Train takes several properties (checkboxes; `train.py` sums their losses) and stops with a
    clear message on a NaN/Inf loss (DL2 does this on ACAS and Fashion-MNIST).
  - `examples.js`: group "Training (needs the training image)" with tiny, two points and ACAS Xu
    1_8 (property 9). Each has `steps` (shown above the results), its Train settings, and
    `rounds` checked by the new `tutorial_test.mjs IMAGE --training` (added to the workflow).
    ACAS uses the upstream spec with a `patch` that rewrites the two `i != j =>` lines Vehicle
    0.30.0 turns into a zero loss (a comment at the top says so).
  - `server.py`: serves `.idx` (the two-points example's dataset was a 404 in the app; the smoke
    test now fetches every example file). Train requests need at least one property.
  - About › Training, README, llms.txt, STATE.md (findings).
- Tests: 18 unit; smoke 63 / 68; tutorial test 18 of 18; `--training` 7 of 7 rounds; browser,
  tiny at 1280 px, ACAS and two points at 375 px (dark): verify, train, verify, switch back,
  results per version, no horizontal scroll, no page errors. Folder 7,239 → 7,554 lines.

## 2026-12-09 — Shared site design

- Asked (owner): a more coherent look across the main page, FFPsim, vehicle_web_gui and the
  Dandidrone generator, staying lightweight and phone-friendly. Advised against Carbon/Material
  as frameworks; borrowed their idea of a small token set instead.
- Built `site.css` (new, ~230 lines): tokens, dark mode from the system setting, card, header,
  footer, button, field and checkbox styles. Main page (`index.html`, `style_index.css`
  rewritten): photo no longer covers the name at 375 px, left-aligned text, accent-underlined
  links, Web tools dropdown replaced by three cards, publication items restyled, flat background
  (drops a 3.7 MB image). Dandidrone: shared header, footer, fields and buttons (coral, not
  blue), status colour by class so dark mode works, preview follows the theme.
- Checked at 1280 and 375 px, light and dark: no horizontal scroll, no page errors.

## 2026-12-09 — FFPsim and vehicle_web_gui on site.css

- Moved the two apps' shared rules (41 identical ones plus 5 near-identical: tokens, header, tabs,
  footer, panels, fields, buttons) into `site.css`; renamed their tokens to the shared names
  (`--surface`, `--surface-2`, `--size-body`, `--space-*`, …) in CSS and JS. Each app's
  `style.css` keeps its own rules and denser text sizes. FFPsim 838 → 520 lines,
  vehicle_web_gui `style.css` 687 → 392. Dandidrone now uses the apps' header and field markup.
- vehicle_web_gui keeps a copy (`vehicle_web_gui/site.css`, copied by the Dockerfile) because its
  build context is that folder; `tests/site-css.test.js` fails if the copy differs.
- Visible changes: coral link underlines in the apps, flat dark background (no gradient),
  `ui-monospace` for code, slightly roomier padding (4/8 px grid), buttons and fields 44 px on
  touch screens. Fixed FFPsim's export filename labels (squeezed into a narrow column).
- Checked: before/after screenshots of FFPsim (simulator, source), vehicle_web_gui (Get started,
  About, app with results) at 1280 light/dark and 375 px; no horizontal scroll, no page errors.
  npm test 19; smoke test 63 on the rebuilt image (serves site.css).

## 2026-12-09 — Web tools as a sidebar

- Asked (owner): Web tools as a sidebar on the main page. From 900 px wide, the page is two
  columns (text, then a 280 px sidebar that stays in view while scrolling); below that, Web tools
  sit between the intro and the publications. `index.html` (classes, `<aside>`),
  `style_index.css`. Checked at 1280 and 375 px, light and dark: no horizontal scroll.

## 2026-12-09 — Minimal main page, hosted Inter

- Owner chose the minimal look (D) without lines, and hosting Inter. Main page: no cards,
  borders or dividers, white background, sections separated by space; web tools keep light
  cards. `fonts/inter-latin(-italic).woff2` from @fontsource-variable/inter 5.3.1 (Latin subset,
  variable weight, ~50 KB each) with `OFL.txt`; `@font-face` in `site.css`. Before, Inter showed
  only where installed. `--accent-strong` #d93a3a behind white text (white on #ff6b6b was 2.8:1).
- vehicle_web_gui: copies of `site.css` and `fonts/`, Dockerfile copies `fonts`, server serves
  `.woff2`, sync test covers the fonts, smoke test fetches `/site.css` and the font (still 63).
- Checked: every page loads the font (200, FontFace loaded), 1280 and 375 px, no horizontal
  scroll, no page errors; npm test 19; smoke 63 on the rebuilt image.

## 2026-12-09: Sky-blue accent, dark mode switch on the main page

- Accent coral → sky blue in `site.css` (#1d6fa5; #6cb6e8 for links and tabs in dark mode). Coral clashed with vwg's red "fails"; dark-mode buttons now pass contrast too. FFPsim's plate marker keeps red (`--plot-marker`).
- Main page: "Dark mode" checkbox in the profile links; follows the system until ticked, remembered in localStorage.
- Deleted `figures/background.jpg` (unused). Retook `vehicle_web_gui/screenshot.png`.
- Checked: npm test 19, smoke test 63, browser 1280/375 light and dark on all pages (no scroll, no errors), switch both ways and after reload.

## 2026-12-09: Photography on site.css, square images, FFPsim logo

- Photography page rebuilt on `site.css` (`style_photography.css` 200 → 54 lines): main page's head, Dark mode switch, two-column grid (one on phones), lazy images; dropped Font Awesome and the Sora font. No more sideways scroll at 375 px.
- Shared head styles (`.profile`, `.page-image`, `.theme-check`, `.reading`) moved to `site.css`; switch script to `theme.js`.
- Main page photo square again. FFPsim header shows the owner's placeholder logo (`FFPsim/logo.png`, 224 px, 6 KB).
- Checked: npm test 19, smoke 63, browser 1280/375 light and dark (no scroll, no errors).

## 2026-12-09: New FFPsim logo, also on the main page

- Replaced `FFPsim/logo.png` with the owner's new drawing; the main page's FFPsim tool card shows it (48 px, `.tool-image`). Checked at 1280/375, light and dark.

## 2026-12-09: Every page minimal, like the main page

- `site.css`: white page, header and `.card` without box, `.panel` a light fill; `.reading` rule gone (now the default). FFPsim, vehicle_web_gui (app, Get started, About) and Dandidrone: cards, shadows and divider lines removed; groups, toolbar, editor, code blocks and contents box use the `--bg` fill. Inputs, tables, popovers and pictures keep borders.
- Retook `vehicle_web_gui/screenshot.png`. Main page pixel-identical.
- Checked: npm test 19, smoke 63, every view at 1280 (light, dark) and 375, no sideways scroll, no page errors.

## 2026-12-09: Logos for FFPsim and vehicle_web_gui; no grey areas

- Owner's final FFPsim logo and a new vehicle_web_gui logo (`vehicle_web_gui/logo.png`, in the Dockerfile and the smoke test) in their headers and on the main page's tool cards.
- Removed the remaining grey fills that divided areas: `.panel`, FFPsim's setup groups and headings and result chips, vwg's toolbar (columns realigned; sticky on phones with a white background), Get started's options row, the About contents box, example steps, Dandidrone's preview. Kept: editor, code blocks, buttons, callouts.
- Retook `vehicle_web_gui/screenshot.png`. Checked: npm test 19, smoke 63, every view at 1280 (light, dark) and 375, no sideways scroll, no page errors.
- Logos re-made keeping the owner's transparent backgrounds (were flattened onto white by mistake).

## 2026-12-09: Logos as titles

- Tool headers: the logo (112 px, 88 on phones) replaces the bold title inside the `h1` (alt text is the name); taglines read "FFPsim: a simulator …", "vehicle_web_gui: a web interface …". Static SEO header in `vehicle_web_gui/index.html` unchanged.
- Main page tool cards: logo full width above the text; text "Name: a …" for all three, no bold titles. Logos re-made at 512 px.
- Retook `vehicle_web_gui/screenshot.png`. Checked: npm test 19, smoke 63, every view at 1280 (light, dark) and 375, no sideways scroll, no page errors.
- Header logo now spans the header (title bar and tabs): 136 px, 104 on phones; the `h1` moved out of `.header-bar` into the header grid. Screenshot retaken. Checked: npm test 19, smoke 63, all views at 1280/375.
- Main page and photography: the photo spans the name and the links (136 px, 104 on phones), links stay beside it on phones.
- Phones: the profile photo is cropped portrait (104 px wide, header height) so it spans the name and links.
- Main page sidebar: no boxes around entries; heading "Client-side web tools"; dropped "Work in progress, all running in the browser."

## 2026-12-10: Smaller logos

- Sidebar logos up to 200 px wide (were the full 280 px column); header logos 112 px (88 on phones), were 136/104. Screenshot retaken. Checked: npm test 19, smoke 63, pages at 1280/375 without scroll or errors.
- Owner asked about coloured links instead of underlines: options given, nothing changed yet.
- Links sitewide: blue (`--accent`), no underline, underline on hover and focus (owner chose option A of three). vwg's link-style buttons (Stop) match. Checked: npm test 19, smoke 63, all views at 1280 (light, dark) and 375.
- FFPsim decluttered (owner approved the plan): one toolbar (Run, Auto-run, Cases ▾, Export ▾, status with ⓘ final state); "What is this?" moved to a new About tab; accordions removed: Plate and Starting state always shown, coefficients and solver under "More settings", plain HTML labels; results in one area with a Trajectory | Over time | 3D switch. New `src/components/menu.js`, `src/pages/about-page.js`; deleted `accordion.js`, `stats-panel.js`. Checked: npm test 19, all views at 1280 (light, dark) and 375, menus and ⓘ, no sideways scroll or page errors. 3D view now follows the theme (background and dashed path were hard-coded white and black).
- Merged the owner's CNAME commits from main (custom domain colinkessler.space); CLAUDE.md updated. The site's absolute links (sitemap, llms.txt, Open Graph, CITATION.cff) still say ckessler2.github.io.
- Full links now use colinkessler.space (owner): canonical and Open Graph tags, JSON-LD, sitemap, robots, both llms.txt, CITATION.cff, footers' Homepage links, redirect pages, and the smoke test's refused-origin check. Left alone: links to the GitHub repo and Estimate (deprecated). Checked: npm test 19, smoke 63.
- Added a root `package.json` (no dependencies; `dev`/`start` serve the site with Python on `$PORT` or 8000), excluded from the site in `_config.yml`, for browsercode.io, which runs npm install and npm run dev. Checked: both work locally; waiting on the owner's try in browsercode.
- browsercode's Python is WebAssembly and fails importing `http.server` (math domain error in `random`), so `dev`/`start` now run `serve.mjs`, a dependency-free Node static server (also kept off the site). Checked locally: pages, folder redirects, 404s, path escapes refused.
- Footers on all five pages: "Preview" after Source, linking https://browsercode.io/github/ckessler2/ckessler2.github.io (owner: shows the newest commit in seconds, Pages takes minutes); hover text explains it. Checked: npm test 19, smoke 63, every page at 1280 and 375 (no scroll, no errors).
- FFPsim, second pass (owner): original names back (Validation cases, Nondimensional parameters, Initial values, Aerodynamic coefficients, Solver settings, Export results, Debugging, Trajectory/Timewise plot, 3D animation); TeX field labels again, now with KaTeX 0.16.11 instead of MathJax (smaller, no flash; y-axis labels upright as before); all three result windows at once (3D on top, plots side by side, FoilSim-like); linked time (dot on the trajectory, line on the timewise plot, click either to move the animation). Axis-end ticks dropped when they would crowd. Checked: npm test 19, 1280 light/dark and 375, folds, menus, click-to-seek, no scroll or page errors.
- FFPsim, third pass (owner): four quadrants like FoilSim (3D animation, settings, more settings, graphs with a Trajectory/Timewise choice); every field visible, values fit (one field per row on phones); header tagline "Freely Falling Plate simulator"; About back to the owner's original two paragraphs. Checked: npm test 19, 1280 light/dark and 375, graph switch, click-to-seek, no scroll or page errors.
- FFPsim, fourth pass (owner, from a FoilSim screenshot): compact FoilSim-like frame, four boxed panels of one size (boxes back for FFPsim only); 3D view and graphs fill their panels; sliders for the 10 main settings (ranges: m′ 0.01–2, γ 0–1, I 0.001–0.1, eₓ ±0.5, velocities and ω ±5, θ ±π, x and y ±10), live re-runs while dragging, animation keeps its time across re-runs. Checked: npm test 19, 1280 light/dark and 375, slider drag, graph switch, click-to-seek, every value fits, no scroll or page errors.
- FFPsim, fifth pass (owner): both graphs side by side in the graphs box; box titles removed, shown over the box's top edge only on hover; 3D animation's Pause/Settings and time slider float over the view and show only on hover (always on touch screens). Timewise plot's y label dropped (the legend names the lines). Checked: npm test 19, 1280 light/dark and 375, every panel's content fits its box, click-to-seek, no scroll or page errors.
- FFPsim, sixth pass (owner): Solver, Δt and t_end share one row. Added an optional "FoilSim style" (header checkbox, off by default): `FFPsim/foilsim.css` restyles the same layout like NASA's FoilSim III (grey frame and panels, black 3D view, white graphs, Times text, blue labels, orange-red buttons; ignores dark mode). Open: keep it as an option, make it the default, or drop it (owner). Checked: npm test 19, 1280 and 375 in both styles, every panel fits, click-to-seek, no scroll or page errors.
- FFPsim, seventh pass (owner): FoilSim style is now the default (untick it for the site look). Animation path lines 2 px (was 1); parameter labels black; About ends with "layout and style … modelled after NASA's FoilSim" (link https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilsimua, from an earlier search; not opened, nasa.gov is blocked here). Graphs box shows one plot at a time, filling it, with a Trajectory/Timewise switch over its top edge on hover. Gap between nondimensional parameters and initial values; initial values labelled v(0), θ(0), x(0) …; on phones each slider sits under its label. Checked: npm test 19, 1280 (both styles) and 375, panels fit, switch, click-to-seek, no scroll or page errors.
- FFPsim, eighth pass (owner chose option 2 of three): the Timewise plot is now a 140 px strip under the 3D view (`renderStatePlot(…, { compact: true })`: no t label, legend over the top right, y ticks min/0/max), so it plays along with the animation; the Trajectory plot has the graphs box to itself; the plot switch is gone. Phones: 3D box 470 px high. Checked: npm test 19, 1280 (both styles) and 375, panels fit, click-to-seek on the strip, no scroll or page errors.
- FFPsim, ninth pass (owner): trajectory stays square. Timewise strip is black in FoilSim style (strip overrides the `--plot-*` colours; `getPlotTheme` now reads them from the plot's element) and has axis titles again (t below, y title turned on its side), 160 px high. New animation setting "Show x, y axes at the origin (fixed view)", on by default: two arrows at x = 0, y = 0, 8% of the path's span, only in the right-hand view. Checked: npm test 19, 1280 (both styles) and 375, panels fit, click-to-seek, no scroll or page errors.
- FFPsim, tenth pass (owner): origin arrows bigger (25% of the path's span, shafts at the path's line width, cone heads) and labelled x and y (italic serif sprites); the fixed view is framed to include them. e_x can't be negative: slider 0–0.5, number box min 0, and a negative value stops the run with "e_x must be 0 or more." Checked: npm test 19, 1280 (both styles) and 375, panels fit, no scroll or page errors.
- FFPsim, eleventh pass (owner): layout is now two columns of boxes that end level, not equal quadrants. Left: 3D animation (320 px), Timewise plot in its own box (168 px, black in FoilSim style), aerodynamic coefficients and solver (content height). Right: parameters and initial values (content height), then the Trajectory plot taking the rest (about 400 px, was 404 shared). Timewise legend centred. Phones: one column in reading order (`.q-col { display: contents }` plus `order`). Checked: npm test 19, 1280 (both styles) and 375, every box fits, click-to-seek, no scroll or page errors.
- FFPsim (owner): 3D animation box 320 → 448 px (+40%); the trajectory box fills the right column so both columns stay level, which makes it 400 → 528 px (+32%). A full +40% for both would need the 3D box at 480 px. Checked: npm test 19, 1280 (both styles) and 375, boxes fit, no scroll or page errors.
- FFPsim (owner): 3D box 480 px, so the trajectory box is now 560 px (both +40% on the earlier 320/400) with the columns level. FoilSim style: the trajectory box is black like the timewise box (shared rule; white text so the x/y readout shows), and Dark mode now works in it: `foilsim.css` keeps its colours in `--fs-*` variables, redefined for dark mode (dark frame, panels and fields, lighter blue links; red buttons and black plots unchanged). Checked: npm test 19, 1280 (FoilSim light and dark, site style) and 375 dark, boxes fit, no scroll or page errors.
- FFPsim (owner): 3D view defaults to "Follow plate" (the trajectory plot already shows the whole path; Fixed and Both stay in Settings, and the origin arrows still show in the fixed view). The animation's Settings panel sat under the floating Pause/Settings bar: it is now above it (z-index 10), with an "Animation settings" header that stays put while it scrolls and a × close button. Checked: npm test 19, 1280 light/dark and 375, open/close, no scroll or page errors.
- FFPsim (owner): FoilSim style's orange-red (#e2531f) replaced everywhere (buttons, current tab, box titles, time markers, v_y' line) by #ff2a45, Chromium's default slider blue #0075ff turned towards red (hue 212° → 352°, a little lighter). The toolbar (Run simulation, Auto-run, Validation cases, Export results, status, Debugging) now sits inside the frame as its top row, across both columns. Checked: npm test 19, 1280 (FoilSim light and dark, site style) and 375 dark, boxes fit, no scroll or page errors.
- FFPsim (owner): sliders (settings, time bar, animation settings) in the FoilSim red. One text size for the whole page: `--size-small` = `--size-body` = 1rem in FFPsim's `style.css` (was 0.79/0.89rem), inputs and buttons 16px in FoilSim style, plot tick labels at the page size (uPlot axis `font`; trajectory axes 48 px). Tabs moved into the header row after the tagline; logo 112 → 67 px (53 on phones). Solver column widened (2.1fr) so "RK4 (fixed step)" fits at 1280 px; it is cut at about 1000 px. Checked: npm test 19, 1280 (FoilSim light/dark, site style) and 375 dark, boxes fit, no scroll or page errors.
- FFPsim (owner): solver options named RK4 and RK45 (column back to 1.5fr); header tagline removed, footer now "Freely Falling Plate Simulator by Colin Kessler (Homepage) · Source · Preview"; Timewise plot box 168 → 235 px (+40%; the trajectory box grows to keep the columns level); "Reset view" button on both plot boxes (top right, on hover) redraws the plot after a drag-zoom. vehicle_web_gui: one text size too (`--size-small` = `--size-body` = 1rem, editor 1rem; headings and query-graph SVG labels unchanged). Checked: npm test 19; FFPsim 1280 (FoilSim light/dark, site style) and 375, zoom then reset; vwg site pages (Get started, About) at 1280 and 375, no scroll or page errors. Smoke test not run (Docker is not running here; CSS only).
- 2026-12-10, FFPsim and vehicle_web_gui (owner): the Trajectory plot zooms in x and y (drag a box; Reset view returns; ticks adapt to the zoomed range via `niceTicks` in `plot-utils.js`); a drag no longer counts as a click-to-seek on either plot. "Solver" label: could not reproduce the cut in Chromium at any width, style or font, so made it robust (label never wraps, its column sized to the text; on phones 3.6em, was 3em, which "Solver" filled exactly). vehicle_web_gui: header as FFPsim's (tabs in the bar beside a 67 px logo, no tagline), footer now "vehicle_web_gui: a web interface for Vehicle and Marabou, running in Docker, by Colin Kessler (Homepage) · Source · Preview". Checked: npm test 19; FFPsim 1280 (FoilSim light/dark, site style) and 375, zoom and reset; vwg Get started and About at 1280 and 375, no scroll or page errors. Smoke test not run (Docker not running here).
- 2026-12-10, main page and FFPsim (owner): trajectory zoom locked to squares (the dragged box is widened to equal x and y spans). Main page has a background photo again, one per mode: dark mode uses the owner's new night-sky Alps photo (`figures/background-dark.jpg`), light mode the old pink-cloud photo from git history (`figures/background-light.jpg`, 6192 px → 2000 px); both fill the first screen behind a light veil and fade into the page colour, so text stays readable. The light-mode choice is Claude's: owner to confirm or send another. Checked: npm test 19; main page 1280 and 375 light/dark, no scroll or page errors; FFPsim zoom and reset.
- 2026-12-10, main page (owner): background veil lighter (page colour at 10% at the top and 30% halfway, was 25% and 55%), so more of both photos shows; text still readable in light and dark. Checked: 1280 and 375, light and dark, no scroll or page errors.
- 2026-12-10, FFPsim, vehicle_web_gui and main page (owner): FFPsim box titles now sit on the box's top border on hover (boxes other than the 3D view no longer clip), so they no longer cover the first input. FFPsim and vwg headers: tabs aligned to the bottom of the logo (brand no longer spans two grid rows; checkboxes level with the tab text; on phones the checkboxes wrap above the tabs). FFPsim footer starts "FFPsim: ". Main-page sidebar: logos 100 px (was up to 200) left of one short line: "FFPsim: Freely Falling Plate Simulator", "vehicle_web_gui: Browser neural network verification" (Dandidrone's text unchanged, aligned with the others). Checked: npm test 19; FFPsim 1280 (both styles, dark) and 375, every box fits; vwg and main page 1280 and 375; no scroll or page errors.
- 2026-12-10, main page, FFPsim, Dandidrone (owner): Dandidrone generator logo (`dandidrone-generator/logo.png`: the generator's own shape, filament width 0.3 instead of 0.1 so it reads at small size, slate #5b6b80 on transparent), used in the sidebar and in the generator's header (logo left, as the other tools). Sidebar logos 100 → 70 px, tool names bold. FFPsim: Run simulation and Auto-run removed; every change re-runs (80 ms throttle, or 600 ms after typing stops while a run has diverged or hit the time limit); a "Reset to default (Alsomitra)" button appears only after a failed run. "Export results" → "Export result". Checked: npm test 19; FFPsim 1280 (both styles, dark) and 375, every box fits, diverged run (Δt 50) shows the button, reset restores the defaults and hides it; main page and Dandidrone at 1280 and 375; no scroll or page errors.
- 2026-12-11, main page (owner): new dark-mode photo (owner's night shot). Noise is faked instead of stored: the photo is denoised (`figures/tools/denoise.py`: median 3 + two bilateral passes, stars found and put back from the original) and saved at 2000×1333, 184 KB; a 256 px grain tile (`figures/grain.png`, 43 KB, `grain.py`) is drawn over it in dark mode. Owner asked for "lighten"; tested at 1:1 it only showed grain on the black mountains, not in the sky, so "screen" is used (also never darkens, so stars stay bright; lifts blacks by about 6/255); switching is one word in `style_index.css`. The chat attachment arrived downscaled (2000 px), so the full-res original still has to come by another route. Also fixed: the Dandidrone logo had an opaque white square inside its transparent padding (white in dark mode); alpha recovered. `figures/tools` excluded from the site. Checked: main page 1280 (1x, 2x) and 375 dark, 1280 light; no scroll or page errors.
- 2026-12-11, main page (owner): owner pushed the full-res night photo (6000×4000, 1.06 MB, commit 07792ce), kept as `figures/tools/background-dark-original.jpg` (off the site). `denoise.py` reworked for it: the full-res noise is coarse colour blotches, so it denoises a 2000 px copy, scales it back up and adds the original's detail only at edges; stars are found against the local noise level (so noise blotches and snow patches aren't taken for stars) and get a soft two-size glow added with "screen". Output: `background-dark.jpg` 6000×4000, 907 KB; `background-dark-small.jpg` 2400 px, 234 KB, used at ≤900 px. Grain raised (mean 9, spread 7, was 6/5; colour spread 3.5, was 2.5). Checked: main page 1280 (1x, 2x) and 375 dark, 1280 light; phones load the small copy; no scroll or page errors.
- 2026-12-11, main page (owner): rolled back the denoising, star glow and phone copy. `background-dark.jpg` is the owner's upload byte for byte (6000×4000, 1.06 MB, same as commit 07792ce); the grain layer stays (screen blend, the raised strength). Removed `figures/tools/denoise.py`, `background-dark-small.jpg` and the ≤900 px rule. Checked: main page 1280 (1x, 2x) and 375 dark, 1280 light; no scroll or page errors.
- 2026-12-11, main page (owner): grain stronger (mean 11, spread 9, colour 4; was 9/7/3.5) and now in light mode too: "screen" can only lighten, which barely shows on the bright light photo, so light mode uses the grain inverted (`figures/grain-light.png`, 43 KB) with "multiply", darkening by as much as dark mode lightens. Blend mode set per mode with `--home-grain-blend`. Checked: 1280 and 375, light and dark, both with the system setting and the page's toggle; right tile and blend in each; no scroll or page errors.
- 2026-12-11, main page (owner: text too hard to read over the photo): the header is now a solid full-width bar (surface colour, extended sideways with a box-shadow and clip-path, so the layout is unchanged), and the bio, tools and publications are boxes (surface colour, 10 px radius, shadow, 24 px padding, 16 on phones) on the page colour `--bg`; the veil is gone (the photo shows fully between the boxes and still fades into the page colour). Checked: 1280 and 375, light and dark (system and toggle); no scroll or page errors.
- 2026-12-11, main page (owner: "blank background is best"): removed the background photos, grain and boxes. Deleted `figures/background-light.jpg`, `background-dark.jpg`, `grain.png`, `grain-light.png` and `figures/tools/`; the `home-body` class, the background CSS and the `figures/tools` exclude are gone, and the page is back to its plain no-boxes layout (the sidebar's 70 px logos and bold names stay). The files remain in git history (e.g. commit 97edc2d). Checked: 1280 and 375, light and dark; no missing files, no scroll or page errors.
- 2026-12-11, FFPsim, vehicle_web_gui, Dandidrone (owner): tool logos sit in a box (padding, border, surface fill; `site.css`); FFPsim and vwg logos 67 → 76 px (60 on phones). FFPsim in FoilSim style: the header is a FoilSim panel (grey fill, 10 px frame border), lined up with the 1120 px frame. FFPsim in the site look keeps FoilSim's red (#ff2a45) for sliders, time bar, plot markers and the Reset button. Fixed a 2 px sideways scroll at 375 px in the site look (hidden box titles too wide; now ellipsis). Checked: npm test 19; FFPsim 1280 (FoilSim light/dark, site look) and 375, every box fits; vwg and Dandidrone 1280 and 375; no scroll or page errors. Smoke test not run (Docker not running here).
- 2026-12-11, FFPsim (owner): new α plot: C_L, C_D and l_CP/l (the model's signed centre-of-pressure arm) from the aerodynamic coefficients, three stacked plots against α (−π to π), a red line and dots at the plate's α (computed as in the model, atan2(v_y' − ω e_x, v_x')) following the animation; redrawn on every run. Layout: left = 3D view, timewise, α plot; right = settings, more settings, trajectory (about 430 px tall). Readability: 6-significant-figure number boxes (exact value kept until edited, shown on hover); timewise lines Okabe–Ito with dashes (FoilSim's v_y' no longer red, so red marks only time and actions); failed-run message dark red (#b00020, 4.9:1 on FoilSim grey; #ff8a96 in dark); focus ring (blue); 24 px slider handles on touch screens. Contrast of muted text checked (5.3:1 and 8.4:1), no change; vehicle_web_gui's buttons already use one blue, no change. Checked: npm test 19; FFPsim 1280 (FoilSim light/dark, site look) and 375, iPhone 13 touch; every box fits; no scroll or page errors. Smoke test not run (Docker not running here).
- 2026-12-11, FFPsim and site (owner): FFPsim's Sans serif box removed (the site look stays sans serif; FoilSim style stays serif). Tabs bold on every page (`site.css`, copied to vehicle_web_gui). α plot: C_L, C_D and l_CP/l now on one set of axes (shared y from −1 to 1.5 by default, legend above, solid/dashed/dotted lines), so it is larger. Fixed: plot frames were drawn with the last dashed line's pattern. Checked: npm test 19; FFPsim 1280 (FoilSim light/dark, site look) and 375; vwg and Dandidrone 1280 and 375; no scroll or page errors. Smoke test not run (Docker not running here).
- 2026-12-11, FFPsim (owner): Validation case "Andersen et al. 2005: fluttering plate (β = 1/14)" from the owner's paper (JFM 541, fig. 2a, tables 1 and 4): m' = 4ρsβ/(πρf) = 0.2456, I = I*/8 = 0.02057, e_x = 0; Li-form coefficients 2, 1, 0.08, 1.92, 2, 0.97, 9.5, 1.09, 1.1 (lift C_T sin2α, drag as the paper, CP fitted to the ideal-fluid torque with l_τ = 0); released from rest at 10°. Simulated vs measured (nondim, U = 13.1 cm/s, T = 0.0865 s): ⟨|v_x|⟩ 1.57 vs 1.51, ⟨v_y⟩ −0.66 vs −0.69, ⟨|ω|⟩ 0.83 vs 0.59, period 6.1 vs 7.4, sideways span 4.9 vs 5.9. The tumbling plate (β = 1/5) was tried and dropped: it tumbles irregularly with too little drift. Also: on phones Export and Debugging sit below the boxes (status stays by Reset; menus open on screen); FoilSim-style header panel removed. Checked: npm test 19; FFPsim 1280 (both styles) and 375, both cases; no scroll or page errors.
- 2026-12-11, FFPsim (owner): About names the Andersen et al. 2005 validation case (with its DOI). Timewise plot: θ wrapped to (−π, π], the sample after each wrap left out so no line crosses the plot (a tumbling run now keeps a ±4 scale, was −17 to 4). New Equations tab (Simulator | Equations | About | Source code) with two placeholder sections: Li et al.'s dimensional equations, and the nondimensionalisation (unpublished). Aerodynamic coefficients and solver merged into the settings box. Header capped at 1120 px, so its checkboxes end at the frame's right edge. Andersen matching left as future work (CLAUDE.md, Open). Checked: npm test 19; FFPsim 1280 (both styles) and 375, all four tabs, a tumbling run; no scroll or page errors.
- 2026-12-11, FFPsim (owner): 3D view starts with the 2D side-on lock on (cameras default to zenith 90°, was 65°); plate outline 1 → 2 px (wide-line segments, three.js LineSegments2, as plain WebGL lines are always 1 px); CoM icon inverted (black disc, white quarters and rim). Side-on, the plate shows only as its outline, small at the default follow zoom (0.2). Checked: npm test 19; FFPsim 1280 in both styles, lock box ticked on load; no page errors.
- 2026-12-11, FFPsim (owner): follow zoom 0.2 → 1 (plate 5× larger); plate outline 2 → 1.25 px; plot frames as thick as uPlot's ticks (2 CSS px, was 1 device px). Export result ▾ has "Export graphs .svg" and ".png": Timewise, α and Trajectory stacked in one picture, drawn as vector shapes from each plot's current view (zoom kept), white background, Okabe–Ito colours and dashes, no time markers; PNG at 2× via the SVG. Fixed: on phones "Source code" scrolled out of the tab row (four bold tabs); the tabs now wrap. Checked: npm test 19; both downloads open; FFPsim 1280 and 375; no scroll or page errors.
- 2026-12-11, FFPsim (owner): plate outline sienna in the site look (#a0461d; #f2a65a in dark mode), so it stands out from the path; FoilSim style keeps white. Trajectory plot: equal x and y spans that end on ticks (round step 1/2/5 × 10ⁿ, at most 7 intervals; the shorter axis widened by whole steps), replacing the multiples-of-5 rule whose ends could fall between ticks. α plot and graph export: ℓ_CP/ℓ (\\ell), was l_CP/l. Checked: npm test 19; FFPsim 1280 site look light/dark, default and Andersen cases; no page errors.
- 2026-12-11, FFPsim (owner): plate outline 1.25 → 1.5 px (+20%). Checked: page loads, no errors.
- 2026-12-11, FFPsim (owner): plate outline 1.5 → 3 px. On phones (≤640 px) the Source code tab is hidden in the header and shown at the bottom of every page, above the footer (`.bottom-tabs`), so the other three tabs fit on one line. Checked: npm test 19; 1280 and 375, tab works from the bottom; no scroll or page errors.
- 2026-12-11, FFPsim and vehicle_web_gui (owner): the header logo is as tall as the whole header in every layout: at least 76 px (60 on phones), and as tall as the tabs and checkboxes when they wrap (a ResizeObserver in each router sets `--logo-size`). At 340 px FFPsim's logo reaches about 130 px, as its checkboxes wrap too. Main page: the tool logos get the same box as the header logos (border, padding, surface fill). Checked: npm test 19; both tools at 1280, 640, 375 and 340 px, logo top and bottom level with the header; main page 1280 light/dark and 375; no scroll or page errors.
