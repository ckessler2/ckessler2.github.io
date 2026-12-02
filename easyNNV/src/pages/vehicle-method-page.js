import { el, code, link } from "../components/prose.js";
import { info } from "../components/ui.js";
import { docsPage, pageTitle, defs, bullets, subhead, callout, p, table } from "../components/docs-layout.js";
import { START_COMMAND } from "../vehicle/runner-client.js";
import { questions } from "../app/site-data.js";
import { sizeSection } from "./about-size.js";

// easyNNV About page (route verify-method): features, use, results, solvers, how it works, security,
// troubleshooting, reference, what is inside (site only), FAQ and Estimate. "On this page" lists the
// sections. The roadmap and open questions live in README.md.

const IN_APP = document.documentElement.dataset.app === "1";
const decision = (text) => callout([el("strong", "", "Decision: "), text], "decision");
const QUICK_START = "https://ckessler2.github.io/easyNNV/#/verify";
const ESTIMATE = "https://ckessler2.github.io/Estimate/";
const MARABOU = "https://github.com/NeuralNetworkVerification/Marabou";
const ABCROWN = "https://github.com/Verified-Intelligence/alpha-beta-CROWN";

/** The questions and answers (from index.html's schema.org data), in one disclosure. */
function faq() {
  const box = el("details", "landing-faq");
  box.append(el("summary", "", "FAQ"));
  for (const { question, answer } of questions()) box.append(el("h3", "", question), el("p", "", answer));
  return box;
}

/** A screenshot of the app, on the public site only (inside the app it would show itself). */
function screenshot() {
  if (IN_APP) return [];
  const figure = el("figure", "landing-shot");
  const img = document.createElement("img");
  img.src = "./screenshot.png";
  img.alt = "easyNNV: a Vehicle specification in the editor, with the verifier's verdicts beside it (one property proved, one with a counterexample).";
  img.width = 1200;
  img.height = 630;
  img.loading = "lazy";
  figure.append(img, el("figcaption", "", "The easyNNV editor and results, in your browser."));
  return [figure];
}

