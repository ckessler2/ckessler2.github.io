# vehicle_web_gui

A web frontend for verifying [Vehicle](https://vehicle-lang.readthedocs.io/) specifications, in
Docker. The public site has two tabs, Get started and About; the app itself has Editor and About.
It was called easyNNV until 2026-12-04; the old address and image name still work.

Vehicle and Marabou do all the work; vehicle_web_gui only makes them easier to run.
vehicle_web_gui is an **app in one Docker image**
(`ghcr.io/ckessler2/vehicle-web-gui`): a small Python server that serves this
page (plain JavaScript, no libraries, so it works offline) and runs
`vehicle verify` for it. The public site's vehicle_web_gui tab explains it and gives
the quick start for Windows, Mac and Linux, with two options for the start
command (use this folder; open the browser):

1. Install Docker (Docker Desktop on Windows and macOS, Docker Engine on Linux).
2. Run the start command:

   ```sh
   docker run --rm --init --pull=always --platform=linux/amd64 -p 127.0.0.1:8765:8765 --read-only --tmpfs /tmp:size=2g --cap-drop=ALL --security-opt=no-new-privileges --memory=4g --cpus=2 --pids-limit=256 ghcr.io/ckessler2/vehicle-web-gui
   ```

3. Open the link it prints, `http://127.0.0.1:8765/#/verify?token=…`. The
   key in the link is made at each start; the tab keeps it (sessionStorage)
   and the address bar drops it.
4. Write a specification, or choose an example under **Open**: the built-in
   tiny network, or one of the Vehicle tutorial's examples (see below). The
   networks, datasets and parameters it declares each get an input, and
   **Properties** chooses which to verify. Press **Verify**; **Cancel** stops
   a run.
5. Close the tab (or press **Stop** beside the status): the app stops
   within 10 seconds and Docker deletes the container.

The editor is a text box with Vehicle syntax colours (`src/vehicle/highlight.js`). The app runs `vehicle --json verify` with
Marabou's defaults and the time limit set in the toolbar, reads Vehicle's
events, plans and saved counterexamples (`src/vehicle/results.js`), and shows a
progress bar and one row per property, with its counterexample values, drawn as
pictures when they are image-shaped (`src/vehicle/renderers.js`; Marabou's own
options: use the command-line mode). **Compile** runs `vehicle compile queries`
instead; **Queries** draws each property's queries as a graph with their text
(`src/vehicle/query-graph.js`), coloured by Marabou's answers after Verify. These
match vehicle_gui's features, except its native window. **Run record** (under Full output)
downloads a JSON file with the inputs' SHA-256 hashes, the image revision and
every package version, the limits, the verdicts, and a `docker run` command
that repeats the run with exactly the same image.

**Your folder.** With `-v "${PWD}:/work"` (and `--user "$(id -u):$(id -g)"` on
Linux) in the start command, Open lists the folder's `.vcl` files, each input
offers its `.onnx` or `.idx` files, and Save writes the specification back
(`GET /files`, `GET /file`, `PUT /file`; `.vcl` and trained `.onnx` only, paths kept inside `/work`).

**Training (image tag `train`).** The Dockerfile's `train` stage adds CPU PyTorch
(from download.pytorch.org; PyPI's build carries CUDA) and `runner/train.py`;
the page then shows **Train**. Vehicle compiles the chosen properties to PyTorch losses
(`vehicle_lang.loss.pytorch`); `train.py` runs each network's ONNX graph in
PyTorch with its weights as trainable tensors, lowers their sum with Adam, and
writes the new weights into the same graph, so Marabou can still read it.
Only the property's loss is used (no cross-entropy). Datasets as long as the
first are batched; `@parameter(infer=True)` gets the batch size. The page's
settings: properties, epochs, batch size, learning rate, logic (Vehicle or DL2).
Each trained network becomes a new version under **Networks ▾**
(`src/vehicle/networks.js`), chosen for Verify; the list keeps every version
with its last result, so switching and verifying compares them. Download or save
in your folder (`src/vehicle/train.js`). Three **Training examples** under Open
(tiny, two points, ACAS Xu 1_8 property 9) have steps: verify (fails), train
(not enough), train more (holds); `tutorial_test.mjs IMAGE --training` checks
each round in CI. In Vehicle 0.30.0, `j != label => …` compiles to a
loss that is always 0; the tutorial's training specification avoids it, and the
ACAS training example rewrites its two such lines (`patch` in `examples.js`). DL2
gives a NaN loss on ACAS Xu and Fashion-MNIST; the trainer stops and says so. The
workflow builds it after the main image and publishes it (`train`,
`<revision>-train`, `vehicle-X.Y.Z-train`) only if its smoke test passes,
which trains the tiny and the convolutional example and has Marabou prove the
results. GPU: not built (see `LOG.md`).

**Command-line mode.** Given a command, the image runs it instead of the app.
`vehicle-web-gui-verify` takes `vehicle verify`'s arguments, prints one line per
property and exits 0 (all hold), 1 (one does not) or 2 (an error); plain
`vehicle verify` exits 0 whatever the verdicts. For CI:

```sh
docker run --rm --platform=linux/amd64 -v "${PWD}:/work" --user "$(id -u):$(id -g)" -w /work ghcr.io/ckessler2/vehicle-web-gui:vehicle-0.30.0 vehicle-web-gui-verify --specification spec.vcl --network f:model.onnx --solver Marabou
```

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

The **About** tab explains the design and the security measures in full.

`runner/` holds everything the app runs on your machine:

| File | What it is |
| --- | --- |
| `server.py` | The app's HTTP server (standard library only): serves the page, makes the key (one per start) and prints the link, runs `vehicle verify` and streams its output, checks every request (Host, same origin, key, tab id, content type; no CORS); tracks open tabs; kills everything a run started and empties `/tmp` after it |
| `Dockerfile` | `python:3.11-slim` plus the newest `vehicle-lang`, `maraboupy` and `typing-extensions` (`--no-deps`: nothing else), as an unprivileged user; the page. Build context is `vehicle_web_gui/` (target `marabou`) |
| `vehicle-web-gui-verify` | Command-line mode for scripts and CI: `vehicle --json verify` with an exit code for the verdict |
| `smoke_test.py` | Starts the image hardened, reads the key from the printed link, verifies `example/`, checks the page and its bundled libraries, the request rules, the folder endpoints, the command-line mode, and that the app stops itself |
| `tutorial_test.mjs` | Runs every example under Open through the image and checks its verdicts (`expect` in `src/vehicle/examples.js`) |
| `check_parser.mjs` | Runs the page's output parser on the smoke test's real Vehicle output |
| `example/` | `spec.vcl` (one true property, one false) and its 2-input ReLU network `model.onnx` (made by `make-model.js`) |

`../.github/workflows/runner-image.yml` rebuilds the image daily with the
newest packages (GitHub pauses this after 60 days without a commit; re-enable
it under Actions), checks that the newest PyPI releases were really installed,
runs the smoke test, the parser check and the tutorial test, and publishes
`ghcr.io/ckessler2/vehicle-web-gui` only if they pass and the contents changed.
Each published image is tagged `latest`, with the date, with a content hash,
with its revision (`YYYY-MM-DD-<commit>`, which `/status` and the run record
report) and, once per Vehicle release, `vehicle-X.Y.Z` (never overwritten, for
pinning). A failed scheduled build opens an issue.

The app stops itself when its page goes: a closed tab stops a running job
within about 4 seconds; the app stops 10 seconds after the last tab closes, 2
minutes after the last tab was heard from, or 10 minutes after starting if its
link is never opened.

To build and test it locally (needs Docker):

```sh
cd vehicle_web_gui
docker build --platform linux/amd64 --target marabou -f runner/Dockerfile -t vehicle-web-gui .
python3 runner/smoke_test.py vehicle-web-gui
node runner/tutorial_test.mjs vehicle-web-gui   # about 7 minutes
```

To try changes to the page in the app without rebuilding, mount the folder
over the image's copy: add `-v "$PWD":/app/site:ro` to the start command (run
from `vehicle_web_gui/`).

Keep `-p 127.0.0.1:8765:8765` as it is: publishing the port on all interfaces
(`-p 8765:8765` or `0.0.0.0`) would let other machines on your network reach
the app (they would still need the key).

### Security: known limits

The vehicle_web_gui **About** tab describes the security measures in full.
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
4. **Tried and removed (2026-12-03):** α,β-CROWN as a second solver, in larger
   versions of the image (CPU, NVIDIA GPU); also file-size charts and a command
   builder. Removed to keep vehicle_web_gui small (see `LOG.md`). Compile and a query
   view came back on 2026-12-04, as a graph like vehicle_gui's. Other VNN-LIB 2.0 verifiers could be added later.
5. **Done:** verdict rows, counterexample values, run records, reading
   `vehicle --json` events, counterexample pictures (back on 2026-12-04, without
   the network check). **Removed for a smaller app (2026-12-03):** the in-browser network check
   (onnxruntime), the Marabou options menu, the status menu, Copy and Download. Still to do: a better editor
   (Vehicle includes a language server).
6. **Done (2026-12-03):** your folder (open and save), command-line mode for
   CI, `vehicle-X.Y.Z` tags, the tutorial test on every build. Windows works
   (owner); Apple Silicon is untested.
7. **Done (2026-12-04):** property-driven training on the CPU, in a separate
   `train` image. Later, if asked: a GPU image, and an ordinary loss on labels
   beside the property's.

### Open questions

- Marabou cannot express strict inequalities (x < y), so Vehicle relaxes them
  to x ≤ y and warns. Counterexamples can then sit exactly on a boundary; the
  Run tab points this out when it happens.

