// Talks to the vehicle_web_gui app's server (runner/server.py) from the page it serves. Module state, so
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
const HEARTBEAT_FAILURES = 3;
const OUTPUT_LIMIT = 2_000_000; // characters of output kept

const listeners = new Set();
export const runner = {
  // connecting | connected | stopped (Stop pressed) | lost | no-token | wrong-token | off (public site)
  connection: IN_APP ? "connecting" : "off",
  error: null,
  info: null, // /status reply: versions, folder, …
  job: null, // { status: running|done|failed|cancelled, output, outcome, seconds, error }
};

function notify() {
  for (const listener of listeners) listener();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---- the key, the connection and the heartbeat ----------------------------------------------

/** The key from the link (then removed from the address bar), else the one this tab kept. */
function loadToken() {
  const match = /[?&]token=([0-9a-f]{32})/.exec(window.location.hash);
  try {
    if (!match) return sessionStorage.getItem("vehicle-web-gui-token");
    history.replaceState(null, "", window.location.hash.replace(match[0], ""));
    sessionStorage.setItem("vehicle-web-gui-token", match[1]);
  } catch {
    /* no storage: the key lasts until the page is reloaded */
  }
  return match?.[1] ?? null;
}

const TOKEN = IN_APP ? loadToken() : null;
// Identifies this page load, so the app knows when the last open tab has gone.
const TAB = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
const HEADERS = { "X-Vehicle-Web-Gui-Token": TOKEN ?? "", "X-Vehicle-Web-Gui-Tab": TAB };

// Asks /status every 5 s. The app counts as gone after 3 failures in a row (a laptop waking from
// sleep can miss one), or at once if it refuses the key. Redraws only when the connection changes,
// so the editor keeps its focus.
let heartbeat = null;
let failures = 0;

async function beat() {
  let lost;
  try {
    const response = await fetch("/status", { headers: HEADERS, cache: "no-store" });
    if (response.status === 401) lost = "wrong-token";
    else if (!response.ok) throw new Error(`the app replied ${response.status}`);
    else {
      runner.info = await response.json();
      failures = 0;
      if (runner.connection === "connected") return;
      runner.connection = "connected";
    }
  } catch (error) {
    runner.error = error.message;
    if (++failures < HEARTBEAT_FAILURES) return;
    lost = "lost";
  }
  if (lost) {
    runner.connection = lost;
    runner.info = null;
    clearInterval(heartbeat);
  }
  notify();
}

function connect() {
  if (!TOKEN) {
    runner.connection = "no-token";
    return notify();
  }
  beat();
  heartbeat = setInterval(beat, HEARTBEAT_MS);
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
 *        parameters: {name: value}, properties: [names; empty = all], timeout,
 *        mode: verify | compile | train, train: {epochs, batch, learningRate, logic} }
 * runner.job collects: output (Vehicle's warnings and errors), events (its JSON events), plans
 * ({property: {tree, queries, negated}}: progress, wording and the query graph),
 * queries ({property: {query number: text}}, after Compile), assignments ({property: {variable: IDX bytes}}),
 * epochs ([{epoch, loss, seconds}]) and trained ({network: ONNX bytes}) after Train.
 */
export async function runJob(job, onOutput) {
  if (runner.job?.status === "running") return;
  runner.job = {
    mode: job.mode ?? "verify",
    status: "running",
    output: "",
    events: [],
    plans: {},
    assignments: {},
    queries: {},
    epochs: [],
    trained: {},
    outcome: null,
    seconds: null,
    error: null,
  };
  notify();
  const body = {
    mode: job.mode ?? "verify",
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
    ...(job.train ? { train: job.train } : {}),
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
          current.plans[event.property] = { tree: event.tree, queries: event.queries, negated: event.negated };
          onOutput?.();
        } else if (event.type === "query") {
          (current.queries[event.property] ??= {})[event.id] = event.text;
        } else if (event.type === "assignments") {
          current.assignments[event.property] = Object.fromEntries(
            Object.entries(event.variables).map(([name, data]) => [name, base64ToBytes(data)]),
          );
        } else if (event.type === "train") {
          if (event.event.event === "start") current.epochCount = event.event.epochs;
          if (event.event.event === "epoch") {
            current.epochs.push(event.event);
            append(`Epoch ${event.event.epoch}: loss ${event.event.loss}\n`);
          }
          onOutput?.();
        } else if (event.type === "trained") {
          current.trained[event.network] = base64ToBytes(event.data);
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
export async function saveFolderFile(path, content) {
  const type = typeof content === "string" ? "text/plain" : "application/octet-stream";
  await folderRequest(`/file?path=${encodeURIComponent(path)}`, { method: "PUT", headers: { "Content-Type": type }, body: content });
}

/** Closing the stream is how a job is cancelled: the runner notices within seconds and stops it. */
export function cancelJob() {
  controller?.abort();
}


if (IN_APP) connect();
