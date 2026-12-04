import { el, code, link } from "../components/prose.js";
import { info } from "../components/ui.js";
import { docsPage, defs, bullets, subhead, callout, p, table } from "../components/docs-layout.js";
import { START_COMMAND, buildCommand, cliCommand } from "../vehicle/runner-client.js";

// vehicle_web_gui About page (route verify-method), the same on the public site and in the app (the image
// copies this file): why it exists, features, use, results, Marabou, training, your folder, scripts and CI,
// how it works, security, troubleshooting and reference. "On this page" lists the
// sections. The roadmap and open questions live in README.md.

const decision = (text) => callout([el("strong", "", "Decision: "), text], "decision");
const QUICK_START = "https://ckessler2.github.io/vehicle_web_gui/#/verify";
const MARABOU = "https://github.com/NeuralNetworkVerification/Marabou";
const VEHICLE = "https://vehicle-lang.github.io/tutorial/";
const VEHICLE_GUI = "https://pypi.org/project/vehicle-gui/";

/** A screenshot of the app. */
function screenshot() {
  const figure = el("figure", "landing-shot");
  const img = document.createElement("img");
  img.src = "./screenshot.png";
  img.alt = "vehicle_web_gui: a Vehicle specification in the editor, with the verdicts beside it (one property proved, one with a counterexample) and the counterexample's query graph.";
  img.width = 1200;
  img.height = 577;
  img.loading = "lazy";
  figure.append(img, el("figcaption", "", "The vehicle_web_gui editor and results, in your browser."));
  return [figure];
}

