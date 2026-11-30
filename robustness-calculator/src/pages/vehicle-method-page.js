import { el, code, link } from "../components/prose.js";
import { info } from "../components/ui.js";
import { docsPage, pageTitle, inShort, cards, defs, bullets, subhead, callout, p } from "../components/docs-layout.js";

// Verify Method tab: using the app, reading the results, how it works, security, reference.
// The roadmap and open questions live in README.md (Verify, "Roadmap").

import { START_COMMAND } from "../vehicle/runner-client.js";

const decision = (text) => callout([el("strong", "", "Decision: "), text], "decision");

export function renderVehicleMethodPage() {
  const header = [
    pageTitle("How Verify works", "Complete verification of Vehicle specifications, in an app that runs in Docker on your own machine."),
    inShort(
      cards([
        {
          title: "What it is",
          text: [
            "Complete verification: you write a ",
            link("https://vehicle-lang.readthedocs.io/", "Vehicle"),
            " specification and ",
            link("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"),
            " proves or refutes each property, unless it runs out of time.",
          ],
        },
        { title: "What you need", text: "Docker and one command (see Quick start on the Run tab of the public site). No Python, Vehicle or Marabou to install." },
        { title: "Where it runs", text: "In one Docker container on your machine, which also serves the page. Models and specifications never leave it." },
        { title: "A wrapper", text: "Vehicle and Marabou do all the work, unchanged; this page only makes them easier to run." },
      ]),
      p(
        "Estimate is fast but incomplete: some points and properties stay unknown. Verify decides them, at the cost of a local setup and longer runs.",
      ),
    ),
  ];

  const sections = [
    {
      id: "start",
      title: "Using the app",
      summary: "Start easyNNV, open the link it prints, and verify a specification.",
      body: [
        bullets(
          [
            [
              "Start easyNNV with one ",
              code("docker run"),
              " command (",
              link("https://ckessler2.github.io/robustness-calculator/#/verify", "Quick start"),
              " has the steps for Windows and Linux), and open the link it prints. The link holds a one-time key for this session.",
            ],
            [
              "Write a ",
              code(".vcl"),
              " specification, or pick an example under Open: the built-in tiny network, or one of 14 from the Vehicle tutorial (ACAS Xu, Iris, MNIST and Fashion-MNIST robustness, networks before and after property-driven training, and the wind controller), fetched from its GitHub repository when you choose them.",
            ],
            [
              "Give each network, dataset and parameter the specification declares (",
              code("@network"),
              ", ",
              code("@dataset"),
              ", ",
              code("@parameter"),
              ") its input under Networks (or Inputs) in the toolbar; inferred parameters are left to Vehicle.",
            ],
            "Under Properties, untick any you don't want to check (all are ticked by default). Set a time limit and press Verify. Results fill in as Vehicle reports them (see Reading the results). Cancel stops the run within a few seconds.",
          ],
          { ordered: true, className: "docs-steps" },
        ),
        callout("Closing the tab stops easyNNV within 10 seconds; so does Stop easyNNV in the status menu at the top right. A reload keeps it running. If easyNNV stops (its terminal is closed, or Docker quits), the page notices within seconds and shows the command to start it again.", "note"),
      ],
    },
    {
      id: "results",
      title: "Reading the results",
      summary: "The headline counts how many properties hold; below it is one row per property, and Vehicle's own output is kept under Full output.",
      body: [
        defs([
          ["✓ proved", "Marabou proved that no counterexample exists: the property holds for every input it quantifies over."],
          ["✗ counterexample", "Marabou found inputs that break the property. Open the row to see their values, e.g. x = [0.75, 0.75]."],
          ["⏱ timeout", "The time limit ran out before Marabou decided. Raise the limit under Time limit, or simplify the property."],
          ["○ pending", "Before a run, or while it runs: the property has not been reported yet."],
          ["– cancelled / not checked", "The run was cancelled, or stopped with an error, before this property was reached."],
          ["? not reported", "The run finished, but Vehicle's output did not mention this property; check Full output."],
        ]),
        subhead("The ≤ badge"),
        p(
          "Marabou cannot express strict inequalities (x < y), so Vehicle relaxes them to x ≤ y and warns. Rows marked ≤ are affected: their verdicts are exact up to the solver's tiny tolerance, but a counterexample may lie exactly on the boundary of the property (for example an output of exactly 1.5 for “below 1.5”). The warning is shown once above the rows instead of once per property.",
        ),
        subhead("Properties over many elements"),
        p(
          "A property declared over a vector or a dataset (for example one per test image) is checked element by element. Its elements are grouped into one row, such as “robust — 41 proved · 2 counterexamples”; open it to see the elements that did not hold.",
        ),
        subhead("Errors and the full output"),
        p(
          "If Vehicle stops with an error (for example a syntax error in the specification), its message is shown instead of the rows, with a button that selects the line it refers to in the editor. Vehicle's complete output, including every warning, is always available under Full output, with Copy and Download.",
        ),
        subhead("Counterexamples as images"),
        p(
          "When a counterexample is a matrix (for example the perturbation of an MNIST image), it is drawn: the dataset image, the perturbation (red positive, blue negative), and, after Check with the network, the perturbed image. That check runs the network on the perturbed image in your browser with onnxruntime and says whether its answer really changes.",
        ),
        subhead("Run record"),
        p(
          "Run record (under Full output) downloads a JSON file with the specification, the SHA-256 of every network and dataset, the parameters, easyNNV's image revision and every package version, the limits, the verdicts, and a docker command that repeats the run with exactly the same image.",
        ),
        callout("After you edit the specification or its inputs, the previous result is dimmed until you verify again, so a result always matches what it was run on.", "note"),
      ],
    },
    {
      id: "how",
      title: "How it works",
      summary: "One Docker container serves this page and runs Vehicle and Marabou for it, and lives only as long as the page.",
      body: [
        subhead("One container, like Jupyter"),
        p(
          "Complete verifiers are native programs that can run for minutes or hours, too heavy for a browser tab. So easyNNV is a Docker image holding Vehicle, Marabou, this page and a small web server (Python, standard library only). The server sends the page to your browser and runs Vehicle when the page asks, at ",
          code("http://127.0.0.1:8765"),
          ". The page and the server are one site, so there is nothing to connect, and no browser permission to grant. This is how JupyterLab, RStudio Server and similar tools work.",
        ),
        p(
          "The libraries the page uses (TensorFlow.js, ONNX Runtime, MathJax) are in the image too, so easyNNV loads nothing from elsewhere and works offline once downloaded. The public site at ckessler2.github.io explains easyNNV and runs Estimate, but cannot verify.",
        ),

        subhead("It lives and dies with its tab"),
        p("Nothing is left running after you close the tab, even if the browser crashes."),
        defs([
          ["At start", "easyNNV waits 10 minutes for its link to be opened, then stops."],
          ["During a run", "The server checks every 2 seconds whether the tab is still connected, and stops the verification within a few seconds if it is not."],
          ["Stop easyNNV", "The tab tells the server it is done, as when it closes; easyNNV stops within 10 seconds unless another tab still uses it."],
          ["While idle", "Each open tab checks in every 5 seconds. When no tab has checked in for 2 minutes, easyNNV stops and Docker deletes the container."],
          ["Closing a tab", "The tab tells the server. Once the last tab has closed, easyNNV stops within 10 seconds (the delay lets a reloaded page reconnect)."],
          ["After every run", "The server kills every process the run started (including any that tried to detach) and empties its temporary space. Every run also has a time limit."],
        ]),

        subhead("Always the newest versions"),
        p(
          "No versions are pinned. A GitHub Action rebuilds the image every day with the newest Vehicle, Marabou and base image, checks that the newest releases were really installed, runs an example verification, the security checks and this page's reading of Vehicle's output, and publishes it only if they pass and something changed (a failed daily build opens an issue). ",
          code("--pull=always"),
          " gives you the newest image at each start; the page shows the versions that ran. Each published image is also tagged with its revision (for example ",
          code("2026-11-30-abc1234"),
          "), which the run record names, so a result can be repeated with exactly the same tools.",
        ),
        bullets([
          "The image is about 650 MB, downloaded in full the first time and again only when something in it changes.",
          "Marabou publishes builds for x86 only (Vehicle also has ARM builds), so the image is x86, and on Apple Silicon Macs it runs under emulation: it works, but several times more slowly.",
          ["easyNNV has 4 GB of memory by default; change ", code("--memory=4g"), " for larger datasets (Docker Desktop must have that much, under Settings → Resources)."],
          "Marabou's newest packaged release is 2.0.0 (April 2024), built for Python 3.8–3.11. Vehicle needs 3.10 or later, so the image uses Python 3.11.",
          "Docker itself is updated by Docker Desktop, or by your system's package manager on Linux.",
        ]),
      ],
    },
    {
      id: "security",
      title: "Security",
      summary: "easyNNV runs programs on your machine when its page asks, so it serves only your own machine, accepts requests only from its own page, and limits what any request can do.",
      body: [
        subhead(
          "Other websites and programs",
          info("While easyNNV runs, any page open in your browser could try to send it requests. Browsers stop other sites reading the replies, but not sending, so every request is checked before any work is done."),
        ),
        defs([
          ["Only this machine", ["The port is published on ", code("127.0.0.1"), " only, so other computers on your network cannot connect."]],
          ["Only this page", "Requests must come from easyNNV's own page (their Origin, or Sec-Fetch-Site: same-origin, which pages cannot fake). easyNNV never allows other sites in (no CORS), so their requests are refused."],
          [
            "Host",
            [
              "Must be ",
              code("127.0.0.1:8765"),
              " or ",
              code("localhost:8765"),
              ". This defeats DNS rebinding, where another site's domain is switched to point at your machine.",
            ],
          ],
          ["One-time key", "Printed in the link at start, sent by the page with every request. Without it nothing runs, so other users and programs on the machine cannot use easyNNV either. The server keeps only its SHA-256."],
          ["Content type", "Jobs must be JSON; form-style posts are refused."],
          ["Headers", "Each of these must appear exactly once. A refused request closes its connection, so nothing sent after it can be read as a second request."],
          ["Connections", "At most 32 at once, each closed after 20 seconds without progress, so stalled connections cannot block easyNNV for long."],
        ]),

        subhead("Malicious specifications or models", info("Vehicle and Marabou read the files you give them. If a file came from someone else, the container is the wall.")),
        defs([
          ["No mounts", "No folders from your machine are mounted. Files are sent to the server, kept in a temporary folder, and deleted after each run."],
          ["Locked down", "An unprivileged user, a read-only filesystem, all Linux privileges dropped, resources capped."],
          ["Safe formats", "Vehicle refuses ONNX files that point to data in other files, and accepts datasets only in the IDX format, so a model cannot read files and a dataset cannot run code."],
          [
            "Fixed commands",
            "The server builds the Vehicle command itself, never through a shell; the solver comes from a fixed list; no extra solver options are accepted; names must be plain identifiers; and the server picks every file name, so none can point outside the temporary folder.",
          ],
          ["Limits", "One run at a time, a 200 MB upload limit and a time limit per run."],
        ]),

        subhead("The page"),
        defs([
          ["Plain-text output", "Vehicle's output is shown as plain text, never as HTML, so a crafted file cannot run script in the page."],
          ["Per-tab key", "Kept only for the tab opened from the link (sessionStorage); the address bar drops it at once."],
          ["Bundled libraries", "TensorFlow.js, ONNX Runtime and MathJax come from the image, at fixed versions; nothing is loaded from a CDN."],
        ]),

        subhead("Known limits"),
        p("These are known, and accepted for now."),
        defs([
          [
            "Internet access",
            [
              "The container can make outbound connections (Docker's default). Nothing in easyNNV uses the network, so only compromised Vehicle or Marabou code could.",
              decision("accepted; blocking it would need a longer start command with extra steps."),
            ],
          ],
          [
            "New releases",
            [
              "The image takes new Vehicle and Marabou releases within a day, with only an automated test in between. It installs nothing else, so no other package's releases reach your machine.",
              decision("no waiting period. Waiting a few days would catch most malicious releases but delay new versions."),
            ],
          ],
          [
            "The printed key",
            "Anyone who can read the terminal, or Docker's logs, can see the key; they can also control Docker itself, so this adds no risk.",
          ],
        ]),
      ],
    },
    {
      id: "reference",
      title: "Reference",
      summary: "The start command's flags and the server's three endpoints.",
      body: [
        subhead("Start command"),
        p("Quick start on the public site shows this command with a copy button:"),
        el("pre", "mono docs-code", START_COMMAND),
        defs(
          [
            [code("--pull=always"), "Fetches the newest easyNNV image each time (leave it out to start offline)."],
            [code("--platform=linux/amd64"), "The image is built for x86; other machines run it under emulation."],
            [[code("--init"), " ", code("--rm")], "Processes are cleaned up and the container is deleted when it stops."],
            [code("-p 127.0.0.1:8765:8765"), "Only your own machine can connect, not your network."],
            [
              [code("--read-only"), " ", code("--tmpfs …"), " ", code("--cap-drop=ALL"), " ", code("--security-opt=no-new-privileges")],
              "The container cannot change its own files or gain privileges.",
            ],
            [[code("--memory"), " ", code("--cpus"), " ", code("--pids-limit")], "Caps on the resources it can use (adjustable)."],
            [
              code("-e EASYNNV_HOST_PORT=…"),
              "Only if you publish another port (e.g. -p 127.0.0.1:9000:8765): tells easyNNV the port, for its link and its Host check.",
            ],
          ],
          "docs-defs-code",
        ),

        subhead("Server interface"),
        defs(
          [
            [code("GET /status"), "Versions, resource limits, available solvers, and whether a run is in progress. Each tab calls it regularly, which keeps easyNNV alive."],
            [
              code("POST /verify"),
              "The specification, networks (ONNX), datasets, parameters, property names, solver and time limit, as JSON. The reply streams Vehicle's output line by line, then the outcome (finished, timed out or cancelled).",
            ],
            [code("POST /shutdown"), "A tab is closing. The key and tab id are the body, since the browser cannot add headers to this message."],
          ],
          "docs-defs-code",
        ),
        p("Every other request is a GET for the page's own files. The solver is named in each request, so more can be added without changing the interface."),
      ],
    },
  ];

  return docsPage({ header, sections, className: "docs-method docs-vehicle", tocDepth: 2 });
}
