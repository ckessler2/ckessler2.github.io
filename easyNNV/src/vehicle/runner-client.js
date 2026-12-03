// Talks to the easyNNV app's server (runner/server.py) from the page it serves. Module state, so
// the connection and a running job survive re-renders and tab switches.
//
// The app is one Docker container: it serves this page and runs Vehicle and Marabou. At start
// it prints a link with a key (made at each start) in the fragment (#/verify?token=…), which this tab keeps in
// sessionStorage. On the public site (github.io) there is no app: Verify shows how to start it.

import { addressKey } from "./results.js";

import { buildCommand } from "./command.js";

export { IMAGE, imageRef, buildCommand, cliCommand, removeCommands } from "./command.js";
/** True when this page was served by the app (the server marks index.html), false on the public site. */
export const IN_APP = document.documentElement.dataset.app === "1";

export const START_COMMAND = buildCommand();
const HEARTBEAT_MS = 5_000; // notices a stopped app quickly; the app stops after 120 s without a tab
const CONNECT_RETRY_MS = 2_000;
const CONNECT_ATTEMPTS = 5;
const OUTPUT_LIMIT = 2_000_000; // characters of output kept

const listeners = new Set();
export const runner = {
  // connecting | connected | stopped (Stop pressed) | lost | no-token | wrong-token | off (public site)
  connection: IN_APP ? "connecting" : "off",
  error: null,
  info: null, // /status reply: versions, solvers, busy, …
  job: null, // { status: running|done|failed|cancelled, output, outcome, seconds, error }
};

function notify() {
  for (const listener of listeners) listener();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---- the key --------------------------------------------------------------------------------

function storage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The key from the link (removed from the address bar at once), else the one this tab kept. */
function loadToken() {
  const match = /[?&]token=([0-9a-f]{32})(?=&|$)/.exec(window.location.hash);
  if (match) {
    const hash = window.location.hash.replace(/[?&]token=[0-9a-f]{32}/, "");
    history.replaceState(null, "", window.location.pathname + window.location.search + hash);
    try {
      storage()?.setItem("easynnv-token", match[1]);
    } catch {
      /* the key then lasts until the page is reloaded */
    }
    return match[1];
  }
  try {
    const saved = storage()?.getItem("easynnv-token");
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
  } catch {
    /* no saved key */
  }
  return null;
}

const TOKEN = IN_APP ? loadToken() : null;
// Identifies this page load, so the app knows when the last open tab has gone.
const TAB = hex(crypto.getRandomValues(new Uint8Array(8)));
const HEADERS = { "X-EasyNNV-Token": TOKEN ?? "", "X-EasyNNV-Tab": TAB };

// ---- connection and heartbeat ---------------------------------------------------------------

let heartbeat = null;

async function fetchStatus() {
  const response = await fetch("/status", { headers: HEADERS, cache: "no-store" });
  if (response.status === 401) throw Object.assign(new Error("wrong key"), { kind: "wrong-token" });
  if (!response.ok) throw new Error(`the app replied ${response.status}`);
  return response.json();
}

async function connect() {
  if (!TOKEN) {
    runner.connection = "no-token";
    notify();
    return;
  }
  for (let attempt = 1; ; attempt++) {
    try {
      runner.info = await fetchStatus();
      runner.connection = "connected";
      heartbeat = setInterval(beat, HEARTBEAT_MS);
      notify();
      return;
    } catch (error) {
      if (error.kind || attempt >= CONNECT_ATTEMPTS) {
        runner.connection = error.kind ?? "lost";
        runner.error = error.message;
        notify();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, CONNECT_RETRY_MS));
    }
  }
}

// A heartbeat may fail once (a laptop waking from sleep, a brief network hiccup): the app is only
// treated as gone after this many failures in a row, or at once if it refuses the key.
const HEARTBEAT_FAILURES = 3;
let failedBeats = 0;

async function beat() {
  try {
    runner.info = await fetchStatus();
    failedBeats = 0;
    return; // still connected: nothing to redraw (a redraw would steal focus from the editor)
  } catch (error) {
    if (!error.kind && ++failedBeats < HEARTBEAT_FAILURES) return; // try again at the next beat
    failedBeats = 0;
    runner.connection = error.kind ?? "lost";
    runner.info = null;
    clearInterval(heartbeat);
  }
  notify();
}

// Tell the app this tab is done with it. sendBeacon cannot set headers, so the key and tab id are
// the body. The app stops once no tab is left; it waits 10 s first, so a reload reconnects.
function sendShutdown() {
  try {
    navigator.sendBeacon("/shutdown", new Blob([`${TOKEN} ${TAB}`], { type: "text/plain" }));
  } catch {
    /* the app's idle timeout is the backstop */
  }
}

window.addEventListener("pagehide", () => {
  if (runner.connection === "connected") sendShutdown();
});

/** Stop the app: cancel any job and tell it this tab is done (it stops unless another tab uses it). */
export function stopApp() {
  controller?.abort();
  clearInterval(heartbeat);
  if (runner.connection === "connected") sendShutdown();
  runner.connection = "stopped";
  runner.info = null;
  notify();
}