export function renderVehicleMethodPage() {
  const header = [
    pageTitle("About easyNNV", [
      "A web interface for ",
      link("https://vehicle-lang.readthedocs.io/", "Vehicle"),
      ". Vehicle compiles your specification into queries; a verifier (",
      link(MARABOU, "Marabou"),
      " or ",
      link(ABCROWN, "α,β-CROWN"),
      ") proves or refutes each one.",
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
          ["Inputs", "The networks, datasets and parameters the specification declares."],
          ["Results", "One row per property, a progress bar, and Vehicle's full output."],
          ["Queries", "Compile to see each property's solver queries as a tree, coloured live as they are solved."],
          ["Solvers", "Marabou, or α,β-CROWN on the CPU or an NVIDIA GPU, each with its main options."],
          ["Counterexamples", "Shown as values; images are drawn and re-checked with the network."],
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
            ["Start it with one ", code("docker run"), " command (", link(QUICK_START, "Get started"), ") and open the link it prints."],
            ["Write a ", code(".vcl"), " specification, or pick an example under Open."],
            ["Give each ", code("@network"), ", ", code("@dataset"), " and ", code("@parameter"), " its input in the toolbar."],
            "Choose properties and, under Settings, the time limit and solver options. Press Verify, or Compile to see the queries without solving them.",
            "Close the tab to stop easyNNV (within 10 s); a reload keeps it running.",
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
          ["? unknown", "The solver could not decide, or reported an error; the row says which."],
          ["○ pending · – not checked", "Not reported yet; or the run stopped before this property."],
        ]),
        defs([
          [
            ["≤ badge ", info("Marabou has no strict inequalities, so Vehicle relaxes x < y to x ≤ y. Verdicts are exact up to the solver's tolerance, but a counterexample may lie exactly on the boundary.")],
            "Strict inequalities (<) were relaxed to ≤ for Marabou.",
          ],
          ["Datasets", "A property over a dataset is checked per element and shown as one row, e.g. “robust: 41 proved · 2 counterexamples”."],
          ["Queries", "Each property becomes solver queries joined by and / or. The bar counts them; the Queries view colours each as it is solved, and a click shows its file."],
          ["Errors", "Vehicle's errors replace the rows, with a button to jump to the line. Full output keeps everything."],
          ["Images", "Matrix counterexamples are drawn beside the dataset image; Check with the network confirms the network's answer changes."],
          ["Run record", "A JSON file with the specification, input hashes, versions, limits, verdicts and a command to repeat the run."],
        ]),
        callout("After an edit, the old result is dimmed until you verify again.", "note"),
      ],
    },
    {
      id: "solvers",
      title: "Solvers",
      body: [
        p("easyNNV comes in three versions with one solver each and the same interface; pick one under Solver in the start command."),
        table(
          ["", "Marabou (default)", "α,β-CROWN, CPU", "α,β-CROWN, NVIDIA GPU"],
          [
            ["Download", "650 MB", "About 3 GB", "About 12 GB"],
            ["Memory", "4 GB is enough for the examples", "8 GB or more", "8 GB or more"],
            ["Needs", "Docker", "Docker", "An NVIDIA GPU (GTX 900 to RTX 40 series) and a recent driver; NVIDIA's container toolkit on Linux, or Docker Desktop with WSL 2 on Windows. Not on Macs."],
          ],
        ),
        defs([
          [link(MARABOU, "Marabou"), "An exact (SMT-based) verifier. Light, and the fastest on small networks such as the tutorial's."],
          [
            [
              link(ABCROWN, "α,β-CROWN"),
              " ",
              info("On the tutorial's networks it gave Marabou's verdicts but was slower (ACAS Xu 35 s against 5 s; MNIST 140 s against 38 s), because each query first starts PyTorch. easyNNV runs it through an adapter that rewrites each query and network into the form it reads, and switches its settings where its defaults are known to fail."),
            ],
            "Bound propagation with branch and bound (winner of VNN-COMP 2021–2025), built for larger networks. The GPU version uses your NVIDIA GPU; the CPU version runs anywhere.",
          ],
        ]),
        subhead("Options (Settings)"),
        defs([
          ["Time limit", "For the whole run, with either solver."],
          ["Query time limit", ["Per query (", code("--timeout"), "); α,β-CROWN's default is 360 s."]],
          ["Threads · Split and conquer · Bound tightening", ["Marabou's ", code("--num-workers"), ", ", code("--snc"), " and ", code("--tightening-strategy"), "."]],
          ["Batch size", ["α,β-CROWN's ", code("--batch_size"), ": 64 suits the CPU; on a GPU, Settings suggests a value for its memory."]],
          ["Seed", [code("--seed"), ", for either solver."]],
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
            ["The image holds Vehicle, one solver, this page and a small Python server, which serves the page at ", code("http://127.0.0.1:8765"), " and runs Vehicle for it, like JupyterLab."],
          ],
          [
            "Offline",
            "The page and its libraries come from the image; only the tutorial examples under Open are downloaded from GitHub when chosen.",
          ],
          [
            "Vehicle's output",
            ["easyNNV runs ", code("vehicle --json verify"), " (or ", code("compile queries"), ") and reads its events, query plans and saved counterexamples."],
          ],
          [
            "Lifetime",
            "Waits 10 minutes for its link to be opened; stops 10 s after the last tab closes, or 2 minutes after the last tab was heard from. After each run, every process the run started is killed and its files deleted.",
          ],
          [
            ["Versions ", info("Marabou's latest release (2.0.0, April 2024) is x86-only, for Python 3.8–3.11, so every image is x86 on Python 3.11; Apple Silicon runs it emulated, several times slower.")],
            ["The images are rebuilt daily with the newest Vehicle and solver, and published only if their tests pass. Each is tagged with its revision (e.g. ", code("2026-11-30-abc1234"), ", with ", code("-abcrown"), " or ", code("-abcrown-gpu"), " for α,β-CROWN), which run records name."],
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
          ["Key", "Made at each start, printed in the link and valid until easyNNV stops; the server keeps only its SHA-256."],
          ["Strict parsing", "JSON jobs only; repeated headers and chunked bodies refused; at most 32 connections."],
        ]),
        subhead("Untrusted files", info("Vehicle and the solvers parse the files you give them. If a file came from someone else, the container is the wall.")),
        defs([
          ["Locked down", "Unprivileged user, read-only filesystem, no Linux privileges, capped resources, no folders mounted."],
          ["Fixed commands", "The server builds every command itself, without a shell, and picks every file name."],
          ["Limits", "ONNX without external data; datasets only as IDX; 200 MB of files per run; one run at a time."],
          ["The page", "Output is shown as text, never HTML; the key stays in this tab's sessionStorage."],
        ]),
        subhead("Known limits"),
        defs([
          ["Internet", ["The container may make outbound connections (Docker's default).", decision("accepted; blocking needs a longer command.")]],
          ["New releases", ["New Vehicle, Marabou and α,β-CROWN code arrives within a day, after automated tests only.", decision("no waiting period.")]],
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
          ["could not select device driver … [[gpu]]", "The GPU version needs NVIDIA's container toolkit; or choose the CPU version."],
          ["Port already allocated", ["Close the other easyNNV tab, or change the port (", link(QUICK_START, "Get started"), ")."]],
          ["“Open the link from the terminal”", "Use the full link it printed; it holds the key."],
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
            [code("--pull=always"), "Fetch the newest image (omit to start offline)."],
            [code("--platform=linux/amd64"), "The image is x86; other machines emulate it."],
            [[code("--init"), " ", code("--rm")], "Clean up processes; delete the container when it stops."],
            [code("-p 127.0.0.1:8765:8765"), "Only your machine can connect."],
            [[code("--read-only"), " ", code("--tmpfs …"), " ", code("--cap-drop=ALL"), " ", code("--security-opt=no-new-privileges")], "No writes outside /tmp, no privileges."],
            [[code("--memory"), " ", code("--cpus"), " ", code("--pids-limit")], "Resource caps."],
            [code("--gpus all"), "The GPU version only: lets the container use your NVIDIA GPU."],
            [code("-e EASYNNV_HOST_PORT=…"), "Only with another host port (e.g. -p 127.0.0.1:9000:8765)."],
            [code("| while read -r l; …"), "Only with Open in browser: prints Docker's output and opens the link when it appears (ForEach-Object on Windows)."],
          ],
          "docs-defs-code",
        ),
        subhead("Server endpoints"),
        defs(
          [
            [code("GET /status"), "Versions, limits, solvers, busy. Also the tabs' heartbeat."],
            [code("POST /verify"), "A JSON job; the reply streams Vehicle's events, query plans, counterexamples and the outcome."],
            [code("POST /compile"), "The same job, compiled only: plans and query files."],
            [code("POST /shutdown"), "A tab is closing (key and tab id as the body)."],
          ],
          "docs-defs-code",
        ),
      ],
    },
  ];

  if (!IN_APP) sections.push({ id: "inside", title: "Inside easyNNV", body: [sizeSection()] });
  sections.push(
    { id: "faq", toc: "FAQ", body: [faq()] },
    {
      id: "estimate",
      title: "Estimate",
      body: [
        p(
          link(ESTIMATE, "Estimate"),
          " is an earlier, separate tool (deprecated): in-browser lower and upper bounds on the robust accuracy of ONNX models. It is fast but incomplete; easyNNV decides each property.",
        ),
      ],
    },
  );
  return docsPage({ header, sections, className: "docs-method docs-vehicle", toc: true });
}
