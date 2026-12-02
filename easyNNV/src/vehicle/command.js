// The command that starts easyNNV (the landing page's command builder, and the restart hint in the
// app). Kept free of browser APIs so the unit tests can load it.

export const IMAGE = "ghcr.io/ckessler2/easynnv-runner";
export const COMMAND_DEFAULTS = { variant: "marabou", memory: 4, cpus: 2, port: 8765, version: "latest", pull: true, sudo: false, open: false, os: "Linux" };

/**
 * The image's variants (runner/Dockerfile), one solver each: marabou (the default), abcrown
 * (alpha-beta-CROWN on the CPU) and abcrown-gpu (on an NVIDIA GPU). The others carry the same tags
 * as marabou with their suffix appended (latest-abcrown, 2026-11-30-abc1234-abcrown-gpu).
 */
export const VARIANT_SUFFIX = { marabou: "", abcrown: "-abcrown", "abcrown-gpu": "-abcrown-gpu" };
/** Docker's label on every easyNNV image (the Dockerfile's LABEL), for removing them all. */
export const IMAGE_LABEL = "org.opencontainers.image.source=https://github.com/ckessler2/ckessler2.github.io";

export function imageRef(version = "latest", variant = "marabou") {
  const v = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(version ?? "") ? version.replace(/-abcrown(-gpu)?$/, "") : "latest";
  const suffix = VARIANT_SUFFIX[variant] ?? "";
  return v === "latest" && !suffix ? IMAGE : `${IMAGE}:${v}${suffix}`;
}

/** The start command for the given settings (see COMMAND_DEFAULTS); the landing page builds it. */
export function buildCommand(settings = {}) {
  const o = { ...COMMAND_DEFAULTS, ...settings };
  const port = Number.isInteger(o.port) && o.port >= 1024 && o.port <= 65535 ? o.port : 8765;
  return [
    o.sudo ? "sudo docker run" : "docker run",
    "--rm --init",
    o.pull ? "--pull=always" : "",
    "--platform=linux/amd64",
    `-p 127.0.0.1:${port}:8765`,
    port !== 8765 ? `-e EASYNNV_HOST_PORT=${port}` : "",
    `--read-only --tmpfs /tmp:size=${Math.max(2, Math.floor(o.memory / 2))}g`,
    "--cap-drop=ALL --security-opt=no-new-privileges",
    `--memory=${o.memory}g --cpus=${o.cpus} --pids-limit=256`,
    o.variant === "abcrown-gpu" ? "--gpus all" : "",
    imageRef(o.version, o.variant),
    o.open ? OPENER[o.os] ?? OPENER.Linux : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * With open on: Docker's output passes through a loop that prints each line and opens the browser
 * at the line holding the link (the server prints it alone, indented; read trims it). The key stays
 * in Docker's output, as without the loop. os: Linux, Mac or Windows (PowerShell).
 */
const OPENER = {
  Linux: `| while read -r l; do printf '%s\\n' "$l"; case "$l" in http://*) (xdg-open "$l" >/dev/null 2>&1 &);; esac; done`,
  Mac: `| while read -r l; do printf '%s\\n' "$l"; case "$l" in http://*) open "$l";; esac; done`,
  Windows: "| ForEach-Object { $_; if ($_ -match '^\\s*(http://\\S+)') { Start-Process $Matches[1] } }",
};

/**
 * Commands that free the disk space afterwards: remove the image these settings start, then any
 * old easyNNV versions left by updates (untagged images with easyNNV's label only).
 */
export function removeCommands(settings = {}) {
  const o = { ...COMMAND_DEFAULTS, ...settings };
  const docker = o.sudo ? "sudo docker" : "docker";
  return [`${docker} image rm ${imageRef(o.version, o.variant)}`, `${docker} image prune -f --filter "label=${IMAGE_LABEL}"`];
}
