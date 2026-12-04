import { test } from "node:test";
import assert from "node:assert/strict";
import { displayTree, layout, queryState } from "../src/vehicle/query-graph.js";
import { imageShape, renderersFor } from "../src/vehicle/renderers.js";

test("a plan becomes property → and/or → one box per query, laid out without overlap", () => {
  const tree = { kind: "and", children: [{ kind: "query", negated: true, ids: [1] }, { kind: "query", negated: true, ids: [2, 3] }] };
  const root = displayTree("p", tree);
  const labels = (n) => [n.label, ...n.children.map(labels)];
  assert.deepEqual(labels(root), ["p", ["and", ["Query 1"], ["or", ["Query 2"], ["Query 3"]]]]);
  assert.deepEqual(layout(root), { leaves: 3, depth: 3 });
  assert.equal(root.children[0].children[1].slot, 1.5); // "or" sits above the middle of queries 2 and 3
  assert.equal(root.slot, 0.75); // and the property above its one child
  assert.deepEqual(displayTree("t", { kind: "trivial", value: true }).children[0].label, "always true");
});

test("a query's answer reads as counterexample or witness", () => {
  assert.deepEqual(queryState("sat", true), { text: "counterexample", tone: "bad" });
  assert.deepEqual(queryState("unsat", true), { text: "no counterexample", tone: "good" });
  assert.deepEqual(queryState("sat", false), { text: "witness", tone: "good" });
  assert.equal(queryState(undefined, true).tone, "idle");
});

test("pictures are offered only for image-shaped values", () => {
  assert.deepEqual(imageShape([28, 28]), { height: 28, width: 28, channels: 1, channelsFirst: false });
  assert.deepEqual(imageShape([3, 32, 32]), { height: 32, width: 32, channels: 3, channelsFirst: true });
  assert.deepEqual(imageShape([32, 32, 3]), { height: 32, width: 32, channels: 3, channelsFirst: false });
  assert.equal(imageShape([5]), null);
  assert.equal(imageShape([2, 2]), null);
  assert.deepEqual(renderersFor({ dims: [28, 28] }), ["picture", "values"]);
  assert.deepEqual(renderersFor({ dims: [5] }), ["values"]);
});
