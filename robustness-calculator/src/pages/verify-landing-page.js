// Verify on the public site: what the app is, and how to start it on Windows or Linux.
// The app itself (editor, examples, results) runs in Docker on the user's machine and serves its
// own copy of this site, where the Verify tab is the editor (see vehicle-page.js).

import { el, code, link } from "../components/prose.js";
import { copyButton } from "../components/ui.js";
import { docsPage, pageTitle, inShort, cards, defs, bullets, subhead, callout, p } from "../components/docs-layout.js";
import { START_COMMAND } from "../vehicle/runner-client.js";

const METHOD = "#/verify-method";

function commandBlock(text = START_COMMAND) {
  const box = el("div", "vw-command landing-command");
  box.append(el("code", "vw-command-text is-full", text), copyButton(() => text));
  return box;
}

const external = (href, text) => {
  const a = link(href, text);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
};

/** Steps 3 to 5, the same on every system. */
const commonSteps = [
  [
    "The first start downloads easyNNV (about 650 MB; later starts only fetch what changed). When the terminal says ",
    el("strong", "", "Open this link in your browser"),
    ", open the link below it (Ctrl+click, or copy it into the address bar). It holds a one-time key for this session.",
  ],
  "In easyNNV, open the Verify tab if it isn't showing, choose an example under Open (the tiny network takes a second), and press Verify.",
  "To stop, close the tab: easyNNV stops within 10 seconds and Docker removes the container. Ctrl+C in the terminal stops it too.",
];

function quickStart() {
  const windows = bullets(
    [
      [
        "Install ",
        external("https://docs.docker.com/desktop/setup/install/windows-install/", "Docker Desktop for Windows"),
        " (keep the WSL 2 option it suggests) and start it. Wait until it shows ",
        el("em", "", "Engine running"),
        ".",
      ],
      ["Open PowerShell or Windows Terminal and run this command (one line):", commandBlock()],
      ...commonSteps,
    ],
    { ordered: true, className: "docs-steps" },
  );
  const linux = bullets(
    [
      [
        "Install ",
        external("https://docs.docker.com/engine/install/", "Docker Engine"),
        " for your distribution, and check it works with ",
        code("docker run hello-world"),
        " (add yourself to the ",
        code("docker"),
        " group, or put ",
        code("sudo"),
        " in front of the commands).",
      ],
      ["Run this command in a terminal (one line):", commandBlock()],
      ...commonSteps,
    ],
    { ordered: true, className: "docs-steps" },
  );

  const tabs = el("div", "segmented landing-os");
  tabs.setAttribute("role", "tablist");
  const panels = { Windows: windows, Linux: linux };
  const initial = /win/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "") ? "Windows" : "Linux";
  const buttons = Object.keys(panels).map((name) => {
    const b = el("button", "", name);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => show(name));
    tabs.append(b);
    return [name, b];
  });
  function show(name) {
    for (const [key, b] of buttons) {
      b.classList.toggle("is-active", key === name);
      b.setAttribute("aria-selected", String(key === name));
      panels[key].hidden = key !== name;
    }
  }
  show(initial);
  return [
    tabs,
    windows,
    linux,
    callout(
      [
        "On a Mac, install ",
        external("https://docs.docker.com/desktop/setup/install/mac-install/", "Docker Desktop for Mac"),
        " and follow the Linux steps from step 2. Apple Silicon Macs run easyNNV under emulation (Marabou is built for x86 only): it works, but several times more slowly.",
      ],
      "note",
    ),
  ];
}

