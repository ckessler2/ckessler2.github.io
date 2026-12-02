import { test } from "node:test";
import assert from "node:assert/strict";
import { assignmentValue, jobResults } from "../src/vehicle/results.js";

const idx = (type, dims, values) => {
  const size = { 0x0e: 8 }[type];
  const bytes = new Uint8Array(4 + 4 * dims.length + size * values.length);
  const view = new DataView(bytes.buffer);
  bytes[2] = type;
  bytes[3] = dims.length;
  dims.forEach((d, i) => view.setUint32(4 + 4 * i, d));
  values.forEach((v, i) => view.setFloat64(4 + 4 * dims.length + 8 * i, v));
  return bytes;
};

test("counterexamples saved by Vehicle (IDX) become readable values", () => {
  assert.equal(assignmentValue("x", idx(0x0e, [2], [0.75, 0.75])).text, "[0.75, 0.75]");
  const image = assignmentValue("p", idx(0x0e, [2, 30], new Array(60).fill(0.5)));
  assert.equal(image.text, "shape [2, 30]");
  assert.equal(JSON.parse(image.raw).length, 2);
});

test("results from Vehicle's JSON events: verdicts, progress and query statuses", () => {
  const address = (name, indices = []) => ({ tag: "PropertyAddress", propertyName: name, propertyIndices: indices });
  const query = (name, id, indices) => ({ tag: "QueryAddress", queryID: id, property: address(name, indices) });
  const job = {
    status: "running",
    output: "",
    plans: { "p!0": { tree: { kind: "query", negated: true, ids: [1, 2] }, queries: 2 }, "p!1": { tree: { kind: "query", negated: true, ids: [1, 2] }, queries: 2 } },
    events: [
      { tag: "VerificationStart" },
      { tag: "PropertyStart", contents: address("p", [0]) },
      { tag: "QueryStart", contents: query("p", 1, [0]) },
      { tag: "QueryFinish", contents: [query("p", 1, [0]), true] },
      { tag: "PropertyFinish", contents: [address("p", [0]), false] },
      { tag: "PropertyStart", contents: address("p", [1]) },
      { tag: "QueryStart", contents: query("p", 1, [1]) },
    ],
    assignments: {},
  };
  const r = jobResults(job);
  assert.deepEqual(r.properties.map((p) => [p.name, p.verdict]), [["p!0", "false"], ["p!1", "running"]]);
  assert.match(r.properties[0].message, /counterexample/);
  assert.deepEqual(r.progress, { done: 2, total: 4 }); // a decided property counts in full
  assert.deepEqual(r.queries, { "p!0": { 1: "sat" }, "p!1": { 1: "running" } });
});

test("verdicts name the solver that decided them", () => {
  const address = { propertyName: "p", propertyIndices: [] };
  const job = (solver) => ({
    solver,
    status: "done",
    output: "",
    plans: { p: { tree: { kind: "query", negated: true, ids: [1] }, queries: 1 } },
    events: [{ tag: "VerificationStart" }, { tag: "PropertyFinish", contents: [address, true] }],
    assignments: {},
  });
  assert.equal(jobResults(job(undefined)).properties[0].message, "Marabou proved no counterexample exists");
  assert.equal(jobResults(job("alpha-beta-CROWN")).properties[0].message, "α,β-CROWN proved no counterexample exists");
});

test("a solver timeout leaves the property undecided as a timeout", () => {
  const address = { propertyName: "p", propertyIndices: [] };
  const query = { property: address, queryID: 1 };
  const r = jobResults({
    solver: "alpha-beta-CROWN",
    status: "done",
    output: "",
    plans: { p: { tree: { kind: "query", negated: true, ids: [1] }, queries: 1 } },
    events: [{ tag: "VerificationStart" }, { tag: "PropertyStart", contents: address }, { tag: "QueryError", contents: [query, "Verification timed out"] }],
    assignments: {},
  });
  assert.equal(r.properties[0].verdict, "timeout");
  assert.equal(r.properties[0].message, "Verification timed out");
});

test("property keys follow Vehicle's printed form (indices reversed)", async () => {
  const { addressKey } = await import("../src/vehicle/results.js");
  assert.equal(addressKey({ propertyName: "robust", propertyIndices: [] }), "robust");
  assert.equal(addressKey({ propertyName: "robust", propertyIndices: [3] }), "robust!3");
  assert.equal(addressKey({ propertyName: "p", propertyIndices: [2, 7] }), "p!7!2");
});

test("a scalar counterexample (rank-0 IDX) is shown as its value", () => {
  const bytes = new Uint8Array(12);
  bytes[2] = 0x0e; // float64, rank 0
  new DataView(bytes.buffer).setFloat64(4, 0.75);
  assert.deepEqual(assignmentValue("x", bytes), { name: "x", raw: "0.75", text: "0.75" });
});
