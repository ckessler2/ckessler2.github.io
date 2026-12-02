# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/.
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages.
Folders were renamed on 2026-12-02: `robustness-calculator/` is now `easyNNV/` and `plate-model/` is
now `FFPsim/`. The old folders hold only a redirect `index.html` each (keep them, so old links work).
**Estimate** (deprecated) moved out of easyNNV into its own folder `Estimate/` on 2026-12-02 (own
tabs Run | Method | Results, own copies of the shared helpers, its tests and `node_modules`; kept as
it was). easyNNV's old `#/estimate…` addresses forward there; easyNNV's About page links to it.
**FFPsim** (`FFPsim/`, a falling-plate simulator) shares easyNNV's look: the same header, tabs
(Simulator | Source code) and footer (Homepage · Source · Issues; no licence or citation yet).
Most work so far is on **easyNNV** (`easyNNV/`, see its README):

- **easyNNV** (formerly "Verify"): a web frontend for Vehicle, as an app in one Docker image
  (`easyNNV/runner/`, image `ghcr.io/ckessler2/easynnv-runner`, rebuilt daily by
  `.github/workflows/runner-image.yml`). It serves the page and runs Vehicle and Marabou, like
  JupyterLab. Three image versions from one Dockerfile and one page, one solver each: `marabou`
  (default, 650 MB), `abcrown` (α,β-CROWN on the CPU, about 3 GB; tags end in `-abcrown`) and
  `abcrown-gpu` (α,β-CROWN on an NVIDIA GPU with `--gpus all`, CPU fallback; `-abcrown-gpu`). The app and the site both have two tabs (Editor or Get started, then About)
  and the same header and browser-tab title. Get started has only the start steps with a command
  builder; features, troubleshooting, security, the screenshot, the collapsed FAQ and a link to
  Estimate are on the About page (route `verify-method`), which has an "On this page" box and, on
  the site only, "Inside easyNNV": file sizes as charts, read live from GitHub (`src/pages/about-size.js`).
- **Estimate (deprecated):** a separate tool in `Estimate/`: in-browser bounds on robust accuracy
  for ONNX models (`cd Estimate && npm install && npm test`, 36 tests).

**People:** Colin Kessler (owner). Claude sessions work on branches named `claude/…`.

**Owner's preferences for easyNNV** (don't re-open these):

- **A thin wrapper:** as little code as possible.
- **Always the newest tools:** Vehicle, Marabou and the image are unpinned and rebuilt daily.
  Reproducibility comes from revision tags and run records.
- **Minimal UI with details on demand:** ⓘ popovers and disclosures. Keep the look; Method pages
  are structured, not collapsed.
- **Names:** easyNNV is the Vehicle frontend, and may be renamed (a Vehicle pun). Estimate is
  separate, not part of easyNNV. Internal route keys stay `verify` and `verify-method`.
- **Text:** keep it short; secondary detail goes behind ⓘ.
- **Later, only when asked:** Train (property-driven training) and VNNLIB verifiers.
- **The app lives and dies with its tab:** beacon on close, heartbeat every 5 s, 120 s idle stop,
  Stop easyNNV button.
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
  - `cd easyNNV && npm test` (18 tests, no dependencies); `python3 runner/test_adapter.py` (17).
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
  - Runner: `docker build --platform linux/amd64 --target marabou -f runner/Dockerfile -t
    easynnv-runner:test .`, then `python3 runner/smoke_test.py easynnv-runner:test marabou` (52
    checks), then `node runner/check_parser.mjs <events file> Marabou` (`EASYNNV_SMOKE_OUTPUT`).
    The abcrown target: see STATE.md (it can't be built normally in the cloud sandbox; CI builds
    it; its smoke test has 55 checks).
  - The abcrown-gpu target can't be tested on a GPU here or in CI (no GPU): CI tests its CPU
    fallback; the owner tests it on a GPU.
  - **Releasing a version:** the version and date live in `index.html` (JSON-LD
    `softwareVersion`, `dateModified`), `CITATION.cff` and `llms.txt`.
- **Cloud sandbox notes:**
  - Start Docker with `(dockerd > /tmp/dockerd.log 2>&1 &)`.
  - pip inside `docker build` needs the proxy CA: re-tag a local `python:3.11-slim` with it added,
    and never change the real Dockerfile for this.
  - jsDelivr and unpkg are blocked: in Playwright, route them to `Estimate/node_modules`.
  - Playwright is preinstalled; don't install it.
  - Vehicle sources for reference are under `/home/user/vehicle-lang/`; clone them if missing.

## Current state

