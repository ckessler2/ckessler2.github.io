// easyNNV on the public site: what it is, and how to start it (Windows or Linux), with settings
// that shape the start command. The app itself runs in Docker and serves its own copy of this
// site, where this tab is the editor (vehicle-page.js).

import { el, link } from "../components/prose.js";
import { copyButton, info } from "../components/ui.js";
import { docsPage, bullets, defs } from "../components/docs-layout.js";
import { software, questions } from "../app/site-data.js";
import { buildCommand, COMMAND_DEFAULTS } from "../vehicle/runner-client.js";

const STORE = "easynnv-command";
// The image's variants (runner/Dockerfile), their download sizes, and how long the first start
// takes to download them (at 50 Mbit/s).
const FIRST_START = {
  marabou: "First start: downloads 650 MB, about 2 minutes at 50 Mbit/s. Later starts take a few seconds.",
  abcrown: "First start: downloads about 3 GB, about 8 minutes at 50 Mbit/s. Later starts take a few seconds.",
};
const VARIANTS = [
  ["marabou", "Marabou (650 MB)"],
  ["abcrown", "Marabou + α,β-CROWN (about 3 GB)"],
];
const ABCROWN_NOTE =
  "α,β-CROWN version: about 3 GB to download, needs 8 GB of memory, and runs α,β-CROWN on the CPU. Marabou is included; pick the solver per run.";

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

/** The start command with its settings: solvers, memory, CPUs, port, version, updates, sudo (Linux only). */
function commandBuilder(os) {
  const settings = loadSettings();
  const box = el("div", "cmd-builder");
  const form = el("div", "cmd-settings");
  const text = el("code", "vw-command-text is-full");
  const line = el("div", "vw-command landing-command");
  const copy = copyButton(() => text.textContent);
  copy.classList.add("is-primary"); // the page's main action
  line.append(text, copy);

  const note = el("p", "cmd-note", ABCROWN_NOTE);
  const wait = el("p", "cmd-wait");
  const update = () => {
    text.textContent = buildCommand({ ...settings, sudo: os === "Linux" && settings.sudo });
    note.hidden = settings.variant !== "abcrown";
    wait.textContent = FIRST_START[settings.variant] ?? FIRST_START.marabou;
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
    node.dataset.key = key;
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

  const variant = document.createElement("select");
  for (const [value, text] of VARIANTS) {
    const option = el("option", "", text);
    option.value = value;
    option.selected = settings.variant === value;
    variant.append(option);
  }
  variant.addEventListener("change", () => {
    settings.variant = variant.value;
    if (settings.variant === "abcrown" && settings.memory < 8) {
      settings.memory = 8; // PyTorch needs room; the note says so
      form.querySelector("select[data-key=memory]").value = "8";
    }
    update();
  });
  field(
    "Solvers",
    variant,
    "Marabou: exact and light; the fastest on small networks like the tutorial's. α,β-CROWN: built for larger networks; here it runs on the CPU and is slower on small ones. Its version is a far larger download, needs 8 GB of memory, and includes Marabou too; you choose per run.",
  );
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
  box.append(form, note, line, wait);
  return box;
}

function steps(os) {
  const install =
    os === "Windows"
      ? [
          "Install ",
          external("https://docs.docker.com/desktop/setup/install/windows-install/", "Docker Desktop"),
          " ",
          info(
            "Keep the WSL 2 option, start it and wait for “Engine running”. On WSL errors, run wsl --update. Lighter: Docker Engine inside WSL 2 (no Docker Desktop); then follow the Linux steps in a WSL terminal.",
          ),
        ]
      : [
          "Install ",
          external("https://docs.docker.com/engine/install/", "Docker Engine"),
          " ",
          info("Docker Engine is the plain, command-line Docker; Docker Desktop is not needed. Check it with: docker run hello-world. If that needs sudo, turn on sudo below."),
        ];
  return bullets(
    [
      install,
      [os === "Windows" ? "Run in PowerShell:" : "Run in a terminal:", commandBuilder(os)],
      [
        "Open the link it prints when it is ready ",
        info("http://127.0.0.1:8765/#/verify?token=…, with a one-time key made when easyNNV starts. On the first start, wait for the download (see above)."),
      ],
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
  return [tabs, panel];
}

/** Version, licence, maintainer and so on, from index.html's schema.org data. */
function quickFacts() {
  const app = software();
  const date = app.dateModified
    ? new Date(`${app.dateModified}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : "";
  const box = el("section", "docs-short landing-facts");
  box.setAttribute("aria-label", "Quick facts");
  box.append(
    el("p", "docs-eyebrow", "Quick facts"),
    defs([
      ["What", "A web interface for Vehicle, the neural network specification language."],
      [
        "How",
        [
          external("https://vehicle-lang.readthedocs.io/", "Vehicle"),
          " compiles each property into queries; ",
          external("https://github.com/NeuralNetworkVerification/Marabou", "Marabou"),
          " proves them or finds a counterexample (",
          external("https://github.com/Verified-Intelligence/alpha-beta-CROWN", "α,β-CROWN"),
          " optional).",
        ],
      ],
      ["Runs in", "Docker, on your own computer (Windows, Linux, macOS)."],
      ["Licence", ["Open source, ", external("https://github.com/ckessler2/ckessler2.github.io/blob/main/robustness-calculator/LICENSE", "MIT"), "."]],
      ["Maintainer", [external(app.maintainer?.url ?? "https://ckessler2.github.io/", app.maintainer?.name ?? "Colin Kessler"), "."]],
      ["Version", `${app.softwareVersion ?? "rolling"}${date ? `, released ${date}` : ""}; the image is rebuilt daily with the newest Vehicle and Marabou.`],
      ["Source", [external(app.codeRepository ?? "https://github.com/ckessler2/ckessler2.github.io", "GitHub"), " · ", external("./llms.txt", "llms.txt"), " (directions for machines)"]],
    ]),
  );
  return box;
}

function screenshot() {
  const figure = el("figure", "landing-shot");
  const img = document.createElement("img");
  img.src = "./screenshot.png";
  img.alt = "easyNNV: a Vehicle specification in the editor, with Marabou's verdicts beside it (one property proved, one with a counterexample).";
  img.width = 1280;
  img.height = 746;
  img.loading = "lazy";
  figure.append(img, el("figcaption", "", "The easyNNV editor and results, in your browser."));
  return figure;
}

function faq() {
  return questions().map(({ question, answer }) => {
    const item = el("div", "landing-faq");
    item.append(el("h3", "docs-h3", question), el("p", "", answer));
    return item;
  });
}

export function renderVerifyLanding() {
  return docsPage({
    sections: [
      { id: "facts", body: [quickFacts()] },
      { id: "quick-start", body: quickStart() },
      { id: "screenshot", body: [screenshot()] },
      { id: "faq", title: "Questions and answers", body: faq() },
    ],
    className: "docs-method docs-vehicle docs-landing",
  });
}