export function renderVerifyLanding() {
  const header = [
    pageTitle(
      "easyNNV Verify",
      "Prove properties of neural networks with Vehicle and Marabou, in an app that runs on your own computer.",
    ),
    inShort(
      cards([
        {
          title: "What it is",
          text: [
            "Complete verification: write a ",
            external("https://vehicle-lang.readthedocs.io/", "Vehicle"),
            " specification and ",
            external("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"),
            " proves each property or finds a counterexample.",
          ],
        },
        { title: "What you need", text: "Docker and one command. No Python, Vehicle or Marabou to install." },
        { title: "Where it runs", text: "In one Docker container on your computer, with its own copy of this site. Your models never leave it." },
        { title: "How long it lives", text: "Until you close its tab. Nothing keeps running afterwards." },
      ]),
      p(
        "Estimate (the other tab) needs no install and runs right here, but it is incomplete: some points stay unknown. Verify decides them.",
      ),
    ),
  ];

  const sections = [
    {
      id: "quick-start",
      title: "Quick start",
      summary: "Install Docker, run one command, open the link it prints.",
      body: quickStart(),
    },
    {
      id: "features",
      title: "What you can do",
      summary: "An editor for Vehicle specifications beside their results.",
      body: [
        defs([
          ["Write or open", "Write a .vcl specification, open one from your computer, or pick one of 15 examples: a tiny network and 14 from the Vehicle tutorial (ACAS Xu, Iris, MNIST and Fashion-MNIST robustness, networks before and after property-driven training, a wind controller)."],
          ["Give it inputs", "Each network, dataset and parameter the specification declares gets an input; choose which properties to check and a time limit."],
          ["Read the results", "One row per property (proved, counterexample, time limit), with Vehicle's full output a click away."],
          ["See counterexamples", "Image counterexamples are drawn beside the original image, and easyNNV runs the network on them to confirm that its answer changes."],
          ["Repeat a run", "A run record (JSON) holds the inputs' fingerprints, every version, the verdicts and a command that repeats the run with exactly the same tools."],
        ]),
      ],
    },
    {
      id: "options",
      title: "Options",
      summary: "Change the command to give easyNNV more memory, another port, or to start without internet.",
      body: [
        defs([
          [
            "More memory",
            [
              "Change ",
              code("--memory=4g"),
              " to, say, ",
              code("--memory=8g"),
              " for larger datasets. On Windows and Mac, Docker Desktop must have that much (Settings → Resources).",
            ],
          ],
          [
            "Another port",
            [
              "If port 8765 is taken, use ",
              code("-p 127.0.0.1:9000:8765 -e EASYNNV_HOST_PORT=9000"),
              " instead of ",
              code("-p 127.0.0.1:8765:8765"),
              "; the printed link follows. Keep the ",
              code("127.0.0.1:"),
              " part, so only your own computer can connect.",
            ],
          ],
          [
            "Without internet",
            [
              "Once downloaded, easyNNV needs no internet, except to fetch the tutorial examples. Leave out ",
              code("--pull=always"),
              " to start without checking for a newer version.",
            ],
          ],
          ["Versions", "Every start fetches the newest easyNNV, Vehicle and Marabou (rebuilt daily). Run records name the exact version, so a result can be repeated later."],
        ]),
      ],
    },
    {
      id: "trouble",
      title: "If something goes wrong",
      summary: "The usual first-start problems, and what to do.",
      body: [
        defs([
          [
            [code("docker"), " is not found, or cannot connect to the Docker daemon"],
            "Docker isn't installed or isn't running: start Docker Desktop (Windows, Mac), or the Docker service (Linux: sudo systemctl start docker).",
          ],
          ["Port is already allocated", "easyNNV (or something else) is already using port 8765: close the other easyNNV tab, or use another port (see Options)."],
          ["The page says to open the link from the terminal", "Open the full link easyNNV printed, not just 127.0.0.1:8765: the key is in the link. Each start prints a new one."],
          ["WSL errors on Windows", ["Update WSL with ", code("wsl --update"), " in PowerShell, then restart Docker Desktop."]],
          ["Slow on a Mac", "Apple Silicon runs easyNNV under emulation; small examples still take seconds, large ones minutes."],
        ]),
      ],
    },
    {
      id: "privacy",
      title: "Privacy and security",
      summary: "Everything stays on your computer, and only the tab you opened can use easyNNV.",
      body: [
        bullets([
          "easyNNV listens only on your own computer (127.0.0.1), not your network.",
          "Only the tab you opened from the printed link can run verifications: it holds the one-time key, and easyNNV refuses requests from any other website.",
          "Models, datasets and specifications stay in the container and are deleted after each run; the container is deleted when it stops.",
          "The container runs as an unprivileged user with a read-only filesystem, no Linux privileges and capped resources.",
        ]),
        p("The Method tab explains the design and every security measure: ", link(METHOD, "How Verify works"), "."),
      ],
    },
  ];

  return docsPage({ header, sections, className: "docs-method docs-vehicle docs-landing" });
}
