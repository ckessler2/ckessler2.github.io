# vehicle_web_gui: detailed state

The current state of vehicle_web_gui (`vehicle_web_gui/`) in more detail than `CLAUDE.md` has room
for. Edit it in place; don't append to it. Last updated 2026-12-03 (skeleton app: Marabou only, no browser libraries), on `main`.

## What it is

vehicle_web_gui (`vehicle_web_gui/`, formerly Verify) is a static page plus one Docker image
(`ghcr.io/ckessler2/vehicle-web-gui`, linux/amd64, Python 3.11) that serves the page and runs
Vehicle and Marabou for it, like JupyterLab. Estimate is a separate tool in `Estimate/`.

- `docker run … -p 127.0.0.1:8765:8765 ghcr.io/ckessler2/vehicle-web-gui`. The app prints
  `http://127.0.0.1:8765/#/verify?token=<one-time key>`; the tab keeps the key.
- The app marks `index.html` with `data-app="1"`. The page loads no libraries (plain
  JavaScript), so there is nothing to bundle.
- Tabs: Editor (`src/pages/vehicle-page.js`) and About in the app; Get started
  (`src/pages/verify-landing-page.js`: OS tabs, two checkboxes, Use this folder and Open in
  browser) and About on the site. About is one file, `src/pages/vehicle-method-page.js`.
- **Your folder (optional):** `-v "${PWD}:/work"` (plus `--user "$(id -u):$(id -g)"` on Linux).
  `/status` reports `folder`; `GET /files` lists `.vcl`/`.onnx`/`.idx` (4 levels, 2000 files,
  sorted, no hidden folders or links out), `GET /file?path=` reads one, `PUT /file?path=` saves a
  `.vcl` (5 MB). The page: Open lists the `.vcl` files and has Save; each input row has a
  "From your folder…" picker.
- **Command-line mode:** `server.py` execs its arguments if given any. `vehicle-web-gui-verify`
  (`runner/vehicle-web-gui-verify`) runs `vehicle --json verify` and exits 0/1/2 (all hold / one fails /
  error); plain `vehicle verify` exits 0 whatever the verdicts. Vehicle writes `spec.vclo` beside
  the specification, so the folder must be writable. `cliCommand()` in `src/vehicle/command.js`.
- Browser side: `src/vehicle/runner-client.js` (`IN_APP`, key, heartbeat, beacon, Stop vehicle_web_gui,
  folder calls), `src/vehicle/command.js` (commands), `src/vehicle/results.js` (JSON events),
  `src/vehicle/examples.js` (with each example's expected verdicts).
- Lifetime: the app stops 10 s after the last tab closes (or on Stop vehicle_web_gui), 2 min after the
  last heartbeat, or 10 min after start if the link is never opened.
- Developing the page against the app: add `-v "$PWD":/app/site:ro` (from `vehicle_web_gui/`).

## App security model (keep it intact)

- **Request checks (API: `/status`, `/verify`, `/files`, `/file`, `/shutdown`):**
  - Host must be `127.0.0.1:PORT` or `localhost:PORT` (defeats DNS rebinding).
  - Same origin only: Origin must be the app's own origin, or absent with
    `Sec-Fetch-Site: same-origin`. No CORS headers at all; preflights get 403.
  - Key: made at start with `secrets`, printed in the link's fragment; only its SHA-256 is kept.
  - `X-Vehicle-Web-Gui-Tab` header on every request.
  - Headers must not be repeated; chunked bodies are refused; JSON only; every error reply
    closes the connection.
  - Marabou only; its options only from `MARABOU_OPTIONS`, sent as one `--solver-args`.
  - Folder paths: no NUL, not absolute, resolved inside `/work`, allowed extension; saving only
    `.vcl`.
- **Static files:** any other GET is a file under `/app/site`, by file type, with
  path traversal checked and the Host checked (tested in the smoke test).
- **Limits:** 32 connections and a 20 s socket timeout.
- **Cleanup:** after every job the app kills the process group plus `kill(-1)` and wipes `/tmp`.
- **Container flags:** `--read-only --tmpfs /tmp --cap-drop=ALL no-new-privileges --memory
  --cpus=2 --pids-limit=256 -p 127.0.0.1:8765:8765`.
- **Smoke test:** 63 checks on the main image, 68 on the training image (folder, command-line and,
  in the training image, train-then-verify checks included).

## CI (`.github/workflows/runner-image.yml`)

- Runs daily, on push to main (the path filter covers `vehicle_web_gui/**` except `.md`)
  and on pull requests.
- Builds `--target marabou` with context `vehicle_web_gui/`, then:
  1. asserts the newest PyPI releases of vehicle-lang and maraboupy were installed;
  2. runs the smoke test, the parser check and the tutorial test (`runner/tutorial_test.mjs`:
     every example under Open, compared with its `expect`; about 7 minutes);
  3. fingerprints the image, which includes the site files.
- Publishes only on main, and only if the contents changed. Tags: the revision
  `YYYY-MM-DD-<sha7>`, the date, `latest`, `vehicle-X.Y.Z` only if that tag doesn't exist yet
  (never overwritten), and the content tag `c-<hash>` last.
- Then the training image (`--target train`, same layers from the build cache): its smoke test
  trains the tiny and the convolutional example and has Marabou prove the results, then
  `tutorial_test.mjs candidate-train --training` runs each Training example's rounds (train,
  then verify; about 3 min, mostly ACAS round 3). Published after the main image, so a training failure never holds that back. Tags: `train`,
  `<revision>-train`, `<date>-train`, `vehicle-X.Y.Z-train` (never overwritten), and `t-<hash>` last.
