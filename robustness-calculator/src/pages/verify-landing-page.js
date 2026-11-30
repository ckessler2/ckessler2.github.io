// easyNNV on the public site: what it is, and how to start it (Windows or Linux), with settings
// that shape the start command. The app itself runs in Docker and serves its own copy of this
// site, where this tab is the editor (vehicle-page.js).

import { el, code, link } from "../components/prose.js";
import { copyButton, info } from "../components/ui.js";
import { docsPage, pageTitle, cards, defs, bullets, callout, p } from "../components/docs-layout.js";
import { buildCommand, COMMAND_DEFAULTS } from "../vehicle/runner-client.js";

const METHOD = "#/verify-method";
const STORE = "easynnv-command";

const external = (href, text) => {
  const a = link(href, text);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
};

function loadSettings() {
  try {
    return { ...COMMAND_DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") };
  } catch {
    return { ...COMMAND_DEFAULTS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch {
    /* settings last for this visit */
  }
}

/** The start command with its settings: memory, CPUs, port, version, updates, sudo (Linux only). */
function commandBuilder(os) {
  const settings = loadSettings();
  const box = el("div", "cmd-builder");
  const form = el("div", "cmd-settings");
  const text = el("code", "vw-command-text is-full");
  const line = el("div", "vw-command landing-command");
  line.append(text, copyButton(() => text.textContent));

  const update = () => {
    text.textContent = buildCommand({ ...settings, sudo: os === "Linux" && settings.sudo });
    saveSettings(settings);
  };
  const field = (label, control, help) => {
    const wrap = el("label", "cmd-field");
    wrap.append(el("span", "cmd-label", label), control);
    if (help) wrap.append(info(help));
    form.append(wrap);
  };
  const select = (key, options, format) => {
    const node = document.createElement("select");
    for (const value of options) {
      const option = el("option", "", format(value));
      option.value = String(value);
      option.selected = settings[key] === value;
      node.append(option);
    }
    node.addEventListener("change", () => {
      settings[key] = Number(node.value);
      update();
    });
    return node;
  };
  const toggle = (key) => {
    const node = document.createElement("input");
    node.type = "checkbox";
    node.checked = !!settings[key];
    node.addEventListener("change", () => {
      settings[key] = node.checked;
      update();
    });
    return node;
  };
  const textInput = (key, width, parse, valid) => {
    const node = document.createElement("input");
    node.type = "text";
    node.size = width;
    node.value = String(settings[key]);
    node.addEventListener("input", () => {
      const ok = valid(node.value.trim());
      node.classList.toggle("is-invalid", !ok);
      if (ok) {
        settings[key] = parse(node.value.trim());
        update();
      }
    });
    return node;
  };

  field("Memory", select("memory", [2, 4, 8, 16], (gb) => `${gb} GB`), "Larger datasets need more. Docker Desktop must allow at least this much (Settings → Resources).");
  field("CPUs", select("cpus", [1, 2, 4, 8], (n) => String(n)));
  field(
    "Port",
    textInput("port", 5, Number, (v) => /^\d+$/.test(v) && Number(v) >= 1024 && Number(v) <= 65535),
    "Change it if 8765 is taken. The printed link follows.",
  );
  field(
    "Version",
    textInput("version", 18, (v) => v, (v) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(v)),
    "latest, or a revision such as 2026-11-30-abc1234 (named in run records) to repeat a run exactly.",
  );
  field("Check for updates", toggle("pull"), "Fetch the newest version at each start. Turn off to start offline.");
  if (os === "Linux") field("sudo", toggle("sudo"), "Needed unless your user is in the docker group.");

  update();
  box.append(form, line);
  return box;
}

function steps(os) {
  const install =
    os === "Windows"
      ? [
          "Install ",
          external("https://docs.docker.com/desktop/setup/install/windows-install/", "Docker Desktop"),
          " ",
          info("Keep the WSL 2 option. Start Docker Desktop and wait for “Engine running”. On WSL errors, run wsl --update in PowerShell."),
        ]
      : [
          "Install ",
          external("https://docs.docker.com/engine/install/", "Docker Engine"),
          " ",
          info("Check it works with: docker run hello-world. If that needs sudo, turn on sudo below."),
        ];
  return bullets(
    [
      install,
      [os === "Windows" ? "Run in PowerShell:" : "Run in a terminal:", commandBuilder(os)],
      "Open the link it prints (the first start downloads 650 MB).",
      "Pick an example under Open, then press Verify.",
      "Close the tab to stop.",
    ],
    { ordered: true, className: "docs-steps" },
  );
}

function quickStart() {
  // One panel, rebuilt on switching, so both systems share the saved settings.
  const panel = el("div", "landing-steps");
  const tabs = el("div", "segmented landing-os");
  tabs.setAttribute("role", "tablist");
  const initial = /win/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "") ? "Windows" : "Linux";
  const buttons = ["Windows", "Linux"].map((name) => {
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
    }
    panel.replaceChildren(steps(name));
  }
  show(initial);
  return [
    tabs,
    panel,
    callout(
      [
        "Mac: install ",
        external("https://docs.docker.com/desktop/setup/install/mac-install/", "Docker Desktop"),
        " and follow the Linux steps. Apple Silicon runs it emulated, so slower.",
      ],
      "note",
    ),
  ];
}

export function renderVerifyLanding() {
  const header = [
    pageTitle("easyNNV", [
      "A web frontend for ",
      external("https://vehicle-lang.readthedocs.io/", "Vehicle"),
      ", running in Docker on your computer.",
    ]),
    cards([
      { title: "What", text: ["Write Vehicle specifications; ", external("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"), " proves or refutes each property."] },
      { title: "Needs", text: "Docker only." },
      { title: "Where", text: "Your computer. Nothing is uploaded." },
      { title: "Until", text: "You close its tab." },
    ]),
  ];

  const sections = [
    { id: "quick-start", title: "Quick start", body: quickStart() },
    {
      id: "features",
      title: "Features",
      body: [
        defs([
          ["Editor", "Write or open a .vcl file, or pick one of 15 examples (14 from the Vehicle tutorial)."],
          ["Inputs", "Networks, datasets and parameters the specification declares; choose properties and a time limit."],
          ["Results", "One row per property, with Vehicle's full output."],
          ["Counterexamples", "Images are drawn and re-checked with the network."],
          ["Run records", "Versions, input hashes, verdicts and a command that repeats the run."],
        ]),
      ],
    },
    {
      id: "trouble",
      title: "Troubleshooting",
      body: [
        defs([
          ["docker not found / no daemon", "Start Docker Desktop, or the Docker service (sudo systemctl start docker)."],
          ["Port already allocated", "Close the other easyNNV tab, or change the port above."],
          ["“Open the link from the terminal”", "Use the full link it printed; it holds a one-time key."],
        ]),
      ],
    },
    {
      id: "privacy",
      title: "Privacy and security",
      body: [
        bullets([
          "Listens only on your computer (127.0.0.1).",
          "Only the tab opened from the printed link can use it; other websites are refused.",
          "Files are deleted after each run, and the container when it stops.",
        ]),
        p("Details: ", link(METHOD, "Method"), "."),
      ],
    },
  ];

  return docsPage({ header, sections, className: "docs-method docs-vehicle docs-landing" });
}
