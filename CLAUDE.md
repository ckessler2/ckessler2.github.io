# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/.
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages.
Folders were renamed on 2026-12-02: `robustness-calculator/` is now `easyNNV/` and `plate-model/` is
now `FFPsim/`. The old folders hold only a redirect `index.html` each (keep them, so old links work).
**Estimate** (deprecated) moved out of easyNNV into its own folder `Estimate/` on 2026-12-02 (own
tabs Run | Method | Results, own copies of the shared helpers, its tests and `node_modules`; kept as
it was). easyNNV's About page links to it (old `#/estimate…` links no longer forward).
**FFPsim** (`FFPsim/`, a falling-plate simulator) shares easyNNV's look: the same header, tabs
(Simulator | Source code) and footer (Homepage · Source; all three footers dropped Issues, Cite
and licence links on 2026-12-04, owner).
Most work so far is on **easyNNV** (`easyNNV/`, see its README):

- **easyNNV** (formerly "Verify"): a web frontend for Vehicle, as an app in one Docker image
  (`easyNNV/runner/`, image `ghcr.io/ckessler2/easynnv-runner`, rebuilt daily by
  `.github/workflows/runner-image.yml`). It serves the page and runs Vehicle and Marabou, like
  JupyterLab. Marabou only (one image, 650 MB). Optional folder mount (`/work`) for opening and
  saving files; given a command, the image runs it instead (`easynnv-verify` for CI). The app
  and the site both have two tabs (Editor or Get started, then About) and the same header and
  browser-tab title. Get started has the start steps with two checkboxes (Use this folder, Open
  in browser); everything else is on the About page (route `verify-method`, with an "On this
  page" box). About is one file (`src/pages/vehicle-method-page.js`), identical in the app and on
  the site. No FAQ (owner).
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
  - `cd easyNNV && npm test` (18 tests, no dependencies).
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
  - Runner: `docker build --platform linux/amd64 --target marabou -f runner/Dockerfile -t
    easynnv-runner:test .`, then `python3 runner/smoke_test.py easynnv-runner:test` (61 checks),
    then `node runner/check_parser.mjs <events file>` (`EASYNNV_SMOKE_OUTPUT`), then
    `node runner/tutorial_test.mjs easynnv-runner:test` (every example, about 7 min, port 8765).
  - **Releasing a version:** the version and date live in `index.html` (JSON-LD
    `softwareVersion`, `dateModified`), `CITATION.cff` and `llms.txt`.
- **Cloud sandbox notes:**
  - Start Docker with `(dockerd > /tmp/dockerd.log 2>&1 &)`.
  - pip inside `docker build` needs the proxy CA: re-tag a local `python:3.11-slim` with it added,
    and never change the real Dockerfile for this.
  - jsDelivr and unpkg are blocked: in Playwright, route them to `Estimate/node_modules`
    (Estimate only; easyNNV loads no libraries).
  - Playwright is preinstalled; don't install it.
  - Vehicle sources for reference are under `/home/user/vehicle-lang/`; clone them if missing.

## Current state

**Settled (2026-12-03):**

- **easyNNV is a self-contained app:** one container serves the page (libraries bundled, works
  offline) and runs Vehicle and Marabou. The user runs one command and opens the printed link
  (one-time key). It stops when the tab closes. **Works on Windows**, Open in browser included
  (owner, 2026-12-03).
- **Simplified (2026-12-03, owner, after an adversarial review):** Marabou only. Removed:
  the α,β-CROWN and GPU images and adapter, the file-size charts ("Inside easyNNV") and the
  command builder (now two checkboxes). See STATE.md and
  git history if any is wanted back.
- **Added (2026-12-03):**
  - **your folder:** `-v "${PWD}:/work"` (and `--user` on Linux); Open lists its `.vcl` files,
    inputs offer its `.onnx`/`.idx` files, Save writes `.vcl` back (`/files`, `/file`);
  - **command-line mode:** `docker run … IMAGE easynnv-verify <vehicle verify args>`, exit code
    0/1/2 for CI; run records' repeat command uses it;
  - **pinned tags:** `vehicle-X.Y.Z` per Vehicle release, never overwritten;
  - **tutorial test** in CI: every example must give its recorded verdicts (`expect` in
    `src/vehicle/examples.js`);
  - **About:** "Why easyNNV" (Marabou has no pip wheels for Windows, Apple Silicon or Python
    3.12+; `vehicle_gui` 0.3.1 doesn't start with current Vehicle), Your folder, Scripts and CI.
- **Vehicle's JSON mode:** the app runs `vehicle --json verify --cache` and reads its events,
  plans (query counts only) and saved counterexamples (`src/vehicle/results.js`), with a
  progress bar.
- **SEO:** static `<h1>`, nav, meta description and Open Graph tags in `index.html`, with
  `screenshot.png`; `llms.txt` (here and at the site root), `robots.txt`, `sitemap.xml`. Version
  2026.12.03. Tagline (owner): "Web interface for Vehicle and verifiers, running in Docker".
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
- **Tested (Vehicle 0.30.0, Marabou 2.0.0):** 18 unit tests, smoke test 61 checks, parser check,
  tutorial test (15 examples), browser checks at 1280 and 375 px (light and dark) with a folder.

**Open, waiting on the owner:**

- a new name for easyNNV (Vehicle pun) and the image name;
- whether the tagline should drop "verifiers" now that it is Marabou only;
- macOS (Apple Silicon) testing;
- contacting the Vehicle team (owner will do it);
- the other design questions in `LOG.md`.

**Backlog:** see `STATE.md`, which also has the security model, CI details, example timings and
hard-won facts.

**Key files:**

- `easyNNV/README.md`
- `easyNNV/runner/server.py`, `easyNNV/runner/easynnv-verify`, `easyNNV/runner/Dockerfile`
- `easyNNV/runner/smoke_test.py`, `easyNNV/runner/tutorial_test.mjs`
- `easyNNV/src/vehicle/command.js` (`buildCommand`, `cliCommand`)
- `easyNNV/src/pages/vehicle-page.js`, `vehicle-method-page.js`, `verify-landing-page.js`
- `STATE.md`
- `LOG.md`
