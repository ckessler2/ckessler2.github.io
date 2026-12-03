import { test } from "node:test";
import assert from "node:assert/strict";
import { highlightVehicle } from "../src/vehicle/highlight.js";

test("highlighting: comments, annotations, keywords, types, numbers; text is escaped", () => {
  const html = highlightVehicle("@network\nf : Tensor Real [2] -- a <net>\np = forall x . x <= 1 {- c -}");
  assert.match(html, /<span class="vcl-ann">@network<\/span>/);
  assert.match(html, /<span class="vcl-type">Tensor<\/span> <span class="vcl-type">Real<\/span> \[<span class="vcl-num">2<\/span>\]/);
  assert.match(html, /<span class="vcl-comment">-- a &lt;net&gt;<\/span>/);
  assert.match(html, /<span class="vcl-kw">forall<\/span> x \. x &lt;= <span class="vcl-num">1<\/span> <span class="vcl-comment">\{- c -\}<\/span>\n$/);
});
