import { el, code, link } from "../components/prose.js";
import { info } from "../components/ui.js";
import { docsPage, pageTitle, defs, bullets, subhead, callout, p, table } from "../components/docs-layout.js";
import { START_COMMAND } from "../vehicle/runner-client.js";
import { questions } from "../app/site-data.js";

// easyNNV About page (route verify-method): using it, reading the results, how it works, security, reference.
// The roadmap and open questions live in README.md.

const decision = (text) => callout([el("strong", "", "Decision: "), text], "decision");
const QUICK_START = "https://ckessler2.github.io/easyNNV/#/verify";

/** The questions and answers (from index.html's schema.org data), in one disclosure. */
function faq() {
  const box = el("details", "landing-faq");
  box.append(el("summary", "", "FAQ"));
  for (const { question, answer } of questions()) box.append(el("h3", "", question), el("p", "", answer));
  return box;
}

const ESTIMATE = "https://ckessler2.github.io/Estimate/";

/** A screenshot of the app, on the public site only (inside the app it would show itself). */
function screenshot() {
  if (document.documentElement.dataset.app === "1") return [];
  const figure = el("figure", "landing-shot");
  const img = document.createElement("img");
  img.src = "./screenshot.png";
  img.alt = "easyNNV: a Vehicle specification in the editor, with Marabou's verdicts beside it (one property proved, one with a counterexample).";
  img.width = 1200;
  img.height = 630;
  img.loading = "lazy";
  figure.append(img, el("figcaption", "", "The easyNNV editor and results, in your browser."));
  return [figure];
}

