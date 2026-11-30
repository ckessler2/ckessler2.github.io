# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/.
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages.
Most work so far is on **easyNNV** (`robustness-calculator/`, see its README):

- **easyNNV** (formerly "Verify"): a web frontend for Vehicle, as an app in one Docker image
  (`robustness-calculator/runner/`, image `ghcr.io/ckessler2/easynnv-runner`, rebuilt daily by
  `.github/workflows/runner-image.yml`). It serves the page and runs Vehicle and Marabou, like
  JupyterLab. The app has two tabs, Editor | Method. On github.io, easyNNV's landing page is only the start steps
  with a command builder; features, troubleshooting and security are on its Method page.
- **Estimate (deprecated):** a separate tool, only on github.io: in-browser bounds on robust accuracy for ONNX
  models.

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
  - `cd robustness-calculator && npm test` (43 tests).
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
  - Runner: `docker build --platform linux/amd64 -f runner/Dockerfile -t easynnv-runner:test .`,
    then `python3 runner/smoke_test.py easynnv-runner:test` (43 checks), then
    `node runner/check_parser.mjs <events file>` (`EASYNNV_SMOKE_OUTPUT`).
- **Cloud sandbox notes:**
  - Start Docker with `(dockerd > /tmp/dockerd.log 2>&1 &)`.
  - pip inside `docker build` needs the proxy CA: re-tag a local `python:3.11-slim` with it added,
    and never change the real Dockerfile for this.
  - jsDelivr and unpkg are blocked: in Playwright, route them to `node_modules`.
  - Playwright is preinstalled; don't install it.
  - Vehicle sources for reference are under `/home/user/vehicle-lang/`; clone them if missing.

## Current state

**Settled (2026-11-30):**

- **easyNNV is a self-contained app:** one container serves the page (libraries bundled, works
  offline) and runs Vehicle and Marabou. The user runs one command and opens the printed link
  (one-time key). It stops when the tab closes.
- **Renamed:** "Verify" is now easyNNV.
  - In the app the tabs are Editor | Method, under the same header and tagline as the site.
  - On github.io the header says easyNNV, with tabs Get started | Method | Estimate (deprecated); Estimate's
    pages (Run, Method, Results) show in a second row. The landing page's summary cards are gone.
- **Vehicle's JSON mode:** the app runs `vehicle --json verify --cache` and reads its events,
  plans and saved counterexamples (`src/vehicle/results.js`; the server streams them: `vehicle`,
  `plan`, `queries`, `assignments` events).
  - Compile (`/compile`, `vehicle compile queries`) and a Queries view: each property's and/or
    tree of queries, coloured live, with each query's file.
  - A progress bar.
  - A Solver menu: backend (Marabou only; any VNN-LIB 2.0 solver could be added) and Marabou
    options, validated by the server.
- **SEO:** static `<h1>`, nav, meta description and Open Graph tags in `index.html`, with
  `og-image.png`; 39–58-character titles for each tab; the subtitle sits in the header.
- **Syntax highlighting** in the editor: `src/vehicle/highlight.js`, drawn under a transparent
  textarea, using token classes from vehicle-lang/vscode-vehicle-syntax-highlighting (MIT).
- **Command builder:** the landing page's step 2 builds the command from memory, CPUs, port,
  version, an update check, and sudo on Linux. Settings are kept in localStorage.
- **Shorter text:**
  - easyNNV landing page: 824 → 291 words;
  - easyNNV Method page: 2163 → 862 words;
  - Estimate Method and Results pages: about 30% shorter.
- **Tested (Vehicle 0.30.0):** 43 smoke checks, the parser check, 43 unit tests, and browser checks of the app and
  site at 1280 and 375 px.

**Open, waiting on the owner:**

- a new name for easyNNV (Vehicle pun);
- the image name;
- Windows and macOS testing;
- the other design questions in `LOG.md`.

**Backlog:** see `STATE.md`, which also has the security model, CI details, example timings and
hard-won facts.

**Key files:**

- `robustness-calculator/README.md`
- `robustness-calculator/runner/server.py`
- `robustness-calculator/runner/Dockerfile`
- `robustness-calculator/src/vehicle/runner-client.js` (`buildCommand`)
- `robustness-calculator/src/app/router.js`
- `robustness-calculator/src/pages/vehicle-page.js`
- `robustness-calculator/src/pages/verify-landing-page.js`
- `STATE.md`
- `LOG.md`
