// easyNNV on the public site: what it is, and how to start it (Windows or Linux), with settings
// that shape the start command. The app itself runs in Docker and serves its own copy of this
// site, where this tab is the editor (vehicle-page.js).

import { el, link } from "../components/prose.js";
import { copyButton, info } from "../components/ui.js";
import { docsPage, bullets } from "../components/docs-layout.js";
import { questions } from "../app/site-data.js";
import { buildCommand, removeCommands, COMMAND_DEFAULTS } from "../vehicle/runner-client.js";

const STORE = "easynnv-command-v2"; // v2: saved settings from before (e.g. sudo on) start fresh
// The image's variants (runner/Dockerfile), their download sizes, and how long the first start
// takes to download them (at 50 Mbit/s).
const FIRST_START = {
  marabou: "First start: downloads 650 MB, about 2 minutes at 50 Mbit/s. Later starts take a few seconds.",
  abcrown: "First start: downloads about 3 GB, about 8 minutes at 50 Mbit/s. Later starts take a few seconds.",
  "abcrown-gpu": "First start: downloads about 12 GB, about 32 minutes at 50 Mbit/s. Later starts take a few seconds.",
};
const VARIANTS = [
  ["marabou", "Marabou (650 MB)"],
  ["abcrown", "α,β-CROWN, CPU (about 3 GB)"],
  ["abcrown-gpu", "α,β-CROWN, NVIDIA GPU (about 12 GB)"],
];
const NOTES = {
  abcrown: "α,β-CROWN on the CPU: about 3 GB to download and 8 GB of memory. It has no Marabou; for that, choose Marabou.",
  "abcrown-gpu":
    "α,β-CROWN on an NVIDIA GPU: about 12 GB to download and 8 GB of memory. Needs an NVIDIA GPU from the GTX 900 to the RTX 40 series (not yet RTX 50) and a recent driver; on Linux also NVIDIA's container toolkit, on Windows Docker Desktop with WSL 2. Without these, Docker will not start it: choose the CPU version instead. It has no Marabou.",
};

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

/** The start command with its settings: solver, memory, CPUs, port, version, updates, sudo (Linux only). */
function commandBuilder(os, onChange = () => {}) {
  const settings = loadSettings();
  const box = el("div", "cmd-builder");
  const form = el("div", "cmd-settings");
  const text = el("code", "vw-command-text is-full");
  const line = el("div", "vw-command landing-command");
  const copy = copyButton(() => text.textContent);
  copy.classList.add("is-primary"); // the page's main action
  line.append(text, copy);

  const note = el("p", "cmd-note");
  const wait = el("p", "cmd-wait");
  // Macs have no NVIDIA GPUs: there the GPU version is not offered (the saved choice is kept for
  // the other systems' tabs, and the CPU version is used here instead).
  const variantHere = () => (os === "Mac" && settings.variant === "abcrown-gpu" ? "abcrown" : settings.variant);
  const update = () => {
    const chosen = { ...settings, variant: variantHere(), sudo: os === "Linux" && settings.sudo };
    text.textContent = buildCommand(chosen);
    note.textContent = NOTES[chosen.variant] ?? "";
    note.hidden = !NOTES[chosen.variant];
    wait.textContent = FIRST_START[chosen.variant] ?? FIRST_START.marabou;
    saveSettings(settings);
    onChange(chosen);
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
  for (const [value, text] of VARIANTS.filter(([v]) => !(os === "Mac" && v === "abcrown-gpu"))) {
    const option = el("option", "", text);
    option.value = value;
    option.selected = variantHere() === value;
    variant.append(option);
  }
  variant.addEventListener("change", () => {
    settings.variant = variant.value;
    if (settings.variant.startsWith("abcrown") && settings.memory < 8) {
      settings.memory = 8; // PyTorch needs room; the note says so
      form.querySelector("select[data-key=memory]").value = "8";
    }
    update();
  });
  field(
    "Solver",
    variant,
    "Each version of easyNNV has one solver. Marabou: exact and light; the fastest on small networks like the tutorial's. α,β-CROWN: built for larger networks; a far larger download that needs 8 GB of memory. On the CPU it is slower than Marabou on small networks; the GPU version needs an NVIDIA GPU.",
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
    os === "Mac"
      ? [
          "Install and start ",
          external("https://docs.docker.com/desktop/setup/install/mac-install/", "Docker Desktop"),
          " ",
          info("Docker Desktop must be running whenever you start easyNNV. On Apple Silicon (M1 and later) the image runs emulated, so it is slower."),
        ]
      : os === "Windows"
      ? [
          "Install and start ",
          external("https://docs.docker.com/desktop/setup/install/windows-install/", "Docker Desktop"),
          " ",
          info(
            "Keep the WSL 2 option. Docker Desktop must be running whenever you start easyNNV: open it and wait for “Engine running”. On WSL errors, run wsl --update. Lighter: Docker Engine inside WSL 2 (no Docker Desktop); then follow the Linux steps in a WSL terminal.",
          ),
        ]
      : [
          "Install ",
          external("https://docs.docker.com/engine/install/", "Docker Engine"),
          " ",
          info("Docker Engine is the plain, command-line Docker; Docker Desktop is not needed. Check it with: docker run hello-world. If that needs sudo, turn on sudo below."),
        ];
  // Step 5 removes what step 2 downloaded, so it follows the chosen solver (and sudo).
  const removeText = el("code", "vw-command-text is-full");
  const removeLine = el("div", "vw-command landing-command landing-remove");
  removeLine.append(removeText, copyButton(() => removeText.textContent));
  const builder = commandBuilder(os, (chosen) => {
    removeText.textContent = removeCommands(chosen).join("\n");
  });
  return bullets(
    [
      install,
      [os === "Windows" ? "Run in PowerShell:" : "Run in a terminal:", builder],
      [
        "Open the link it prints when it is ready ",
        info("http://127.0.0.1:8765/#/verify?token=… (with your port, if you changed it): the token is a key made at each start, valid until easyNNV stops. On the first start, wait for the download (see above)."),
      ],
      "Close the tab to stop.",
      [
        "To remove easyNNV from your computer, run: ",
        info("Docker keeps the image after easyNNV stops, so the next start is quick; updates also leave old versions behind. The first command removes this version; the second removes old easyNNV versions, and nothing else."),
        removeLine,
      ],
    ],
    { ordered: true, className: "docs-steps" },
  );
}

function quickStart() {
  // One panel, rebuilt on switching, so both systems share the saved settings.
  const panel = el("div", "landing-steps");
  const tabs = el("div", "segmented landing-os");
  tabs.setAttribute("role", "tablist");
  const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
  const initial = /win/i.test(platform) ? "Windows" : /mac/i.test(platform) ? "Mac" : "Linux";
  const buttons = ["Windows", "Mac", "Linux"].map((name) => {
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

/** The questions and answers, in one disclosure. */
function faq() {
  const box = el("details", "landing-faq");
  box.append(el("summary", "", "FAQ"));
  for (const { question, answer } of questions()) box.append(el("h3", "", question), el("p", "", answer));
  return box;
}

export function renderVerifyLanding() {
  return docsPage({
    sections: [
      { id: "quick-start", body: quickStart() },
      { id: "faq", body: [faq()] },
    ],
    className: "docs-method docs-vehicle docs-landing",
  });
}
