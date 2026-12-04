// Tutorial test: runs every example under Open (the Vehicle tutorial's, fetched from GitHub at the
// pinned commit, and the built-in one) through the image, as the page does, and checks each gives
// the verdicts it lists (its `expect`: how many properties, or dataset elements, hold and fail).
// Catches a new Vehicle or Marabou release that breaks or changes a tutorial example.
//   node runner/tutorial_test.mjs IMAGE   (about 10 minutes; needs Docker and GitHub)

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { EXAMPLES, fetchExample } from "../src/vehicle/examples.js";

const IMAGE = process.argv[2];
if (!IMAGE) throw new Error("usage: node runner/tutorial_test.mjs IMAGE");
const PORT = 8765;
const URL = `http://127.0.0.1:${PORT}`;
const TAB = randomBytes(8).toString("hex");
const name = `vehicle-web-gui-tutorial-${randomBytes(4).toString("hex")}`;
const here = new globalThis.URL(".", import.meta.url).pathname;

// Local examples are read from this folder instead of the page's address.
globalThis.fetch = ((original) => async (url, ...rest) =>
  String(url).startsWith("./")
    ? new Response(readFileSync(here + ".." + String(url).slice(1)))
    : original(url, ...rest))(globalThis.fetch);

execFileSync("docker", ["run", "-d", "--rm", "--name", name, "-p", `127.0.0.1:${PORT}:8765`, "--platform=linux/amd64",
  "--init", "--read-only", "--tmpfs", "/tmp:size=2g", "--cap-drop=ALL", "--security-opt=no-new-privileges",
  "--memory=4g", "--cpus=2", "--pids-limit=256", "-e", "VEHICLE_WEB_GUI_IDLE_TIMEOUT=900", IMAGE]);
let token = null;
for (let i = 0; i < 60 && !token; i++) {
  token = /token=([0-9a-f]{32})/.exec(execFileSync("docker", ["logs", name]).toString())?.[1];
  if (!token) await new Promise((r) => setTimeout(r, 1000));
}
if (!token) throw new Error("the app printed no link");
const headers = { Origin: URL, "X-Vehicle-Web-Gui-Token": token, "X-Vehicle-Web-Gui-Tab": TAB };

const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const failures = [];
try {
  for (const example of EXAMPLES) {
    const started = Date.now();
    const loaded = await fetchExample(example);
    const body = {
      solver: "Marabou",
      specification: loaded.specification,
      timeout: loaded.timeout ?? 900,
      networks: Object.fromEntries(Object.entries(loaded.networks).map(([n, f]) => [n, { data: base64(f.bytes), extension: "onnx" }])),
      datasets: Object.fromEntries(Object.entries(loaded.datasets).map(([n, f]) => [n, { data: base64(f.bytes), extension: f.extension }])),
      parameters: loaded.parameters,
      properties: loaded.properties ?? [],
    };
    const reply = await fetch(`${URL}/verify`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const events = (await reply.text()).split("\n").filter(Boolean).map((line) => JSON.parse(line));
    const finished = events.filter((e) => e.type === "vehicle" && e.event.tag === "PropertyFinish").map((e) => e.event.contents[1]);
    const done = events.find((e) => e.type === "done");
    const got = { holds: finished.filter(Boolean).length, fails: finished.filter((ok) => !ok).length };
    const ok = reply.ok && done?.outcome === "finished" && done.exitCode === 0 &&
      got.holds === example.expect?.holds && got.fails === example.expect?.fails;
    const seconds = Math.round((Date.now() - started) / 1000);
    console.log(`${ok ? "PASS" : "FAIL"} ${example.title}: ${got.holds} hold, ${got.fails} fail (expected ${example.expect?.holds}, ${example.expect?.fails}) · ${seconds} s`);
    if (!ok) {
      failures.push(example.title);
      const text = events.filter((e) => e.type === "output").map((e) => e.text).join("");
      console.log(`     ${reply.status} ${JSON.stringify(done)}\n     ${text.slice(-1500).replace(/\n/g, "\n     ")}`);
    }
  }
} finally {
  execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
}
console.log(failures.length ? `\n${failures.length} example(s) failed` : "\nAll examples gave their expected verdicts.");
process.exit(failures.length ? 1 : 0);
