// The commands that start vehicle_web_gui, use it from scripts, and remove it (Get started, the About
// page and the app's restart hint). Kept free of browser APIs so the unit tests can load it.

export const IMAGE = "ghcr.io/ckessler2/vehicle-web-gui";
/** Docker's label on every vehicle_web_gui image (the Dockerfile's LABEL), for removing them all. */
export const IMAGE_LABEL = "org.opencontainers.image.source=https://github.com/ckessler2/ckessler2.github.io";

/** The image at a tag: latest, a revision (2026-11-30-abc1234) or a Vehicle release (vehicle-0.30.0). */
export function imageRef(version = "latest") {
  const v = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(version ?? "") ? version : "latest";
  return v === "latest" ? IMAGE : `${IMAGE}:${v}`;
}

// Your folder at /work. On Linux the container then runs as you, so it can save there; Docker
// Desktop (Windows, Mac) handles that itself.
const mount = (os) => ['-v "${PWD}:/work"', os === "Linux" ? '--user "$(id -u):$(id -g)"' : ""];

/**
 * With open on: Docker's output passes through a loop that prints each line and opens the browser
 * at the line holding the link (the server prints it alone, indented; read trims it). The key stays
 * in Docker's output, as without the loop.
 */
const OPENER = {
  Linux: `| while read -r l; do printf '%s\\n' "$l"; case "$l" in http://*) (xdg-open "$l" >/dev/null 2>&1 &);; esac; done`,
  Mac: `| while read -r l; do printf '%s\\n' "$l"; case "$l" in http://*) open "$l";; esac; done`,
  Windows: "| ForEach-Object { $_; if ($_ -match '^\\s*(http://\\S+)') { Start-Process $Matches[1] } }",
};

/** The start command. os: Linux, Mac or Windows (PowerShell); folder: use the current folder; open: open the browser. */
export function buildCommand({ os = "Linux", folder = false, open = false, version = "latest" } = {}) {
  return [
    "docker run --rm --init --pull=always --platform=linux/amd64 -p 127.0.0.1:8765:8765",
    "--read-only --tmpfs /tmp:size=2g --cap-drop=ALL --security-opt=no-new-privileges",
    "--memory=4g --cpus=2 --pids-limit=256",
    ...(folder ? mount(os) : []),
    imageRef(version),
    open ? OPENER[os] ?? OPENER.Linux : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Command-line mode, for scripts and CI: verify in the current folder; exits 1 if a property fails. */
export function cliCommand({ os = "Linux", version = "latest", args = "--specification spec.vcl --network f:model.onnx" } = {}) {
  return ["docker run --rm --platform=linux/amd64", ...mount(os), "-w /work", imageRef(version), "vehicle-web-gui-verify", args, "--solver Marabou"]
    .filter(Boolean)
    .join(" ");
}

/** Commands that free the disk space afterwards: the image, then old versions left by updates. */
export function removeCommands() {
  return [`docker image rm ${IMAGE}`, `docker image prune -f --filter "label=${IMAGE_LABEL}"`];
}
