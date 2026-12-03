import { test } from "node:test";
import assert from "node:assert/strict";
import { displayText, parseVehicleOutput } from "../src/vehicle/output.js";

test("text output: redraws and colour codes removed; warnings and errors read", () => {
  assert.equal(displayText("  p [..] 0/2\r  p [==] 2/2\n\x1b[91m✗\x1b[m"), "  p [==] 2/2\n✗");
  const output = [
    "Warning: In property 'robust', at least one of the generated queries contains a strict inequality.",
    "  More text about it.",
    "Warning: something else",
    "Error: syntax error at line 9",
    "  details",
  ].join("\n");
  const r = parseVehicleOutput(output);
  assert.deepEqual([...r.strict], ["robust"]);
  assert.deepEqual(r.warnings, ["something else"]);
  assert.equal(r.error, "Error: syntax error at line 9\n  details");
});
