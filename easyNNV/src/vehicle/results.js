// Reads a job's results from Vehicle's JSON events (`vehicle --json verify`), its plans (query counts) and the
// counterexamples it saved, into the shape the page draws: one entry per property (or dataset
// element, e.g. robust!3), with progress. Warnings and errors come from Vehicle's text output
// (parseVehicleOutput).

import { parseVehicleOutput } from "./output.js";

const IDX_TYPES = {
  0x08: [1, (v, o) => v.getUint8(o)],
  0x09: [1, (v, o) => v.getInt8(o)],
  0x0b: [2, (v, o) => v.getInt16(o)],
  0x0c: [4, (v, o) => v.getInt32(o)],
  0x0d: [4, (v, o) => v.getFloat32(o)],
  0x0e: [8, (v, o) => v.getFloat64(o)],
};

/** An IDX file (how Vehicle saves counterexamples) as { dims, values }, or null if it is not one. */
export function parseIdx(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0 || bytes[1] !== 0) return null;
  const type = IDX_TYPES[bytes[2]];
  if (!type) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dims = Array.from({ length: bytes[3] }, (_, i) => view.getUint32(4 + 4 * i));
  const count = dims.reduce((a, b) => a * b, 1);
  const start = 4 + 4 * dims.length;
  const [size, read] = type;
  if (bytes.length < start + count * size) return null;
  return { dims, values: Float64Array.from({ length: count }, (_, i) => read(view, start + i * size)) };
}

/**
 * "robust" or "robust!3": a property as Vehicle prints it, with its dataset indices in reverse
 * (its PropertyAddress Pretty instance). The server keys plans the same way.
 */
export function addressKey(address) {
  const indices = [...(address?.propertyIndices ?? [])].reverse();
  return indices.length ? `${address.propertyName}!${indices.join("!")}` : address?.propertyName;
}

function nested(dims, values, offset = 0) {
  if (dims.length <= 1) return Array.from(values.subarray(offset, offset + (dims[0] ?? values.length)));
  const step = dims.slice(1).reduce((a, b) => a * b, 1);
  return Array.from({ length: dims[0] }, (_, i) => nested(dims.slice(1), values, offset + i * step));
}

const round = (x) => (Number.isInteger(x) ? String(x) : String(Number(x.toPrecision(6))));

/** A saved variable (IDX bytes) as { name, raw, text, dims, values }: raw is JSON; text is short. */
export function assignmentValue(name, bytes) {
  const idx = parseIdx(bytes);
  if (!idx) return { name, raw: "(unreadable)", text: "(unreadable)", dims: [], values: new Float64Array() };
  const array = idx.dims.length === 0 ? idx.values[0] : nested(idx.dims, idx.values);
  const raw = JSON.stringify(array);
  const short = idx.values.length <= 12 || (idx.dims.length === 1 && idx.values.length <= 64);
  const text = short
    ? JSON.stringify(array, (_, v) => (typeof v === "number" ? Number(round(v)) : v)).replace(/,/g, ", ")
    : `shape [${idx.dims.join(", ")}]`;
  return { name, raw, text, dims: idx.dims, values: idx.values };
}

/**
 * {
 *   properties: [{ name, verdict: running|proved|false|unknown, message, done, total, values, errors }],
 *   strict, warnings, error, verifying,
 *   progress: { done, total },         // queries (a decided property counts as complete)
 *   queries: { property: { query number: running|sat|unsat|error } },
 * }
 */
export function jobResults(job) {
  const solver = "Marabou";
  const text = parseVehicleOutput(job?.output ?? "");
  const events = job?.events ?? [];
  const plans = job?.plans ?? {};
  const verifying = events.some((e) => e.tag === "VerificationStart");
  const props = new Map();
  const queries = {};
  const mark = (address, state) => ((queries[addressKey(address.property)] ??= {})[address.queryID] = state);
  const prop = (key) => {
    if (!props.has(key)) {
      props.set(key, { name: key, verdict: "running", message: "", done: 0, total: plans[key]?.queries ?? 0, values: [], errors: [] });
    }
    return props.get(key);
  };
  for (const event of events) {
    const c = event.contents;
    if (event.tag === "PropertyStart") prop(addressKey(c));
    else if (event.tag === "QueryStart") mark(c, "running");
    else if (event.tag === "QueryFinish") {
      prop(addressKey(c[0].property)).done++;
      mark(c[0], c[1] ? "sat" : "unsat");
    } else if (event.tag === "QueryError") {
      mark(c[0], "error");
      const p = prop(addressKey(c[0].property));
      p.done++;
      p.errors.push(String(c[1]));
    } else if (event.tag === "PropertyFinish") {
      const p = prop(addressKey(c[0]));
      const negated = plans[p.name]?.negated ?? true;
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

  // Progress in queries; a decided property counts as complete.
  let done = 0;
  let total = 0;
  for (const [key, plan] of Object.entries(plans)) {
    const p = props.get(key);
    total += plan.queries;
    done += !p ? 0 : p.verdict === "running" ? Math.min(p.done, plan.queries) : plan.queries;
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