- A failed scheduled build opens an issue.

## Facts learned the hard way

- **Vehicle's output:**
  - Progress lines can end with `\r`, and colour codes can appear; `displayText()` handles both.
    That bug made Iris rows show as "unknown".
  - Vehicle has a stable machine-readable mode, `vehicle --json verify`, which streams events,
    and `vehicle --json list` lists declarations. Counterexample values are not in the JSON.
  - The cache's `.vcl-plan` format changes between releases. 0.30.0 renamed `queryMetaData` to
    `propertyPlan` and moved queries under `partitions`, each with its `queryAddress`; the
    server reads only the newer format, and only the number of queries and whether they are
    negated (counterexample or witness). The smoke test's "plans are read" check and `check_parser.mjs` catch
    the next change.
- **Property keys (Vehicle 0.30):** per-element files are named `robust-3` (`-` between name and
  indices), while Vehicle prints `robust!3`; both list indices reversed. The page keys everything by
  the printed form (`addressKey`), and the server converts file names (`property_key`). The smoke
  test's `example/points.vcl` checks that events, plans and query files agree.
- **α,β-CROWN** was a second solver (2026-11-30 to 12-03, in `abcrown` and `abcrown-gpu`
  images through an adapter) and was removed to keep vehicle_web_gui small. It gave Marabou's verdicts on
  the tutorial but was slower there (PyTorch starts per query). Its adapter and notes are in git
  history (commit before the 2026-12-03 simplification) if it is wanted again.
- **The official GUI:** `vehicle-lang/vehicle-specification-editor` (PyQt6, `pip install
  vehicle-gui`) is the Vehicle team's own GUI. Its release 0.3.1 imports `vehicle_lang.list`,
  which current Vehicle lacks, so it doesn't start (checked 2026-12-02).
- **maraboupy 2.0.0** (April 2024, still the latest) has wheels only for x86 Linux and Intel
  macOS, Python 3.8–3.11. That is why the image is amd64 on Python 3.11, and why Verify is
  useful at all: Marabou can't be pip-installed on Apple Silicon, Windows or Python 3.12+.
- **Tutorial files:** some files in the tutorial repo are symbolic links, and GitHub's raw URLs
  return a link's target path instead of the file. `examples.js` uses the real paths
  (`resources-by-dataset/…`), and a unit test guards this.
- **Memory:** the tutorial's 50-image Fashion-MNIST slices need about 7.7 GB, so the examples use
  the first 10 (`firstEntries()` cuts IDX files in the browser).
