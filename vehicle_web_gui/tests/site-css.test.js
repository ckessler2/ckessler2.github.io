import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Docker image holds only this folder, so it keeps a copy of the site's shared stylesheet.
test("site.css is the same as the site's", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.equal(read("../site.css"), read("../../site.css"), "copy ../site.css here: cp ../site.css site.css");
});
