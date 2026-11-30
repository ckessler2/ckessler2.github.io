// The page's reading of a real run (src/vehicle/results.js on the smoke test's event stream), so
// a change in Vehicle's JSON events fails the image build instead of quietly breaking the page.
// node runner/check_parser.mjs EVENTS_FILE [Marabou|alpha-beta-CROWN]
// (EVENTS_FILE: newline-delimited JSON, as the app streams it.)
import { readFileSync } from "node:fs";
import { jobResults } from "../src/vehicle/results.js";

const job = { status: "done", output: "", events: [], plans: {}, assignments: {} };
for (const line of readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean)) {
  const e = JSON.parse(line);
  if (e.type === "output") job.output += e.text;
  else if (e.type === "vehicle") job.events.push(e.event);
  else if (e.type === "plan") job.plans[e.property] = { tree: e.tree, queries: e.queries };
  else if (e.type === "assignments") {
    job.assignments[e.property] = Object.fromEntries(Object.entries(e.variables).map(([k, v]) => [k, Buffer.from(v, "base64")]));
  }
}
const solver = process.argv[3] ?? "Marabou";
job.solver = solver;
const { properties, error, progress, strict } = jobResults(job);
// The example network is f(x) = relu(x0 + x1) + relu(x0 - x1) on [0, 1]^2: a counterexample to
// "f(x) <= 1.5" is any such x with f(x) > 1.5 (solvers find different ones).
const relu = (v) => Math.max(0, v);
const x = JSON.parse(by_raw(properties) ?? "null");
function by_raw(list) {
  return list.find((p) => p.name === "belowOneAndAHalf")?.values[0]?.raw;
}
const breaks =
  Array.isArray(x) && x.length === 2 && x.every((v) => v >= -1e-6 && v <= 1 + 1e-6) && relu(x[0] + x[1]) + relu(x[0] - x[1]) > 1.5 - 1e-6;
const by = Object.fromEntries(properties.map((p) => [p.name, p]));
const ok =
  !error &&
  by.belowTwoAndAHalf?.verdict === "proved" &&
  by.belowOneAndAHalf?.verdict === "false" &&
  /counterexample/.test(by.belowOneAndAHalf.message) &&
  by.belowOneAndAHalf.message.startsWith(solver === "Marabou" ? "Marabou" : "α,β-CROWN") &&
  breaks &&
  progress.total === 2 &&
  progress.done === 2 &&
  // Marabou has no strict inequalities, so Vehicle warns that it relaxes them.
  (solver !== "Marabou" || strict.size === 2);
console.log(ok ? "parser ok:" : "parser FAILED:", JSON.stringify({ properties, error, progress, strict: [...strict] }).slice(0, 600));
process.exit(ok ? 0 : 1);
