// The page's reading of a real run (src/vehicle/results.js on the smoke test's event stream), so
// a change in Vehicle's JSON events fails the image build instead of quietly breaking the page.
// node runner/check_parser.mjs EVENTS_FILE (newline-delimited JSON, as the app streams it)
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
const { properties, error, progress, strict } = jobResults(job);
const by = Object.fromEntries(properties.map((p) => [p.name, p]));
const ok =
  !error &&
  by.belowTwoAndAHalf?.verdict === "proved" &&
  by.belowOneAndAHalf?.verdict === "false" &&
  /counterexample/.test(by.belowOneAndAHalf.message) &&
  by.belowOneAndAHalf.values[0]?.text === "[0.75, 0.75]" &&
  progress.total === 2 &&
  progress.done === 2 &&
  strict.size === 2;
console.log(ok ? "parser ok:" : "parser FAILED:", JSON.stringify({ properties, error, progress, strict: [...strict] }).slice(0, 600));
process.exit(ok ? 0 : 1);
