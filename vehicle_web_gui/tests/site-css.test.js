import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Docker image holds only this folder, so it keeps a copy of the site's shared stylesheet
// and its fonts.
const read = (path) => readFileSync(new URL(path, import.meta.url));

test("site.css and fonts/ are the same as the site's", () => {
  assert.ok(read("../site.css").equals(read("../../site.css")), "run: cp ../site.css site.css");
  for (const font of ["inter-latin.woff2", "inter-latin-italic.woff2", "OFL.txt"]) {
    assert.ok(read(`../fonts/${font}`).equals(read(`../../fonts/${font}`)), `run: cp ../fonts/* fonts/`);
  }
});
