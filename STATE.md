# easyNNV: detailed state

The current state of easyNNV (`easyNNV/`) in more detail than `CLAUDE.md` has room
for. Edit it in place; don't append to it. Last updated 2026-11-30 (the app redesign), on `main`.

## What it is

easyNNV is a static site in this folder (no build step; vanilla ES modules), served by GitHub
Pages at https://ckessler2.github.io/easyNNV/. It has two tools:

- **Estimate** (`#/estimate`, `-method`, `-results`): in-browser bounds on robust accuracy for an
  ONNX model.
  - Certifies with CROWN (`src/bounds/crown.js`, float64).
  - Attacks with PGD/APGD (`src/attack/`), re-checked in onnxruntime-web.
  - tf.js and onnxruntime come from jsDelivr (`src/lib/cdn.js`) and run in a worker.
  - Benchmarks are VNN-COMP sets (`src/spec/benchmark.js`).
- **easyNNV** (formerly Verify): one Docker image (`ghcr.io/ckessler2/easynnv-runner`, linux/amd64, Python 3.11)
  that serves the whole page and runs Vehicle and Marabou for it, like JupyterLab.
  - `docker run … -p 127.0.0.1:8765:8765 ghcr.io/ckessler2/easynnv-runner`. The app prints
    `http://127.0.0.1:8765/#/verify?token=<one-time key>`; the tab keeps the key.
  - The app marks `index.html` with `data-app="1"` and rewrites jsDelivr URLs to `/vendor/npm/…`.
    tf.js 4.22.0, onnxruntime-web 1.20.1 and MathJax 3.2.2 are bundled from `npm pack`; keep them
    in step with `src/lib/cdn.js` (the smoke test checks).
  - In the app there are no tabs: the editor (`src/pages/vehicle-page.js`), and Method via the
    status menu. On the public site the easyNNV tab is a landing page with a Windows/Linux quick
    start and a command builder (`src/pages/verify-landing-page.js`, "Get started"). Estimate is
    a separate tool, on the public site only.
  - Browser side: `src/vehicle/runner-client.js` (`IN_APP`, `START_COMMAND`, key, heartbeat,
    beacon, Stop easyNNV), `src/vehicle/output.js` (parses Vehicle's text output),
    `src/vehicle/examples.js`, `src/vehicle/counterexample.js`.
  - Lifetime: the app stops 10 s after the last tab closes (or on Stop easyNNV), 2 min after the
    last heartbeat, or 10 min after start if the link is never opened.
  - Developing the page against the app: add `-v "$PWD":/app/site:ro` (from
    `easyNNV/`).

## App security model (keep it intact)

- **Request checks (API: `/status`, `/verify`, `/shutdown`):**
  - Host must be `127.0.0.1:PORT` or `localhost:PORT` (defeats DNS rebinding).
  - Same origin only: Origin must be the app's own origin, or absent with
    `Sec-Fetch-Site: same-origin`. No CORS headers at all; preflights get 403.
  - Key: made at start with `secrets`, printed in the link's fragment; only its SHA-256 is kept.
  - `X-EasyNNV-Tab` header on every request.
  - Headers must not be repeated; chunked bodies are refused; JSON only; every error reply
    closes the connection.
  - Solvers only from `SOLVERS` (α,β-CROWN only if `/opt/abcrown/vehicle-abcrown` exists), and
    their options only from that solver's allowlist (`MARABOU_OPTIONS`, `ABCROWN_OPTIONS`), sent
    as one `--solver-args`.
- **Static files:** any other GET is a file under `/app/site` or `/app/vendor`, by file type, with
  path traversal checked and the Host checked (tested in the smoke test).
- **Limits:** 32 connections and a 20 s socket timeout.
- **Cleanup:** after every job the app kills the process group plus `kill(-1)` and wipes `/tmp`.
- **Container flags:** `--read-only --tmpfs /tmp --cap-drop=ALL no-new-privileges --memory
  --cpus=2 --pids-limit=256 -p 127.0.0.1:8765:8765`.
- **Smoke test:** 43 checks.

## CI (`.github/workflows/runner-image.yml`)

- Runs daily, on push to main (the path filter covers `easyNNV/**` except `.md`)
  and on pull requests.
- A matrix over the two variants (`--target marabou|abcrown`, `fail-fast: false`), one solver each. Builds with
  context `easyNNV/`, then:
  1. asserts the newest PyPI releases of vehicle-lang and maraboupy were installed (and, for
     abcrown, α,β-CROWN's newest commit; it reports the image size);
  2. runs the adapter unit tests, the smoke test (`smoke_test.py candidate VARIANT`) and the
     parser check (for each solver);
  3. fingerprints the image, which includes the site files.
- Publishes only on main, and only if the contents changed. Tags: `c-<hash>`, the revision
  `YYYY-MM-DD-<sha7>`, the date, and `latest`; the abcrown variant appends `-abcrown` to each.
- A failed scheduled build opens an issue per variant.
- The image build has a `vendor` stage (`node:22-slim`, `npm pack`). The smoke test needs
  `node` on the host to list the bundled libraries.

## Facts learned the hard way

- **Vehicle's output:**
  - Progress lines can end with `\r`, and colour codes can appear; `displayText()` handles both.
    That bug made Iris rows show as "unknown".
  - Vehicle has a stable machine-readable mode, `vehicle --json verify`, which streams events,
    and `vehicle --json list` lists declarations. Counterexample values are not in the JSON.
  - The cache's `.vcl-plan` format changes between releases. 0.30.0 renamed `queryMetaData` to
    `propertyPlan` and moved queries under `partitions`, each with its `queryAddress`; the
    server reads either. The smoke test's "plans are read" check and `check_parser.mjs` catch
    the next change.
- **Property keys (Vehicle 0.30):** per-element files are named `robust-3` (`-` between name and
  indices), while Vehicle prints `robust!3`; both list indices reversed. The page keys everything by
  the printed form (`addressKey`), and the server converts file names (`property_key`). The smoke
  test's `example/points.vcl` checks that events, plans and query files agree.
- **α,β-CROWN** (`runner/vehicle-abcrown`, the image's `abcrown` variant):
  - Vehicle 0.30 drives any non-Marabou solver by running `SOLVER QUERY --network NAME=FILE`
    (after `--name` and `--version`), reading sat/unsat/timeout and then `NAME real [SHAPE]`
    blocks. α,β-CROWN reads VNN-LIB 2.0 and writes that same block format.
  - Its VNN-LIB 2.0 parser (the `vnnlib` package) rejects Vehicle's `Real` (wants `real`), and it
    wants each tensor in the ONNX file's own shape with a batch dimension of 1 (ACAS Xu
    `[1, 1, 1, 5]`, MNIST `[1, 1, 28, 28]`); the adapter rewrites the query and maps
    counterexamples back. It repeats `sat` in its results file.
  - It needs `--config` even with every option on the command line.
  - Its default branching heuristic (kfsb) fails on a MatMul without a bias (our example
    network, Keras exports); the adapter reruns such a query with `--branching_method intercept`.
  - On small networks it is slower than Marabou: PyTorch starts for every query (a few seconds),
    and BaB on the CPU is slow; e.g. ACAS Xu 1_8 took 35 s (Marabou 5 s), and the trained 1_8
    network timed out on 2 of 4 properties at 360 s per query (Marabou: 18 s, all 4 hold).
  - `download.pytorch.org` and Debian's mirror are blocked in the cloud sandbox: build the
    abcrown target locally with `--build-arg TORCH_INDEX=https://pypi.org/simple` (a CUDA PyTorch,
    about 9 GB, which fills the sandbox's disk; prune the build cache afterwards), or test in CI.
- **The official GUI:** `vehicle-lang/vehicle-specification-editor` (PyQt6, `pip install
  vehicle-gui`) is the Vehicle team's own GUI. It uses the JSON events.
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

- **Tutorial specs Marabou can't run:** standard robustness (two network applications),
  Euclidean robustness (non-linear; Vehicle 0.29 crashes), `hyperrec/spec2.vcl` (doesn't
  compile) and Iris `property0` (it starts unticked).

## Backlog, roughly by priority

1. **The Vehicle team:** the owner may talk to them about positioning (the official no-install
   route for the tutorial?) or contributing the image. Wait for the owner's decision.
2. **Done:** `vehicle --json` events, plans and assignments. Still possible: `/declarations` via
   `vehicle --json list`.
3. **Real machines:** test Docker Desktop on Windows (PowerShell, WSL 2) and macOS, and Firefox
   and Safari as the app's browser. Only Linux Docker and Chromium were tested.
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
   - a screenshot of the app (done: top of the Method page);
   - per-field `aria-label`s on the ⓘ buttons;
   - names for Fashion-MNIST class indices in the counterexample check.
8. **Bigger, only when asked:**
   - Vehicle's language server in the editor;
   - Estimate as a first pass that sends only undecided queries to Marabou;
   - Train, with a before/after comparison.