- **Timings with 2 CPUs:**

  | Example | Result | Time |
  |---|---|---|
  | Tiny network, ACAS Xu, Iris, wind | — | 1–3 s |
  | MNIST | — | 46 s |
  | Strong classification robustness | — | 5 s |
  | Fashion-MNIST, 10 images | — | 45 s |
  | Chapter 4 Fashion-MNIST, before training | 6 of 10 robust | about 2 min |
  | Chapter 4 Fashion-MNIST, after training | 8 of 10 robust | about 3 min |
  | ACAS Xu 1_8, before training | 1 of 4 hold | 6 s |
  | ACAS Xu 1_8, after training | 4 of 4 hold | 21 s |

- **Training (Vehicle 0.30.0):** `vehicle_lang.loss.pytorch` needs torch plus black, jaxtyping and
  wadler_lindig, and torch's own sympy, networkx, jinja2 (the Dockerfile lists them; `--no-deps`).
  Each compiled loss takes only the declarations it uses (pass more and it raises), and
  `@parameter(infer=True)` values must be passed. `j != label => …` compiles to a loss that is
  always 0 (the tutorial's training spec uses `>=` to avoid it). Only the logics VehicleLoss and
  DL2Loss exist in 0.30.0 (the tutorial's `qllAdditive` is newer). PyPI's torch carries CUDA;
  the CPU build comes from download.pytorch.org (files on download-r2.pytorch.org).
- **Training examples (2026-12-04):** ACAS Xu 1_8, upstream spec with its two `i != j =>` lines
  rewritten as `forall j . s_i <= s_j`: untrained, property 1 of 1, 3, 4, 9 holds. Training
  property 9 (lr 0.001, batch 32), one epoch per round from the last result: 1, then 3, then 4
  of 4 hold; 5+ epochs from the original: 4 of 4. Properties 3 and 4 alone give loss 0 (they use
  `not minimalScore`). Tiny and two-points: 5 epochs at lr 0.01 still fail; 20 hold. DL2 gives a
  NaN loss on ACAS and Fashion-MNIST (train.py stops and says so). Fashion-MNIST (10 images,
  ε 0.02) moves only 6 → 7 of 10 and each verify takes 1.5 min, so it is not an example.
- **Tutorial specs Marabou can't run:** standard robustness (two network applications),
  Euclidean robustness (non-linear; Vehicle 0.29 crashes), `hyperrec/spec2.vcl` (doesn't
  compile) and Iris `property0` (it starts unticked).

## Backlog, roughly by priority

1. **The Vehicle team:** the owner may talk to them about positioning (the official no-install
   route for the tutorial?) or contributing the image. Wait for the owner's decision.
2. **Done:** `vehicle --json` events, plans and assignments. Still possible: `/declarations` via
   `vehicle --json list`.
3. **Real machines:** Windows works, including Open in browser in PowerShell (owner,
   2026-12-03). Still to test: macOS (Apple Silicon emulates x86), Firefox and Safari, and the
   folder on Windows and Mac.
4. **Estimate credibility:**
   - cross-check CROWN bounds against auto_LiRPA numerically;
   - compare with published VNN-COMP verdicts point by point;
   - run the original VNNLIB files instead of reconstructed boxes;
   - treat ties as unsafe, as VNN-COMP does (`misclassified()` in `src/attack/run-points.js`
     uses `>`). This changes results, so rerun the benchmarks.
5. **Supply chain:** sign images (cosign keyless) and add build provenance.
6. **Maintenance:**
   - a keepalive for the scheduled workflow (GitHub disables schedules after 60 days without
     activity);
   - a plan for Python 3.11's end of life (October 2027).
7. **Smaller:**
   - a Codespaces route;
   - per-field `aria-label`s on the ⓘ buttons;
   - names for Fashion-MNIST class indices in the counterexample check.
8. **Bigger, only when asked:**
   - Vehicle's language server in the editor;
   - Train: a GPU image (see LOG.md, 2026-12-04), an ordinary loss on labels beside the
     property's, a before/after comparison.
