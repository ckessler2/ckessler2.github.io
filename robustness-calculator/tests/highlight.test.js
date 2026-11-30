import { test } from "node:test";
import assert from "node:assert/strict";
import { highlightVehicle } from "../src/vehicle/highlight.js";

const classes = (html) => [...html.matchAll(/<span class="vcl-(\w+)">([^<]*)<\/span>/g)].map((m) => `${m[1]}:${m[2]}`);

test("highlights Vehicle's annotations, keywords, types, functions, numbers and declared names", () => {
  const spec = "@network\nf : Tensor Real [2] -> Bool\nsafe = forall x . reduceAdd x <= 1.5 -- note\n";
  assert.deepEqual(classes(highlightVehicle(spec)), [
    "ann:@network", "def:f", "op::", "type:Tensor", "type:Real", "num:2", "op:-&gt;", "type:Bool",
    "def:safe", "op:=", "kw:forall", "op:.", "fn:reduceAdd", "op:&lt;=", "num:1.5", "comment:-- note",
  ]);
});

test("nested block comments, escaping, and the text is kept exactly", () => {
  const spec = "{- a {- b -} c -} x < y && z\n";
  const html = highlightVehicle(spec);
  assert.match(html, /^<span class="vcl-comment">\{- a \{- b -\} c -\}<\/span>/);
  assert.ok(html.includes("&lt;") && !html.includes("<y"));
  const text = html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  assert.equal(text, spec + "\n");
});
