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