**Settled (2026-11-30):**

- **easyNNV is a self-contained app:** one container serves the page (libraries bundled, works
  offline) and runs Vehicle and Marabou. The user runs one command and opens the printed link
  (one-time key). It stops when the tab closes.
- **Renamed:** "Verify" is now easyNNV.
  - In the app the tabs are Editor | About, under the same header and tagline as the site.
  - On github.io the header says easyNNV, with tabs Get started | About (Estimate has its own site).
- **Vehicle's JSON mode:** the app runs `vehicle --json verify --cache` and reads its events,
  plans and saved counterexamples (`src/vehicle/results.js`; the server streams them: `vehicle`,
  `plan`, `queries`, `assignments` events).
  - Compile (`/compile`, `vehicle compile queries`) and a Queries view: each property's and/or
    tree of queries, coloured live, with each query's file.
  - A progress bar.
  - A Solver menu: backend (Marabou only; any VNN-LIB 2.0 solver could be added) and Marabou
    options, validated by the server.
- **SEO:** static `<h1>`, nav, meta description and Open Graph tags in `index.html`, with
  `screenshot.png` (also the link preview); 39–59-character titles for each tab; the subtitle sits in the header.
- **Syntax highlighting** in the editor: `src/vehicle/highlight.js`, drawn under a transparent
  textarea, using token classes from vehicle-lang/vscode-vehicle-syntax-highlighting (MIT).
- **Command builder:** the landing page's step 2 builds the command from memory, CPUs, port,
  version, an update check, sudo on Linux, and "Open in browser" (off by default: pipes Docker's
  output through a loop that opens the printed link; Windows' PowerShell form is untested). Settings are kept in localStorage.
- **Shorter text:**
  - easyNNV landing page: 824 → 291 words;
  - easyNNV Method page: 2163 → 862 words;
  - Estimate Method and Results pages: about 30% shorter.
- **α,β-CROWN (2026-11-30):** the alternative solver, alone in the `abcrown` image (no Marabou;
  owner's decision), through the adapter `runner/vehicle-abcrown` (rewrites queries and networks
  into what α,β-CROWN reads; see STATE.md). One web interface for both: the page picks the
  image's solver, and the Solver menu shows its options (the other is listed as "not in this
  version"). The landing page's Solver dropdown picks the image; choosing α,β-CROWN sets 8 GB
  and shows a note. A third image, `abcrown-gpu` (CUDA 12.6 PyTorch, for Pascal-era GPUs too; the server checks at start that PyTorch can use the GPU; the adapter uses the GPU
  when `/dev/nvidiactl` or `/dev/dxg` exists), was added at the owner's request; untested on a
  real GPU so far (waiting on the owner). Step 5 of the landing page gives the remove commands
  for the chosen image (`removeCommands`, `src/vehicle/command.js`).
  CI builds, tests and publishes the three images independently. Measured: same verdicts as Marabou
  on the examples, but slower on the tutorial's small networks (PyTorch starts per query).
- **Landing page (2026-11-30):** header tagline "Web interface for Vehicle and verifiers, running
  in Docker" (owner; easyNNV itself verifies nothing). The meta description, JSON-LD and
  `llms.txt` say "an open-source web interface for Vehicle and the neural network verifiers it
  uses (Marabou or α,β-CROWN), running in Docker"; the
  FAQ is one collapsed section, including how to free the disk space
  rendered from `index.html`'s schema.org JSON-LD (`src/app/site-data.js`); `screenshot.png` at the
  top of Method (site only); `llms.txt` (here and at the site root), `robots.txt`, `sitemap.xml`;
  version 2026.11.30. Quick facts were tried and removed (owner).
- **Tested (Vehicle 0.30.0):** smoke tests (48 Marabou, 51 α,β-CROWN), parser checks, 48 unit
  tests, 11 adapter tests, CI for both images, and browser checks at 1280, 375 and 320 px.

**Open, waiting on the owner:**

- a new name for easyNNV (Vehicle pun);
- the image name;
- Windows and macOS testing;
- the other design questions in `LOG.md`.

**Backlog:** see `STATE.md`, which also has the security model, CI details, example timings and
hard-won facts.

**Key files:**

- `easyNNV/README.md`
- `easyNNV/runner/server.py`
- `easyNNV/runner/Dockerfile`
- `easyNNV/src/vehicle/runner-client.js` (`buildCommand`)
- `easyNNV/src/app/router.js`
- `easyNNV/src/pages/vehicle-page.js`
- `easyNNV/src/pages/verify-landing-page.js`
- `STATE.md`
- `LOG.md`
