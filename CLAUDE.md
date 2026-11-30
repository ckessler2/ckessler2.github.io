# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/.
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages.
Most work so far is on **easyNNV** (`robustness-calculator/`, see its README):

- **Estimate:** in-browser bounds on robust accuracy for ONNX models.
- **Verify:** an app in one Docker image (`robustness-calculator/runner/`, image
  `ghcr.io/ckessler2/easynnv-runner`, rebuilt daily by `.github/workflows/runner-image.yml`). It
  serves the page and runs Vehicle and Marabou, like JupyterLab. On github.io, Verify is a landing
  page with the quick start.

**People:** Colin Kessler (owner). Claude sessions work on branches named `claude/…`.

**Owner's preferences for easyNNV** (don't re-open these):

- **A thin wrapper:** as little code as possible.
- **Always the newest tools:** Vehicle, Marabou and the image are unpinned and rebuilt daily.
  Reproducibility comes from revision tags and run records.
- **Minimal UI with details on demand:** ⓘ popovers and disclosures. Keep the look; Method pages
  are structured, not collapsed.
- **Short names:** easyNNV, Estimate, Verify.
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
  - `cd robustness-calculator && npm test` (39 tests).
  - Serve: `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root.
  - Runner: `docker build --platform linux/amd64 -f runner/Dockerfile -t easynnv-runner:test .`,
    then `python3 runner/smoke_test.py easynnv-runner:test` (33 checks), then
    `node runner/check_parser.mjs <output>`.
- **Cloud sandbox notes:**
  - Start Docker with `(dockerd > /tmp/dockerd.log 2>&1 &)`.
  - pip inside `docker build` needs the proxy CA: re-tag a local `python:3.11-slim` with it added,
    and never change the real Dockerfile for this.
  - jsDelivr and unpkg are blocked: in Playwright, route them to `node_modules`.
  - Playwright is preinstalled; don't install it.
  - Vehicle sources for reference are under `/home/user/vehicle-lang/`; clone them if missing.

## Current state

**Settled (2026-11-30):**

- **Verify reworked into a self-contained app,** at the owner's request: one container serves the
  page (libraries bundled, works offline) and runs Vehicle and Marabou.
  - The user runs one command and opens the printed link (one-time key).
  - No more Connect runner, cross-site requests, browser permission prompts or shared-origin risk.
  - It stops when the tab closes.
- **On github.io,** Verify's first tab is a landing page ("Get started", Windows/Linux quick
  start); Estimate is unchanged.
- **Tested:**
  - smoke test, 39 checks;
  - parser check;
  - 39 unit tests;
  - browser tests of the app with all CDNs blocked: tiny example, Fashion-MNIST counterexample
    check, Estimate benchmark, MathJax, reload, no key, Stop, closing the tab;
  - the landing page at 1280 and 375 px.

**Open, waiting on the owner:**

- the design questions listed in `LOG.md` (2026-11-30);
- testing on Windows and macOS (only Linux and Chromium were tested here).

**Backlog:** see `STATE.md`, which also has the app's security model, CI details, example timings
and hard-won facts.

**Key files:**

- `robustness-calculator/README.md`
- `robustness-calculator/runner/server.py`
- `robustness-calculator/runner/Dockerfile`
- `robustness-calculator/src/vehicle/runner-client.js`
- `robustness-calculator/src/pages/vehicle-page.js`
- `robustness-calculator/src/pages/verify-landing-page.js`
- `STATE.md`
- `LOG.md`
