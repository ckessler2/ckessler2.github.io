# CLAUDE.md

## About

Colin Kessler's personal academic site, served by GitHub Pages at https://ckessler2.github.io/.
Everything is static HTML, CSS and JavaScript with no build step; `README.md` lists the pages.
Most work so far is on **easyNNV** (`robustness-calculator/`, see its README):

- **Estimate:** in-browser bounds on robust accuracy for ONNX models.
- **Verify:** a Vehicle `.vcl` editor that runs Vehicle and Marabou in a local Docker "runner"
  (`robustness-calculator/runner/`, image `ghcr.io/ckessler2/easynnv-runner`, rebuilt daily by
  `.github/workflows/runner-image.yml`).

**People:** Colin Kessler (owner). Claude sessions work on branches named `claude/…`.

**Owner's preferences for easyNNV** (don't re-open these):

- **A thin wrapper:** as little code as possible.
- **Always the newest tools:** Vehicle, Marabou and the image are unpinned and rebuilt daily.
  Reproducibility comes from revision tags and run records.
- **Minimal UI with details on demand:** ⓘ popovers and disclosures. Keep the look; Method pages
  are structured, not collapsed.
- **Short names:** easyNNV, Estimate, Verify.
- **Later, only when asked:** Train (property-driven training) and VNNLIB verifiers.
- **The runner lives and dies with the tab:** beacon on close, heartbeat every 5 s, 120 s idle
  stop, Disconnect button.
- **Accepted, documented security limits:**
  - a shared github.io origin, until easyNNV gets its own site;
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

**Settled (2026-11-19):**

- easyNNV Estimate and Verify are live on `main`.
- Verify has:
  - 14 Vehicle tutorial examples;
  - counterexample images checked in the browser;
  - run records with a repeat command;
  - a fallback where the runner serves the page itself at `http://127.0.0.1:8765/`.
- Estimate's wording and comparison claims were made defensible after an adversarial review.
- The image build checks newest releases and the output parser, tags each revision, and opens an
  issue when a scheduled build fails. The last build passed.

**Open (2026-11-30): rework Verify into a Docker app with its own interface, waiting on the
owner.**

- **Why:** the owner finds the "public page + open local port + Connect runner" design too janky
  to share.
- **Proposal:** make the page the runner serves (Jupyter-style: `docker run`, then open the
  printed link) the main way to use Verify.
- **Undecided:**
  - whether the github.io page stays as a landing page plus Estimate;
  - whether the runner still stops when the tab closes.

**Backlog:** see `STATE.md`, which also has the runner's security model, CI details, example
timings and hard-won facts.

**Key files:**

- `robustness-calculator/README.md`
- `robustness-calculator/src/pages/vehicle-page.js`
- `robustness-calculator/src/vehicle/runner-client.js`
- `robustness-calculator/runner/server.py`
- `STATE.md`
- `LOG.md`
