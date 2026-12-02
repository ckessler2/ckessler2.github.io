# easyNNV

A web frontend for verifying [Vehicle](https://vehicle-lang.readthedocs.io/) specifications, in
Docker. The public site has two tabs, Get started and About; the app itself has Editor and About.
Older links (`#/vehicle…`) still work, and Estimate's old addresses here (`#/estimate…`,
`#/check`, `#/method`, `#/results`, `#/rapid…`) forward to [Estimate](../Estimate/), which moved to
its own folder.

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

