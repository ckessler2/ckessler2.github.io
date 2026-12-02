# Estimate and easyNNV

This folder holds two separate tools that share one page:

- **Estimate**: quick robustness bounds for ONNX networks, computed entirely
  in the browser, with no setup. Described below.
- **easyNNV**: a web frontend for verifying
  [Vehicle](https://vehicle-lang.readthedocs.io/) specifications, in Docker.
  See [below](#easynnv).

On the public site the header says easyNNV, with tabs Get started, About and
Estimate (deprecated); Estimate's own pages (Run, Method, Results) show in a second row.
The easyNNV app itself has two tabs, Editor and About. Older links (`#/check`, `#/method`,
`#/results`, `#/rapid…`, `#/vehicle…`) still work.

## Estimate

A static, client-side tool, separate from easyNNV, that checks the robustness of ONNX networks: ε-ball
robustness of classifiers, and published-style regression properties (an
input box and an unsafe condition on the outputs). For each point or property
it either **certifies** it with CROWN (a bound propagation method), finds a
**counterexample** with a gradient attack (PGD with the APGD step schedule),
or reports **unknown**. Results are reported as a range: certified share ≤
exact value ≤ share without a counterexample. On the built-in VNN-COMP
benchmarks (35 settings, chosen among those whose operators the tool
supports), the range contains the published result in every setting and
equals it in 23 (a comparison of aggregate ranges, not of individual points). Nothing is
uploaded and nothing needs installing. The
original plan is in `robustness_checker_brief.md`; Estimate's **Method** tab
documents the method in full.

Neither half is complete. "Certified" means the CROWN bounds show that no
input in the box changes the answer, in real arithmetic on the float64
network (as in VNN-COMP), with a float32 safety margin; it is not a
floating-point-sound proof. Certification has no branch and bound, so it
fails at larger ε, and the attack can miss counterexamples (a counterexample,
when found, is a concrete input re-checked with onnxruntime). Only a complete
verifier decides every point; for that, use easyNNV.

Regression around points comes in two attack-only modes: standard robustness
(outputs move by at most δ within ε) and Lipschitz robustness (output change
≤ L × input change), following
[Casadio et al., CAV 2022](https://doi.org/10.1007/978-3-031-13185-1_11).
They can show a violation but never certify, so passing points are reported
as "no violation found".

## Using it

1. Choose the robustness type.
2. Pick a built-in benchmark and press **Load benchmark**, or choose your own
   model (`.onnx`) and either a CSV of points (classification: one row per
   point, the input features, then the class label) or one or more VNNLIB
   property files (regression: output constraints).
3. For points, set ε (the L∞ radius). Press **Run**.

ε is in the model's own input units, so if the model normalises its inputs
outside the ONNX file, ε (and the points) must be normalised too.

Classification needs a model with at least two outputs (one logit per class)
and CSV labels below the number of outputs; otherwise **Run** is blocked with
a message (a single-output model always predicts class 0).

**Advanced** holds:

- the certification switch;
- the per-point ε range (certified up to / broken from);
- input clipping (for example [0, 1] for images);
- seed, restarts R, steps K and self-test samples (defaults: 10 / 50 / 20 for
  points, 400 / 200 / 100 for regression properties), step schedule and
  tf.js backend (WebGL by default; CPU for bit-for-bit reproducible attacks);
- (input splitting for regression properties with at most 4 varying inputs is
  automatic).

## Built-in benchmarks

Published VNN-COMP instances (32 benchmarks, 35 settings), fetched on demand
from the competition repositories (pinned commits) and shown next to their
published verdicts. None of the files are hosted here.

Classification (ε-balls around images):

| Benchmark | Network | Points | ε |
|---|---|---|---|
| VNN-COMP 2022 `mnist_fc` | 784 → 6, 4 or 2 × 256 ReLU → 10 | 15 MNIST images | 0.03, 0.05 |
| VNN-COMP 2025 `cora_2024` | 7 × 250 ReLU (models `set`, `point`, `trades`) for MNIST, SVHN, CIFAR-10 | 20 images each | 0.1 (MNIST, SVHN), 2/255 (CIFAR-10) |
| VNN-COMP 2025 `malbeware` | linear, 64 × 64 → 25 malware families | 14–19 images per ε | 1/255, 2/255, 3/255 |

Regression (input box ⇒ output conditions, as VNNLIB properties):

| Benchmark | Network | Properties |
|---|---|---|
| VNN-COMP 2025 `collins_rul_cnn_2022` | 3 CNNs predicting remaining useful life; 2–16 perturbed readings | 48, as 12 settings of 4 |
| VNN-COMP 2025 `nn4sys` learned index | 2 fully connected networks (key → position) | 12 (the 6 properties per network with ≤ 1,000 key ranges) |
| VNN-COMP 2022 `reach_prob_density` | fully connected dynamics models (gcas, robot, vdp) | 36 |

**Where the images come from:** they are recovered from the property files.
Each box is clip(x ± ε, 0, 1). The 2022 pixels are snapped to k/255; the 2025
images are the box centres.

**Where the verdicts come from:** they are in `src/spec/benchmark.js`, as
published by the competitions' complete verifiers:

- *robust* (unsat), *not robust* (sat) or *undecided* (every verifier timed
  out);
- where verifiers disagreed the instance is recorded as not robust, because a
  counterexample was submitted and the opposing claims were penalised.

Sources: [2022 results](https://github.com/VNN-COMP/vnncomp2022_results)
(also Table 27 of the [2022 report](https://arxiv.org/abs/2212.10376));
[2025 results](https://github.com/VNN-COMP/vnncomp2025_results)
([2025 report](https://arxiv.org/abs/2512.19007)).

## Validation

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 39/39 pass |
| Classification benchmarks, default settings: 320 images in 18 settings (`node tests/benchmarks/crown.js --tasks=classification`) | No contradiction with published verdicts (no certified image is published non-robust and no counterexample is for a published-robust one; a soundness sanity check, not a measure of accuracy). Certified 99/142 published-robust images; counterexamples for 145/150 published-non-robust images. The range contains the published robust accuracy in all 18 settings and equals it (or the published range) in 10. |
| Regression benchmarks, default settings: 96 properties in 17 settings (`node tests/benchmarks/crown.js --tasks=properties`) | No contradiction with published verdicts. Certified 45/64 published-safe properties; counterexamples for 29/32 published-unsafe ones. The range contains the published value in all 17 settings and equals it in 13. |
| Small 2-input network vs exact branch and bound (`tests/exact-toy.test.js`, `tests/crown.test.js`) | The attack finds every non-robust point. The breaking ε is never below the exact value and at most 0.7% above it. CROWN certifies 134/142 robust (point, ε) pairs and never a non-robust one. |
| Translation vs onnxruntime-web | Within 2·10⁻⁵ relative on all 45 ACAS Xu networks and 6·10⁻⁶ on the Collins CNNs. The CROWN layer chain matches onnxruntime on the benchmark networks (including convolutions) and ACAS Xu. |

"Equals" compares the aggregate range with the published one, not
individual verdicts. The benchmarks were chosen among those whose operators
the tool supports (fully connected and convolutional ReLU networks) and that
fit in a browser: the two malbeware CNNs and the six largest nn4sys
properties were left out, and other VNN-COMP benchmarks (many with pooling,
residual connections or other activations) were not added, so results on
other networks may be worse.

The per-benchmark tables are on Estimate's **Results** tab (`src/pages/results-page.js`).

Further scripts in `tests/benchmarks/`:

- `attack-variants.js` compares attack variants;
- `triage.js` compares PGD signals against a gradient-free Square Attack.

Both download what they need into `.bench-cache/` (git-ignored), except
`attack-variants.js`, which takes local data directories.

## Running it locally

There is no build step. The site loads tf.js, onnxruntime-web and MathJax
from jsDelivr, with pinned versions in `src/lib/cdn.js`. Serve the repository
root over HTTP:

```sh
python3 -m http.server 8000   # from the repository root
# open http://localhost:8000/easyNNV/
```

Tests run in Node with the same library versions. `package.json` and
`node_modules/` are for development only.

```sh
cd easyNNV
npm install
npm test
node tests/benchmarks/crown.js     # validation on all built-in benchmarks
```

## Layout

```
src/
  onnx/      protobuf reader, ONNX model decoder, graph -> tf.js translator
  bounds/    crown.js (layer chain incl. convolutions; interval and CROWN bounds)
  attack/    pgd.js (PGD / APGD schedule), objectives.js, box.js, rng.js,
             run-points.js (points: certify, then attack),
             run-properties.js (properties: certify, split, then attack), run-vnnlib.js
  spec/      points.js (CSV mode), vnnlib.js (VNNLIB properties), benchmark.js (built-in benchmarks)
  check/     ort-check.js (onnxruntime-web forward pass + self-test)
  worker/    attack-worker.js (owns tf, ort, the model and its layer chain)
  vehicle/   runner-client.js (easyNNV: key, heartbeat, streaming a job), output.js,
             examples.js, counterexample.js
  app/, components/, pages/   UI (same structure and styles as ../FFPsim)
runner/      easyNNV's app (Python server, Dockerfile, smoke test, parser check, example)
tests/       node:test suites; helpers/ (ONNX writer, seeded toy classifier,
             exact branch and bound); benchmarks/ (crown.js, attack-variants.js, triage.js)
```

## easyNNV

Vehicle and Marabou do all the work; easyNNV only makes them easier to run.
easyNNV is an **app in one Docker image**
(`ghcr.io/ckessler2/easynnv-runner`): a small Python server that serves this
page (with its libraries bundled, so nothing comes from a CDN) and runs
`vehicle verify` for it. The public site's easyNNV tab explains it and gives
the quick start for Windows and Linux, with settings that build the start
command (memory, CPUs, port, image version, update check, sudo on Linux):

1. Install Docker (Docker Desktop on Windows and macOS, Docker Engine on Linux).
2. Run the start command:

   ```sh
   docker run --rm --init --pull=always --platform=linux/amd64 -p 127.0.0.1:8765:8765 --read-only --tmpfs /tmp:size=2g --cap-drop=ALL --security-opt=no-new-privileges --memory=4g --cpus=2 --pids-limit=256 ghcr.io/ckessler2/easynnv-runner
   ```

3. Open the link it prints, `http://127.0.0.1:8765/#/verify?token=…`. The
   key in the link is made at each start; the tab keeps it (sessionStorage)
   and the address bar drops it.
4. Write a specification, or choose an example under **Open**: the built-in
   tiny network, or one of the Vehicle tutorial's examples (see below). The
   networks, datasets and parameters it declares each get an input, and
   **Properties** chooses which to verify. Press **Verify**; **Cancel** stops
   a run.
5. Close the tab (or press **Stop easyNNV** in the status menu): the app stops
   within 10 seconds and Docker deletes the container.

The editor highlights Vehicle syntax (`src/vehicle/highlight.js`, token classes
from the Vehicle team's TextMate grammar, MIT). The app runs `vehicle --json verify` and reads Vehicle's events, plans and
saved counterexamples (`src/vehicle/results.js`): a progress bar, and a
**Queries** view of each property's and/or tree of solver queries, coloured as
they are solved, with each query's file (**Compile** shows them without
solving, via `vehicle compile queries`). The **Solver** menu picks the
backend and passes its options as `--solver-args`: Marabou (threads, per-query
time limit, split and conquer, bound tightening, seed) or, in the image's
larger `abcrown` version, instead of Marabou, [α,β-CROWN](https://github.com/Verified-Intelligence/alpha-beta-CROWN)
on the CPU (per-query time limit, seed). Results: one row per property; matrix-valued counterexamples (e.g. an image
perturbation) are drawn next to the dataset image, and **Check with the
network** confirms them with onnxruntime. **Run record** (under Full output)
downloads a JSON file with the inputs' SHA-256 hashes, the image revision and
every package version, the limits, the verdicts, and a `docker run` command
that repeats the run with exactly the same image.

### Examples

Open lists the specifications of the
[Vehicle tutorial](https://vehicle-lang.github.io/tutorial/) that Marabou can
verify, fetched from
[vehicle-lang/vehicle-tutorial](https://github.com/vehicle-lang/vehicle-tutorial)
at a pinned commit when chosen (nothing is hosted here; see
`src/vehicle/examples.js`). Times are with the runner's 2 CPUs and 4 GB.

| Chapter | Example | Result |
| --- | --- | --- |
| 2 | ACAS Xu property 3, network 1_7 | counterexample, seconds |
| 2 | Iris classifier, sample answers to exercise 4 (properties 1–6) | 1 of 6 holds, seconds |
| 3 | MNIST robustness, 2 images, ε = 0.005 | both robust, ~40 s |
| 3 | Strong classification robustness (exercise 4) | both robust, ~5 s |
| 3 | Fashion-MNIST robustness, first 10 images (exercise 7) | all robust, ~50 s |
| 3 | Robustness over the box around 5 inputs (exercise 5 sample) | counterexample, seconds |
| 4 | ACAS Xu 1_8 before / after property-driven training, properties 1, 3, 4, 9 | 1 / 4 of 4 hold, 6 s / 20 s |
| 4 | Fashion-MNIST before / after property-driven training, first 10 images, ε = 0.02 | 6 / 8 of 10 robust, ~2 / ~3 min |
| 5 | Wind controller; with records (exercise 3); centred stability (exercise 4); with parameters (challenge) | all proved, seconds |

Left out, because Marabou or Vehicle 0.29 cannot run them: standard
robustness (exercise 5: two applications of the network), Euclidean
robustness (exercise 6: non-linear), the compiler-bug reproducers in
`chapter-3/solutions/repro`, the second box specification (`spec2.vcl`, which
does not compile), the incomplete exercise files, Iris property 0 (a file
check that does not compile), and chapter 6 (a separate 5 GB artifact).
The 50-image slices of chapters 3 and 4 need about 8 GB, more than the
runner's 4 GB, so the examples use their first 10 images.

The **Method** tab explains the design and the security measures in full.

`runner/` holds everything the app runs on your machine:

| File | What it is |
| --- | --- |
| `server.py` | The app's HTTP server (standard library only): serves the page and its bundled libraries (rewriting jsDelivr URLs to `/vendor/`), makes the key (one per start) and prints the link, runs `vehicle verify` and streams its output, checks every request (Host, same origin, key, tab id, content type; no CORS); tracks open tabs; kills everything a run started and empties `/tmp` after it |
| `Dockerfile` | Three targets, one solver each. `marabou`: `python:3.11-slim` plus the newest `vehicle-lang`, `maraboupy` and `typing-extensions` (`--no-deps`: nothing else), as an unprivileged user; the page; and tf.js, onnxruntime-web and MathJax from `npm pack` at the versions in `src/lib/cdn.js`. `abcrown`: the same without Marabou, plus α,β-CROWN's newest commit in its own virtual environment under `/opt/abcrown`, with CPU-only PyTorch (`TORCH_INDEX`); `abcrown-gpu`: the same with CUDA 12.6 PyTorch (`TORCH_GPU_INDEX`). Build context is `easyNNV/` |
| `vehicle-abcrown` | The adapter Vehicle calls as a VNN-LIB solver: answers `--name`/`--version`, rewrites each query into the shapes α,β-CROWN reads (the ONNX file's own input and output shapes), runs it on the CPU, and passes back sat/unsat/timeout and the counterexample in Vehicle's shapes |
| `test_adapter.py` | Unit tests for the adapter's rewriting |
| `smoke_test.py` | Starts the image hardened, reads the key from the printed link, verifies `example/`, checks the page and its bundled libraries, the request rules, and that the app stops itself. `smoke_test.py IMAGE abcrown` runs every check with α,β-CROWN, and checks Marabou is refused |
| `check_parser.mjs` | Runs the page's output parser on the smoke test's real Vehicle output (for either solver) |
| `example/` | `spec.vcl` (one true property, one false) and its 2-input ReLU network `model.onnx` (made by `make-model.js`) |

`../.github/workflows/runner-image.yml` rebuilds the three versions daily with the
newest packages, checks that the newest PyPI releases (and α,β-CROWN's newest
commit) were really installed, runs the adapter tests, the smoke test and the
parser check, and publishes `ghcr.io/ckessler2/easynnv-runner` only if they
pass and the contents changed. Each published image is tagged `latest`, with
the date, with a content hash and with its revision (`YYYY-MM-DD-<commit>`,
which `/status` and the run record report); the α,β-CROWN version carries the
same tags with `-abcrown` (CPU) or `-abcrown-gpu` (NVIDIA GPU) appended. They are
built separately, so a broken α,β-CROWN never holds back the Marabou version. A failed scheduled build opens
an issue.

The app stops itself when its page goes: a closed tab stops a running job
within about 4 seconds; the app stops 10 seconds after the last tab closes, 2
minutes after the last tab was heard from, or 10 minutes after starting if its
link is never opened.

To build and test it locally (needs Docker):

```sh
cd easyNNV
docker build --platform linux/amd64 --target marabou -f runner/Dockerfile -t easynnv-runner .
python3 runner/smoke_test.py easynnv-runner marabou
# the α,β-CROWN version (much larger):
docker build --platform linux/amd64 --target abcrown -f runner/Dockerfile -t easynnv-runner:abcrown .
python3 runner/smoke_test.py easynnv-runner:abcrown abcrown
python3 runner/test_adapter.py
```

To try changes to the page in the app without rebuilding, mount the folder
over the image's copy: add `-v "$PWD":/app/site:ro` to the start command (run
from `easyNNV/`).

Keep `-p 127.0.0.1:8765:8765` as it is: publishing the port on all interfaces
(`-p 8765:8765` or `0.0.0.0`) would let other machines on your network reach
the app (they would still need the key).

### Security: known limits

The easyNNV **Method** tab describes the security measures in full.
These limits are known and accepted for now:

- **Outbound network.** The container can make outbound connections;
  blocking them would need a more complex start command.
- **New releases.** The image takes new Vehicle and Marabou releases within a
  day, checked only by the smoke test. It installs nothing else (`--no-deps`),
  and there is no waiting period before new releases are used.
- **The printed key.** Anyone who can read the terminal or Docker's logs sees
  the key; they can already control Docker, so this adds no risk.

The earlier design (the public page talking to a local runner across origins)
also had a shared-origin risk and browser permission prompts; serving the page
from the container removed both.

### Roadmap

1. **Done:** the runner, its image and the daily build, tested end to end on
   an example (one property proved, one refuted).
2. **Done:** the Run tab's first version (Connect, a `.vcl` editor with an
   example, inputs for the declared networks, datasets and parameters,
   Verify and Cancel, streamed output).
3. **Done:** one container serves the page and runs the tools (no runner to
   connect, no cross-site requests). Still to test: Docker Desktop on Windows
   and macOS, and Firefox and Safari as the app's browser.
4. **Done:** α,β-CROWN as a second solver, in larger versions of the image
   (CPU, and NVIDIA GPU). Other VNN-LIB 2.0 verifiers could be added the same way.
5. **Done:** verdict rows, counterexamples drawn and checked with the network,
   run records. Still to do: a better editor (Vehicle includes a language
   server), and reading `vehicle --json` events instead of the text output.
6. A combined mode: Estimate reads VNNLib, so it can first try Vehicle's
   compiled queries in the browser and send only the undecided ones to
   Marabou.

### Open questions

- Marabou cannot express strict inequalities (x < y), so Vehicle relaxes them
  to x ≤ y and warns. Counterexamples can then sit exactly on a boundary; the
  Run tab points this out when it happens.

## Known limitations

The tool is designed to be fast rather than complete. Estimate's Results tab ("Where
the gaps come from") explains the two gaps in detail.

- **Certification is incomplete.** There is no branch and bound over ReLUs or
  α-CROWN (input splitting is used only for properties with ≤ 4 varying
  inputs), so it certifies little at larger ε, on networks not trained for
  verification, or on large regression boxes (reach_prob gcas and robot). For example, on the 6×256 network at ε = 0.05 it certifies 0
  of 12 published-robust images: roughly 750–1,300 of the 1,536 ReLUs are
  unstable, and the margin bounds fall to between −300 and −16,000. No setting
  changes this.
- **Float32 is handled with a margin, not a proof.** Bounds are computed in
  float64 for the real-valued network; a bound must clear its threshold by the
  larger of 10⁻⁵ × max(1, |threshold|) and 10× the float32 disagreement the
  run's self-test measures. This is not a formal float32 proof.
- **The attack misses some counterexamples:** 5 of 150 published ones in
  classification and 3 of 32 in regression (all on the robot benchmark; not
  analysed). The classification one
  analysed (6×256, prop_1, ε = 0.05) sits beyond a region where the margin
  first rises, so the gradient points away from it. More restarts or steps,
  targeted attacks and random sampling do not find it; a gradient-free Square
  Attack found it once but not reliably.
- **Scope:** ReLU networks built from dense and 2-D convolution layers for
  certification (no pooling or residual connections); L∞ only; the six
  largest learned-index properties are excluded as too large; a benchmark run
  takes seconds to about two minutes.