export function renderVehicleMethodPage() {
  const header = screenshot();

  const sections = [
    {
      id: "why",
      title: "Why vehicle_web_gui",
      body: [
        p(
          link(VEHICLE, "Vehicle"),
          " installs with pip, but its verifier, Marabou, does not install everywhere: its Python package has builds only for x86 Linux and Intel Macs, on Python 3.8–3.11. So Vehicle cannot verify on Windows, on Apple Silicon or with a recent Python without extra work. vehicle_web_gui puts Vehicle and Marabou in one Docker image that runs anywhere Docker does, and adds an editor in your browser.",
        ),
        p(
          "Vehicle's own graphical interface, ",
          link(VEHICLE_GUI, "vehicle_gui"),
          ", is a desktop app; in December 2026 its release 0.3.1 did not start with Vehicle 0.30.",
        ),
        p(
          el("strong", "", "Not actively maintained. "),
          "Built and tested with Vehicle 0.30.0 and Marabou 2.0.0 (December 2026). A daily build publishes a new image with newer releases only if every tutorial example still gives its verdicts, so each published image works, but it may be older than the newest Vehicle ",
          info("If a Vehicle or Marabou release breaks something, or the repository goes 60 days without a change (GitHub then pauses daily builds), no new image is published: the last working one stays, with its older Vehicle, until someone updates vehicle_web_gui."),
        ),
      ],
    },
    {
      id: "features",
      title: "Features",
      body: [
        defs([
          ["Editor", "Write, open or start a new .vcl file, or pick one of 15 examples (14 from the Vehicle tutorial)."],
          ["Inputs", "The networks, datasets and parameters the specification declares."],
          ["Your folder", "Optional: open specifications, networks and datasets from a folder on your computer, and save there."],
          ["Results", "One row per property, a progress bar, and Vehicle's full output."],
          ["Counterexamples", "The values that break a property; image-shaped ones also as a picture."],
          ["Queries", "Compile shows each property's queries as a graph, with each query's text; after Verify the graph shows each answer."],
          ["Training", "Optional, in a larger image: change a network's weights so that a property holds more often, then verify the result. Networks ▾ keeps every version, to compare."],
          ["Run records", "Versions, input hashes, verdicts and a command that repeats the run."],
          ["Scripts and CI", "The same image verifies from the command line, with an exit code for the verdict."],
        ]),
      ],
    },
    {
      id: "start",
      title: "Using it",
      body: [
        bullets(
          [
            ["Start it with one ", code("docker run"), " command (", link(QUICK_START, "Get started"), ") and open the link it prints."],
            ["Write a ", code(".vcl"), " specification, or pick an example under Open."],
            ["Give each ", code("@network"), ", ", code("@dataset"), " and ", code("@parameter"), " its input in the toolbar."],
            "Choose the properties and the time limit. Press Verify, or Compile to see the queries only (or Train, in the training image).",
            "Close the tab to stop vehicle_web_gui (within 10 s); a reload keeps it running.",
          ],
          { ordered: true, className: "docs-steps" },
        ),
      ],
    },
    {
      id: "results",
      title: "Reading the results",
      body: [
        defs([
          ["✓ proved", "No counterexample exists."],
          ["✗ counterexample", "Inputs that break the property; open the row to see them."],
          ["⏱ timeout", "Undecided within the time limit."],
          ["? unknown", "Marabou could not decide, or reported an error; the row says which."],
          ["○ pending · – not checked", "Not reported yet; or the run stopped before this property."],
        ]),
        defs([
          [
            ["≤ badge ", info("Marabou has no strict inequalities, so Vehicle relaxes x < y to x ≤ y. Verdicts are exact up to the solver's tolerance, but a counterexample may lie exactly on the boundary.")],
            "Strict inequalities (<) were relaxed to ≤ for Marabou.",
          ],
          ["Datasets", "A property over a dataset is checked per element and shown as one row, e.g. “robust: 41 proved · 2 counterexamples”."],
          ["Queries", "Vehicle turns each property into queries for Marabou; the progress bar counts them. Under Queries, a green box supports the property and a red one breaks it (a counterexample, or no witness)."],
          ["Pictures", "A 2-D value (or one with 1 or 3 colour channels) is drawn as a picture: grey from 0 to 1, or red and blue for positive and negative values. Switch to Values for the numbers."],
          ["Errors", "Vehicle's errors replace the rows. Full output keeps everything."],
          ["Run record", "A JSON file with the specification, input hashes, versions, limits, verdicts and a command to repeat the run."],
        ]),
      ],
    },
    {
      id: "marabou",
      title: "Marabou",
      body: [
        p(
          link(MARABOU, "Marabou"),
          " is an exact (SMT-based) verifier: light, and fast on small networks such as the tutorial's. Other verifiers may be added later. The editor runs it with its defaults; for its options (",
          code("--num-workers"),
          ", ",
          code("--timeout"),
          ", ",
          code("--snc"),
          " …), use the command-line mode with ",
          code('--solver-args "…"'),
          ".",
        ),
      ],
    },
    {
      id: "training",
      title: "Training",
      body: [
        p(
          "Tick Training in ",
          link(QUICK_START, "Get started"),
          " to use the larger image (about 380 MB to download), which adds Train to the toolbar. Train changes a network's weights so that the chosen properties hold more often: Vehicle turns each property into a loss, and PyTorch lowers their sum on the CPU. The Training examples under Open walk through it: verify, train, verify again.",
        ),
        el("pre", "mono docs-code", buildCommand({ train: true })),
        defs([
          ["Settings", "The properties, epochs, batch size, learning rate, and how Vehicle turns the property into a loss (its own logic, or DL2). Datasets as long as the first one are split into batches."],
          ["Result", "The same network with new weights, added under Networks ▾ and chosen for Verify. Networks ▾ lists every version with its last result: choose one and press Verify to compare. You can also download a version or save it in your folder."],
          [
            ["Limits ", info("Only the property's loss is used, with no ordinary loss on labels, so accuracy can drop. The network may use only common ONNX operations (Gemm, MatMul, Conv, Relu, Reshape and similar). In Vehicle 0.30.0, a property with => between index comparisons (such as j != label => …) gives a loss that is always 0, so nothing changes; the tutorial's training specification avoids this.")],
            "Small networks and datasets: there is no GPU support.",
          ],
          ["Tested", "The daily build publishes a training image only if it trains two examples whose results Marabou then proves, and each Training example gives the verdicts its steps describe."],
        ]),
      ],
    },
    {
      id: "folder",
      title: "Your folder",
      body: [
        p(
          "Tick Use this folder in ",
          link(QUICK_START, "Get started"),
          " and start vehicle_web_gui from a folder: the container sees it as /work. Open then lists its .vcl files, each input lists its .onnx or .idx files, and Save writes the specification there.",
        ),
        el("pre", "mono docs-code", buildCommand({ folder: true })),
        defs([
          ["Linux", [code('--user "$(id -u):$(id -g)"'), " runs the container as you, so saved files are yours. Windows and Mac don't need it."]],
          ["Reach", "Files up to 4 folders deep (at most 2000); hidden folders are skipped. Specifications (.vcl) and trained networks (.onnx) can be saved."],
        ]),
        callout("The container can then read and write that folder. Start it from a folder that holds only your verification files.", "note"),
      ],
    },
    {
      id: "cli",
      title: "Scripts and CI",
      body: [
        p(
          "Given a command, the image runs it instead of the app. ",
          code("vehicle-web-gui-verify"),
          " takes the arguments of ",
          code("vehicle verify"),
          ", prints one line per property and exits 0 if all hold, 1 if any does not, and 2 on an error. Run it in the folder with your files:",
        ),
        el("pre", "mono docs-code", cliCommand()),
        defs([
          ["Pinned versions", ["Tag ", code("vehicle-0.30.0"), " (one for each Vehicle release, never overwritten) or a revision such as ", code("2026-12-03-abc1234"), " keeps a CI job on one version. Without a tag you get the latest published image."]],
          ["Plain Vehicle", ["Any command works, e.g. ", code("… vehicle-web-gui vehicle --version"), ". Vehicle writes a cache file beside the specification, so the folder must be writable."]],
          ["Windows", ["Drop ", code("--user …"), "."]],
        ]),
      ],
    },
    {
      id: "how",
      title: "How it works",
      body: [
        defs([
          [
            "One container",
            ["The image holds Vehicle, Marabou, this page and a small Python server, which serves the page at ", code("http://127.0.0.1:8765"), " and runs Vehicle for it, like JupyterLab."],
          ],
          [
            "Offline",
            "The page comes from the image. Only the tutorial examples under Open are read from GitHub.",
          ],
          [
            "Vehicle's output",
            ["vehicle_web_gui runs ", code("vehicle --json verify"), " and reads its events, query plans and saved counterexamples."],
          ],
          [
            "Lifetime",
            "Waits 10 minutes for its link to be opened; stops 10 s after the last tab closes, or 2 minutes after the last tab was heard from. After each run, every process the run started is killed and its files deleted.",
          ],
          [
            ["Versions ", info("Marabou's latest release (2.0.0, April 2024) is x86-only, for Python 3.8–3.11, so the image is x86 on Python 3.11; Apple Silicon runs it emulated, several times slower.")],
            ["A daily build tries the newest Vehicle and Marabou and publishes an image only if its tests and every tutorial example pass (see Why vehicle_web_gui for when this stops). Each is tagged with its revision (e.g. ", code("2026-12-03-abc1234"), "), which run records name, and with its Vehicle release (", code("vehicle-0.30.0"), ")."],
          ],
        ]),
      ],
    },
    {
      id: "security",
      title: "Security",
      body: [
        bullets([
          "Listens only on your computer (127.0.0.1).",
          "Only pages holding the key from the printed link can use it; other websites are refused.",
          "Files are deleted after each run, and the container when it stops.",
        ]),
        subhead(
          "Requests",
          info("Any page open in your browser can try to send requests to localhost. Browsers stop other sites reading the replies, not sending, so every request is checked before any work is done."),
        ),
        defs([
          ["This page only", "Same-origin requests only (no CORS), with the Host checked against DNS rebinding."],
          ["Key", "Made at each start, printed in the link and valid until vehicle_web_gui stops; the server keeps only its SHA-256."],
          ["Strict parsing", "JSON jobs only; repeated headers and chunked bodies refused; at most 32 connections."],
        ]),
        subhead("Untrusted files", info("Vehicle and Marabou parse the files you give them. If a file came from someone else, the container is the wall.")),
        defs([
          ["Locked down", "Unprivileged user, read-only filesystem, no Linux privileges, capped resources; no folder unless you choose one."],
          ["Fixed commands", "The server builds every command itself, without a shell, and picks every file name. Folder paths are checked to stay inside /work."],
          ["Limits", "ONNX without external data; datasets only as IDX; 200 MB of files per run; one run at a time."],
          ["The page", "Output is shown as text, never HTML; the key stays in this tab's sessionStorage."],
        ]),
        subhead("Known limits"),
        defs([
          ["Internet", ["The container may make outbound connections (Docker's default).", decision("accepted; blocking needs a longer command.")]],
          ["New releases", ["New Vehicle and Marabou code arrives within a day, after automated tests only. Pin a tag to wait.", decision("no waiting period.")]],
          ["The printed key", "Visible to anyone who can read the terminal or Docker's logs; they can already control Docker."],
        ]),
      ],
    },
    {
      id: "trouble",
      title: "Troubleshooting",
      body: [
        defs([
          ["docker not found / no daemon", "Start Docker Desktop, or the Docker service (sudo systemctl start docker)."],
          ["Port already allocated", ["Close the other vehicle_web_gui tab, or use another port: ", code("-p 127.0.0.1:9000:8765 -e VEHICLE_WEB_GUI_HOST_PORT=9000"), "."]],
          ["“Open the link from the terminal”", "Use the full link it printed; it holds the key."],
          ["Permission denied saving (Linux)", ["Add ", code('--user "$(id -u):$(id -g)"'), " (Use this folder does)."]],
          ["Free the disk space", ["Step 5 of ", link(QUICK_START, "Get started"), " gives the commands that remove the image and its old versions."]],
        ]),
      ],
    },
    {
      id: "reference",
      title: "Reference",
      body: [
        subhead("Start command"),
        el("pre", "mono docs-code", START_COMMAND),
        defs(
          [
            [code("--pull=always"), "Fetch the latest published image (omit to start offline)."],
            [code("--platform=linux/amd64"), "The image is x86; other machines emulate it."],
            [[code("--init"), " ", code("--rm")], "Clean up processes; delete the container when it stops."],
            [code("-p 127.0.0.1:8765:8765"), "Only your machine can connect."],
            [[code("--read-only"), " ", code("--tmpfs …"), " ", code("--cap-drop=ALL"), " ", code("--security-opt=no-new-privileges")], "No writes outside /tmp, no privileges."],
            [[code("--memory"), " ", code("--cpus"), " ", code("--pids-limit")], "Resource caps."],
            [code("-e VEHICLE_WEB_GUI_HOST_PORT=…"), "Only with another host port (e.g. -p 127.0.0.1:9000:8765)."],
            [[code('-v "${PWD}:/work"'), " ", code("--user …")], "Only with Use this folder: your folder, and on Linux your user."],
            [code("| while read -r l; …"), "Only with Open in browser: prints Docker's output and opens the link when it appears (ForEach-Object on Windows)."],
          ],
          "docs-defs-code",
        ),
        subhead("Server endpoints"),
        defs(
          [
            [code("GET /status"), "Versions, limits, busy, whether a folder is mounted. Also the tabs' heartbeat."],
            [code("POST /verify"), "A JSON job; the reply streams Vehicle's events, query plans, counterexamples and the outcome."],
            [[code("GET /files"), " ", code("GET /file"), " ", code("PUT /file")], "Your folder: list it, read a file, save a .vcl (5 MB at most)."],
            [code("POST /shutdown"), "A tab is closing (key and tab id as the body)."],
          ],
          "docs-defs-code",
        ),
      ],
    },
  ];

  return docsPage({ header, sections, className: "docs-method docs-vehicle", toc: true });
}
