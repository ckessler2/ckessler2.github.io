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
  Jupyter pattern). Waiting on the owner's decision; no code changed.