// ---- running a job --------------------------------------------------------------------------

let controller = null;

function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function append(text) {
  const job = runner.job;
  job.output += text;
  if (job.output.length > OUTPUT_LIMIT) job.output = "…\n" + job.output.slice(-OUTPUT_LIMIT);
}

/** One readable line of Full output for each of Vehicle's JSON events (or null). */
function describeEvent(event) {
  const c = event.contents;
  const key = (address) => addressKey(address);
  switch (event.tag) {
    case "VerificationStart":
      return "Verifying properties:";
    case "PropertyStart":
      return `  ${key(c)}`;
    case "QueryFinish":
      return `    query ${c[0].queryID}: ${c[1] ? "satisfiable (a solution was found)" : "unsatisfiable"}`;
    case "QueryError":
      return `    query ${c[0].queryID}: error: ${String(c[1]).split("\n")[0]}`;
    case "PropertyFinish":
      return `    ${key(c[0])} ${c[1] ? "holds" : "does not hold"}`;
    default:
      return null;
  }
}

function base64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Run `vehicle verify`.
 * job: { specification, networks: {name: {bytes}}, datasets: {name: {bytes, extension}},
 *        parameters: {name: value}, properties: [names; empty = all], timeout, solverOptions }
 * runner.job collects: output (Vehicle's warnings and errors), events (its JSON events), plans
 * ({property: {tree, queries}}: for the progress bar), assignments ({property: {variable: IDX bytes}}).
 */
export async function runJob(job, onOutput) {
  if (runner.job?.status === "running") return;
  runner.job = {
    solver: "Marabou",
    status: "running",
    output: "",
    events: [],
    plans: {},
    assignments: {},
    outcome: null,
    seconds: null,
    error: null,
  };
  notify();
  const body = {
    solver: "Marabou",
    solverOptions: job.solverOptions ?? {},
    specification: job.specification,
    timeout: job.timeout,
    networks: Object.fromEntries(
      Object.entries(job.networks).map(([name, f]) => [name, { data: bytesToBase64(f.bytes), extension: "onnx" }]),
    ),
    datasets: Object.fromEntries(
      Object.entries(job.datasets).map(([name, f]) => [name, { data: bytesToBase64(f.bytes), extension: f.extension }]),
    ),
    parameters: job.parameters,
    properties: job.properties ?? [],
  };
  controller = new AbortController();
  try {
    const response = await fetch("/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...HEADERS },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const reply = await response.json().catch(() => ({}));
      throw new Error(reply.error ?? `runner replied ${response.status}`);
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        const current = runner.job;
        if (event.type === "output") {
          append(event.text);
          onOutput?.();
        } else if (event.type === "vehicle") {
          current.events.push(event.event);
          const line = describeEvent(event.event);
          if (line) append(line + "\n");
          onOutput?.();
        } else if (event.type === "plan") {
          current.plans[event.property] = { tree: event.tree, queries: event.queries };
          onOutput?.();
        } else if (event.type === "assignments") {
          current.assignments[event.property] = Object.fromEntries(
            Object.entries(event.variables).map(([name, data]) => [name, base64ToBytes(data)]),
          );
        } else if (event.type === "done") {
          runner.job.outcome = event.outcome;
          runner.job.seconds = event.seconds;
          runner.job.exitCode = event.exitCode;
        }
      }
    }
    runner.job.status = runner.job.outcome ? "done" : "failed";
    if (!runner.job.outcome) runner.job.error = "The app stopped before the job finished.";
  } catch (error) {
    if (error.name === "AbortError") {
      runner.job.status = "cancelled";
    } else {
      runner.job.status = "failed";
      runner.job.error = error.message === "Failed to fetch" ? "Could not reach the app." : error.message;
      if (runner.connection === "connected") beat(); // find out now whether the app has stopped
    }
  } finally {
    controller?.abort(); // make sure the stream is closed, so the runner stops the job
    controller = null;
    notify();
  }
}

// ---- your folder (mounted at /work; runner.info.folder) -----------------------------------------

async function folderRequest(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { ...HEADERS, ...(options.headers ?? {}) }, cache: "no-store" });
  if (!response.ok) {
    const reply = await response.json().catch(() => ({}));
    throw new Error(reply.error ?? `the app replied ${response.status}`);
  }
  return response;
}

/** The .vcl, .onnx and .idx files in your folder: [{ path, size }]. */
export async function listFolder() {
  return (await (await folderRequest("/files")).json()).files;
}

/** One file from your folder, as bytes. */
export async function readFolderFile(path) {
  return new Uint8Array(await (await folderRequest(`/file?path=${encodeURIComponent(path)}`)).arrayBuffer());
}

/** Save a specification (.vcl) into your folder. */
export async function saveFolderFile(path, text) {
  await folderRequest(`/file?path=${encodeURIComponent(path)}`, { method: "PUT", headers: { "Content-Type": "text/plain" }, body: text });
}

/** Closing the stream is how a job is cancelled: the runner notices within seconds and stops it. */
export function cancelJob() {
  controller?.abort();
}


if (IN_APP) connect();