export function renderVehicleMethodPage() {
  const header = [
    pageTitle("About easyNNV", [
      "A web frontend for ",
      link("https://vehicle-lang.readthedocs.io/", "Vehicle"),
      ". Vehicle compiles your specification; ",
      link("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"),
      " proves or refutes each property.",
    ]),
    ...screenshot(),
  ];

  const sections = [
    {
      id: "features",
      title: "Features",
      body: [
        defs([
          ["Editor", "Write or open a .vcl file, or pick one of 15 examples (14 from the Vehicle tutorial)."],
          ["Inputs", "Networks, datasets and parameters the specification declares; choose properties and a time limit."],
          ["Results", "One row per property, a progress bar, and Vehicle's full output."],
          ["Queries", "Compile to see each property's solver queries as a tree, coloured live as they are solved."],
          ["Solvers", "Marabou, or α,β-CROWN in its own version of easyNNV, each with its main options."],
          ["Counterexamples", "Images are drawn and re-checked with the network."],
          ["Run records", "Versions, input hashes, verdicts and a command that repeats the run."],
        ]),
      ],
    },
    {
      id: "start",
      title: "Using it",
      body: [
        bullets(
          [
            ["Start it with one ", code("docker run"), " command (", link(QUICK_START, "Get started"), ", with steps for Windows, Mac and Linux) and open the link it prints."],
            ["Write a ", code(".vcl"), " specification, open one, or pick an example under Open (fetched from the Vehicle tutorial on GitHub)."],
            [
              "Give each declared ",
              code("@network"),
              ", ",
              code("@dataset"),
              " and ",
              code("@parameter"),
              " its input in the toolbar. Inferred parameters are left to Vehicle.",
            ],
            "Choose properties; Settings holds the run's time limit and the solver's options. Press Verify (or Compile, to see the queries without solving them). Cancel stops a run.",
          ],
          { ordered: true, className: "docs-steps" },
        ),
        callout("Closing the tab stops easyNNV within 10 s, as does Stop easyNNV in the status menu. A reload keeps it running.", "note"),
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
          ["○ pending", "Not reported yet."],
          ["– not checked", "The run was cancelled or stopped before this property."],
          ["? not reported", "Finished, but Vehicle's output does not mention it; see Full output."],
        ]),
        subhead(
          "The ≤ badge",
          info("Marabou has no strict inequalities, so Vehicle relaxes x < y to x ≤ y. Verdicts are exact up to the solver's tolerance, but a counterexample may lie exactly on the boundary."),
        ),
        p("Marks a property whose strict inequalities (<) were relaxed to ≤."),
        subhead("Many elements"),
        p("A property over a dataset is checked per element and shown as one row, e.g. “robust — 41 proved · 2 counterexamples”."),
        subhead("Errors and output"),
        p("Vehicle's errors replace the rows, with a button to jump to the line. Full output keeps everything, with Copy and Download."),
        subhead("Counterexample images"),
        p("Matrix counterexamples are drawn beside the dataset image. Check with the network runs the model on the perturbed image (onnxruntime) to confirm its answer changes."),
        subhead("Progress and queries"),
        p(
          "Vehicle turns each property (or dataset element) into solver queries, joined by and / or. A bar shows how many have been checked. Queries shows each property's tree, like Vehicle's own GUI: every query is coloured as it is solved (satisfiable, unsatisfiable, error), and a click shows its file. A negated query looks for a counterexample, so if it is satisfiable the property fails; Vehicle then skips the property's remaining queries.",
        ),
        subhead("Run record"),
        p("A JSON file with the specification, input SHA-256s, image revision, package versions, limits, verdicts, and a command that repeats the run with the same image."),
        callout("After an edit, the old result is dimmed until you verify again.", "note"),
      ],
    },
    {
      id: "trouble",
      title: "Troubleshooting",
      body: [
        defs([
          ["docker not found / no daemon", "Start Docker Desktop, or the Docker service (sudo systemctl start docker)."],
          ["Port already allocated", ["Close the other easyNNV tab, or change the port (", link(QUICK_START, "Get started"), ")."]],
          ["“Open the link from the terminal”", "Use the full link it printed; it holds the key."],
          [
            "Free the disk space",
            [
              "Docker keeps the image for fast restarts, and each update leaves the old version behind. Step 5 of ",
              link(QUICK_START, "Get started"),
              " gives the commands for your version: ",
              code("docker image rm"),
              " for the image, then ",
              code("docker image prune"),
              " with easyNNV's label for old versions.",
            ],
          ],
        ]),
      ],
    },
    {
      id: "how",
      title: "How it works",
      body: [
        subhead("One container"),
        p(
          "The Docker image holds Vehicle, a solver (Marabou, or α,β-CROWN in its own version), this page with its libraries, and a small Python server. The server serves the page and runs Vehicle for it at ",
          code("http://127.0.0.1:8765"),
          ", like JupyterLab. The page and its libraries come from the image, so easyNNV works offline; only the tutorial examples under Open are downloaded from GitHub when chosen.",
        ),
        subhead("Lifetime"),
        defs([
          ["Start", "Waits 10 minutes for its link to be opened."],
          ["During a run", "Stops the run within seconds if the tab disconnects."],
          ["Idle", "Tabs check in every 5 s; after 2 minutes without one, it stops."],
          ["Tab closed", "Stops 10 s after the last tab closes (a reload reconnects in time)."],
          ["After each run", "Kills every process the run started and empties its temporary space."],
        ]),
        subhead("Vehicle's own output"),
        p(
          "easyNNV runs ",
          code("vehicle --json verify"),
          " (and ",
          code("vehicle compile queries"),
          " for Compile), and reads its structured events, its query plans and the counterexamples it saves, rather than its printed text.",
        ),
        subhead(
          "Solvers",
          info("Vehicle drives Marabou directly, and any other solver through VNN-LIB 2.0 queries. easyNNV runs α,β-CROWN through a small adapter (runner/vehicle-abcrown)."),
        ),
        p("easyNNV comes in three versions, one solver each; pick one under Solver in the start command. All are free and open source, and have the same interface."),
        table(
          ["", "Marabou (default)", "α,β-CROWN, CPU", "α,β-CROWN, NVIDIA GPU"],
          [
            ["Download", "650 MB", "About 3 GB (with PyTorch)", "About 12 GB (with CUDA)"],
            ["Memory", "4 GB is enough for the examples", "8 GB or more", "8 GB or more"],
            ["Needs", "Docker", "Docker", "An NVIDIA GPU from the GTX 900 to the RTX 40 series (not yet RTX 50) and a recent driver; NVIDIA's container toolkit on Linux, Docker Desktop with WSL 2 on Windows. Not on Macs."],
          ],
        ),
        defs([
          [
            link("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"),
            "An exact (SMT-based) verifier. Light; strong on small networks, slower on large ones.",
          ],
          [
            link("https://github.com/Verified-Intelligence/alpha-beta-CROWN", "α,β-CROWN"),
            "Bound propagation with branch and bound; winner of VNN-COMP 2021–2025. It is built for graphics cards: the GPU version uses yours, and needs NVIDIA's setup to start at all (otherwise choose the CPU version, which runs anywhere). Each query first starts PyTorch (a few seconds), so on small networks Marabou is faster: on the tutorial's ACAS Xu 35 s against 5 s, and on MNIST (2 images) 140 s against 38 s, with the same verdicts. Try it on larger networks, or where Marabou times out.",
          ],
        ]),
        subhead(
          "α,β-CROWN and ONNX files",
          info("Its ONNX reader is stricter than Marabou's. Before each query easyNNV gives it a copy of the network with SAME padding written out and fixed batch sizes in reshapes made flexible (same function), and switches its settings where its defaults are known to fail (matrix mode for convolutions; another branching heuristic for layers without a bias)."),
        ),
        p("Some networks still need changes it cannot make; such a query reports α,β-CROWN's error, and Marabou may still work."),
        subhead("Solver options"),
        defs([
          ["Threads", ["Marabou's ", code("--num-workers"), "."]],
          ["Query time limit", ["Per query (", code("--timeout"), "); the run's own limit still applies. α,β-CROWN's default is 360 s."]],
          ["Split and conquer", ["Marabou's ", code("--snc"), ": splits the input region; often faster on hard queries."]],
          ["Bound tightening", ["Marabou's ", code("--tightening-strategy"), ": deeppoly (default), sbt or none."]],
          ["Batch size", ["α,β-CROWN's ", code("--batch_size"), ": splits bounded at once. 64 suits the CPU; on a GPU, Settings suggests a value for its memory (e.g. 8192 for 16 GB)."]],
          ["Seed", [code("--seed"), " (either solver)."]],
        ]),
        subhead(
          "Versions",
          info("Marabou's latest release (2.0.0, April 2024) is x86-only for Python 3.8–3.11, so the image is x86 on Python 3.11; Apple Silicon runs it emulated, several times slower."),
        ),
        p(
          "Unpinned: the image is rebuilt daily with the newest Vehicle, Marabou and α,β-CROWN (its latest code; it pins its own PyTorch), and published only if its tests pass. ",
          code("--pull=always"),
          " fetches it at each start. Each image is tagged with its revision (e.g. ",
          code("2026-11-30-abc1234"),
          "; the α,β-CROWN versions add ",
          code("-abcrown"),
          " or ",
          code("-abcrown-gpu"),
          "), which run records name.",
        ),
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
          ["This machine only", ["Published on ", code("127.0.0.1"), " only."]],
          ["This page only", "Same-origin requests only; no CORS, so other sites are refused."],
          ["Host", ["Must be ", code("127.0.0.1:8765"), " or ", code("localhost:8765"), " (defeats DNS rebinding)."]],
          ["Key", "Made at each start and printed in the link; valid until easyNNV stops. Sent with every request; the server keeps only its SHA-256. Anyone who sees the link can use it until then."],
          ["Strict parsing", "JSON jobs only; repeated headers and chunked bodies refused; a refused request closes its connection."],
          ["Connections", "At most 32, each closed after 20 s without progress."],
        ]),
        subhead("Untrusted files", info("Vehicle and the solvers parse the files you give them. If a file came from someone else, the container is the wall.")),
        defs([
          ["No mounts", "Files are sent to the server, kept in a temporary folder and deleted after each run."],
          ["Locked down", "Unprivileged user, read-only filesystem, no Linux privileges, capped resources."],
          ["Safe formats", "ONNX without external data; datasets only as IDX."],
          ["Fixed commands", "The server builds the Vehicle command itself, without a shell; fixed solver list; plain names; it picks every file name."],
          ["Limits", "One run at a time, 200 MB of files per run (all files together), a time limit per run."],
        ]),
        subhead("The page"),
        defs([
          ["Plain text", "Vehicle's output is shown as text, never HTML."],
          ["Per-tab key", "Kept in this tab's sessionStorage; removed from the address bar at once."],
          ["Bundled libraries", "ONNX Runtime (for checking counterexamples) comes from the image at a fixed version."],
        ]),
        subhead("Known limits"),
        defs([
          ["Internet", ["The container may make outbound connections (Docker's default).", decision("accepted; blocking needs a longer command.")]],
          ["New releases", ["New Vehicle and Marabou releases, and α,β-CROWN's latest code, arrive within a day, after automated tests only.", decision("no waiting period.")]],
          ["The printed key", "Visible to anyone who can read the terminal or Docker's logs; they can already control Docker."],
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
            [code("--pull=always"), "Fetch the newest image (omit to start offline)."],
            [code("--platform=linux/amd64"), "The image is x86; other machines emulate it."],
            [[code("--init"), " ", code("--rm")], "Clean up processes; delete the container when it stops."],
            [code("-p 127.0.0.1:8765:8765"), "Only your machine can connect."],
            [
              [code("--read-only"), " ", code("--tmpfs …"), " ", code("--cap-drop=ALL"), " ", code("--security-opt=no-new-privileges")],
              "No writes outside /tmp, no privileges.",
            ],
            [[code("--memory"), " ", code("--cpus"), " ", code("--pids-limit")], "Resource caps."],
            [code("-e EASYNNV_HOST_PORT=…"), "Only with another host port (e.g. -p 127.0.0.1:9000:8765)."],
          ],
          "docs-defs-code",
        ),
        subhead("Server endpoints"),
        defs(
          [
            [code("GET /status"), "Versions, limits, solvers, busy. Also the tabs' heartbeat."],
            [code("POST /verify"), "A JSON job; the reply streams Vehicle's events, the query plans, then counterexamples and the outcome."],
            [code("POST /compile"), "The same job, compiled only: plans and query files."],
            [code("POST /shutdown"), "A tab is closing (key and tab id as the body)."],
          ],
          "docs-defs-code",
        ),
        p("Every other GET serves the page's files."),
      ],
    },
  ];

  sections.push(
    { id: "faq", body: [faq()] },
    {
      id: "estimate",
      title: "Estimate",
      body: [
        p(
          link(ESTIMATE, "Estimate"),
          " is an earlier, separate tool (deprecated): in-browser lower and upper bounds on the robust accuracy of ONNX models, from CROWN bounds and PGD attacks. It is fast but incomplete; easyNNV decides each property.",
        ),
      ],
    },
  );
  return docsPage({ header, sections, className: "docs-method docs-vehicle" });
}
