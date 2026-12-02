// Reads a job's results from Vehicle's JSON events (`vehicle --json verify`), its plans and the
// counterexamples it saved, into the shape the page draws: one entry per property (or dataset
// element, e.g. robust!3), with per-query statuses and progress. Warnings and errors come from
// Vehicle's text output (parseVehicleOutput).

import { parseVehicleOutput } from "./output.js";
import { parseIdx } from "./counterexample.js";

/**
 * "robust" or "robust!3": a property as Vehicle prints it, with its dataset indices in reverse
 * (its PropertyAddress Pretty instance). The server keys plans and query files the same way.
 */
export function addressKey(address) {
  const indices = [...(address?.propertyIndices ?? [])].reverse();
  return indices.length ? `${address.propertyName}!${indices.join("!")}` : address?.propertyName;
}

function planQueries(tree) {
  if (!tree) return [];
  if (tree.kind === "query") return [tree];
  return (tree.children ?? []).flatMap(planQueries);
}

/** False only if the plan's queries all look for a witness; otherwise they look for a counterexample. */
function negatedPlan(tree) {
  const queries = planQueries(tree);
  return !queries.length || queries.some((q) => q.negated);
}

function nested(dims, values, offset = 0) {
  if (dims.length <= 1) return Array.from(values.subarray(offset, offset + (dims[0] ?? values.length)));
  const step = dims.slice(1).reduce((a, b) => a * b, 1);
  return Array.from({ length: dims[0] }, (_, i) => nested(dims.slice(1), values, offset + i * step));
}

const round = (x) => (Number.isInteger(x) ? String(x) : String(Number(x.toPrecision(6))));

/** A saved variable (IDX bytes) as { name, raw, text }: raw is JSON (drawn as an image if a matrix). */
export function assignmentValue(name, bytes) {
  const idx = parseIdx(bytes);
  if (!idx) return { name, raw: "(unreadable)", text: "(unreadable)" };
  const array = idx.dims.length === 0 ? idx.values[0] : nested(idx.dims, idx.values);
  const raw = JSON.stringify(array);
  const short = idx.values.length <= 12 || (idx.dims.length === 1 && idx.values.length <= 64);
  const text = short
    ? JSON.stringify(array, (_, v) => (typeof v === "number" ? Number(round(v)) : v)).replace(/,/g, ", ")
    : `shape [${idx.dims.join(", ")}]`;
  return { name, raw, text };
}

/**
 * {
 *   properties: [{ name, verdict: running|proved|false|unknown, message, done, total, values, errors }],
 *   strict, warnings, error, verifying,
 *   progress: { done, total },         // queries (a decided property counts as complete)
 *   queries: { key: { id: status } },  // running | sat | unsat | error
 * }
 */
const SOLVER_NAMES = { "alpha-beta-CROWN": "α,β-CROWN" };

export function jobResults(job) {
  const solver = SOLVER_NAMES[job?.solver] ?? job?.solver ?? "Marabou";
  const text = parseVehicleOutput(job?.output ?? "");
  const events = job?.events ?? [];
  const plans = job?.plans ?? {};
  const verifying = events.some((e) => e.tag === "VerificationStart");
  const props = new Map();
  const queries = {};
  const prop = (key) => {
    if (!props.has(key)) {
      props.set(key, { name: key, verdict: "running", message: "", done: 0, total: plans[key]?.queries ?? 0, values: [], errors: [] });
    }
    return props.get(key);
  };
  const setQuery = (address, status) => {
    const key = addressKey(address.property);
    (queries[key] ??= {})[address.queryID] = status;
    return prop(key);
  };
  for (const event of events) {
    const c = event.contents;
    if (event.tag === "PropertyStart") prop(addressKey(c));
    else if (event.tag === "QueryStart") setQuery(c, "running");
    else if (event.tag === "QueryFinish") setQuery(c[0], c[1] ? "sat" : "unsat").done++;
    else if (event.tag === "QueryError") {
      const p = setQuery(c[0], "error");
      p.done++;
      p.errors.push(String(c[1]));
    } else if (event.tag === "PropertyFinish") {
      const p = prop(addressKey(c[0]));
      const negated = negatedPlan(plans[p.name]?.tree);
      p.verdict = c[1] ? "proved" : "false";
      p.message = c[1]
        ? negated
          ? `${solver} proved no counterexample exists`
          : `${solver} found a witness`
        : negated
          ? `${solver} found a counterexample`
          : `${solver} proved no witness exists`;
    }
  }
  for (const p of props.values()) {
    if (p.verdict === "running" && p.errors.length && !(job?.status === "running")) {
      // A solver that ran out of time (e.g. its per-query limit) leaves the property undecided.
      p.verdict = p.errors.every((e) => /timed out|timeout/i.test(e)) ? "timeout" : "unknown";
      p.message = p.errors[0].split("\n")[0];
    }
    const saved = job?.assignments?.[p.name];
    if (saved) p.values = Object.entries(saved).map(([name, bytes]) => assignmentValue(name, bytes));
  }

  let done = 0;
  let total = 0;
  for (const [key, plan] of Object.entries(plans)) {
    total += plan.queries;
    const p = props.get(key);
    if (p && p.verdict !== "running") done += plan.queries;
    else if (p) done += Math.min(p.done, plan.queries);
  }

  return {
    properties: [...props.values()],
    strict: text.strict,
    warnings: text.warnings,
    // An error before verification starts (syntax, types, inputs) stops everything; errors
    // during it belong to single queries (e.g. Marabou running out of memory).
    error: verifying ? null : text.error,
    verifying,
    progress: { done, total },
    queries,
  };
}
