// vehicle_web_gui on the public site: how to start it on Windows, Mac or Linux. The start command is fixed;
// checkboxes add your folder, opening the browser and training. The app itself runs in Docker and serves
// its own copy of this site, where this tab is the editor (vehicle-page.js).

import { el, link } from "../components/prose.js";
import { copyButton, info } from "../components/ui.js";
import { docsPage, bullets } from "../components/docs-layout.js";
import { buildCommand, removeCommands } from "../vehicle/runner-client.js";

const external = (href, text) => {
  const a = link(href, text);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
};

/** The start command for this system, with its options. */
function startCommand(os) {
  const chosen = { os, folder: false, open: false, train: false };
  const size = () => (chosen.train ? "about 380 MB (2 GB on disk)" : "about 90 MB (650 MB on disk)");
  const wait = el("p", "cmd-wait");
  const box = el("div", "cmd-builder");
  const text = el("code", "vw-command-text is-full");
  const line = el("div", "vw-command landing-command");
  const copy = copyButton(() => text.textContent);
  copy.classList.add("is-primary"); // the page's main action
  line.append(text, copy);
  const options = el("div", "cmd-settings");
  const toggle = (key, label, help) => {
    const wrap = el("label", "cmd-field");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => {
      chosen[key] = box.checked;
      text.textContent = buildCommand(chosen);
      wait.textContent = `First start: downloads ${size()}. Later starts take a few seconds.`;
    });
    wrap.append(box, el("span", "cmd-label", label), info(help));
    options.append(wrap);
  };
  toggle(
    "folder",
    "Use this folder",
    `Run the command in the folder that holds your specifications and networks: vehicle_web_gui can then open them, and save specifications there (it sees only this folder, at /work).${os === "Linux" ? " The container then runs as your user, so the files it saves are yours." : ""}`,
  );
  toggle("open", "Open in browser", "Opens the link in your browser when vehicle_web_gui is ready. The command passes Docker's output through a short loop that spots the link.");
  toggle("train", "Training", "Uses the larger image with PyTorch, which adds a Train button: it changes a network's weights so that a property holds more often. Runs on the CPU.");
  text.textContent = buildCommand(chosen);
  wait.textContent = `First start: downloads ${size()}. Later starts take a few seconds.`;
  box.append(options, line, wait);
  return box;
}

function steps(os) {
  const install =
    os === "Mac"
      ? [
          "Install and start ",
          external("https://docs.docker.com/desktop/setup/install/mac-install/", "Docker Desktop"),
          " ",
          info("Docker Desktop must be running whenever you start vehicle_web_gui. On Apple Silicon (M1 and later) the image runs emulated, so it is slower."),
        ]
      : os === "Windows"
      ? [
          "Install and start ",
          external("https://docs.docker.com/desktop/setup/install/windows-install/", "Docker Desktop"),
          " ",
          info(
            "Keep the WSL 2 option. Docker Desktop must be running whenever you start vehicle_web_gui: open it and wait for “Engine running”. On WSL errors, run wsl --update. Lighter: Docker Engine inside WSL 2 (no Docker Desktop); then follow the Linux steps in a WSL terminal.",
          ),
        ]
      : [
          "Install ",
          external("https://docs.docker.com/engine/install/", "Docker Engine"),
          " ",
          info("Docker Engine is the plain, command-line Docker; Docker Desktop is not needed. Check it with: docker run hello-world. If that needs sudo, put sudo before docker in the commands below, or add yourself to the docker group."),
        ];
  const removeText = el("code", "vw-command-text is-full", removeCommands().join("\n"));
  const removeLine = el("div", "vw-command landing-command landing-remove");
  removeLine.append(removeText, copyButton(() => removeText.textContent));
  return bullets(
    [
      install,
      [os === "Windows" ? "Run in PowerShell:" : "Run in a terminal:", startCommand(os)],
      [
        "Open the link it prints when it is ready ",
        info("http://127.0.0.1:8765/#/verify?token=…: the token is a key made at each start, valid until vehicle_web_gui stops. On the first start, wait for the download."),
      ],
      "Close the tab to stop.",
      [
        "To remove vehicle_web_gui from your computer, run: ",
        info("Docker keeps the image after vehicle_web_gui stops, so the next start is quick; updates also leave old versions behind. This removes every vehicle_web_gui image (old versions and the training image too), and nothing else."),
        removeLine,
      ],
    ],
    { ordered: true, className: "docs-steps" },
  );
}

function quickStart() {
  // One panel, rebuilt on switching.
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

export function renderVerifyLanding() {
  return docsPage({
    sections: [
      { id: "quick-start", body: quickStart() },
    ],
    className: "docs-method docs-vehicle docs-landing",
  });
}
