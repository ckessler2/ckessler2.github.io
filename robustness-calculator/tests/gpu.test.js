import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestedBatchSize } from "../src/vehicle/gpu.js";

test("batch size suggestions follow GPU memory", () => {
  assert.equal(suggestedBatchSize(undefined), null); // no GPU: keep α,β-CROWN's default
  assert.equal(suggestedBatchSize(8), 2048); // RTX 3070
  assert.equal(suggestedBatchSize(10.9), 4096); // GTX 1080 Ti
  assert.equal(suggestedBatchSize(16), 8192); // RTX 4070 Ti Super
  assert.equal(suggestedBatchSize(23.6), 16384); // RTX 4090
});
