// Syntax highlighting for Vehicle (.vcl). The token classes follow the Vehicle team's TextMate
// grammar (vehicle-lang/vscode-vehicle-syntax-highlighting, MIT licence, © 2022 Wen Kokke), with
// the standard library's function names added. highlightVehicle(text) returns HTML for a <pre>
// drawn under the editor's textarea (styles: .vcl-* in css/vehicle.css).

const KEYWORDS = ["forall", "exists", "foreach", "let", "in", "if", "then", "else", "type", "record", "where", "supports", "and", "or", "not"];
const TYPES = ["Unit", "Bool", "Nat", "Int", "Rat", "Real", "Vector", "Tensor", "List", "Index", "Type", "forallT"];
const BUILTINS = [
  "True", "False", "nil", "map", "fold", "dfold", "indices", "fromNat", "fromInt", "min", "max",
  "reduce", "reduceAnd", "reduceOr", "reduceAdd", "reduceMul", "reduceMin", "reduceMax", "zipWith",
];

const WORDS = new Map([
  ...KEYWORDS.map((w) => [w, "kw"]),
  ...TYPES.map((w) => [w, "type"]),
  ...BUILTINS.map((w) => [w, "fn"]),
]);

// Order matters: comments first, then annotations, numbers, words, holes, operators.
const TOKEN = new RegExp(
  [
    String.raw`(?<line>--[^\n]*)`, // line comment
    String.raw`(?<block>\{-)`, // block comment (nested, handled below)
    String.raw`(?<ann>@[A-Za-z]+)`,
    String.raw`(?<num>\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)`,
    String.raw`(?<hole>\?[A-Za-z0-9_]*)`,
    String.raw`(?<word>[A-Za-z_][A-Za-z0-9_']*)`,
    String.raw`(?<op>->|=>|==|!=|<=|>=|::|[<>!*/+\-.\\=:])`,
  ].join("|"),
  "g",
);

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const span = (cls, s) => `<span class="vcl-${cls}">${escape(s)}</span>`;

/** The end of a nested {- … -} comment starting at `start` (the text length if unclosed). */
function blockEnd(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === "{" && text[i + 1] === "-") {
      depth++;
      i++;
    } else if (text[i] === "-" && text[i + 1] === "}") {
      depth--;
      i++;
      if (depth === 0) return i + 1;
    }
  }
  return text.length;
}

/** HTML for the text, with spans for comments, annotations, keywords, types, functions, numbers, operators and declared names. */
export function highlightVehicle(text) {
  let out = "";
  let last = 0;
  TOKEN.lastIndex = 0;
  for (let m; (m = TOKEN.exec(text)); ) {
    const start = m.index;
    out += escape(text.slice(last, start));
    const g = m.groups;
    if (g.block) {
      const end = blockEnd(text, start);
      out += span("comment", text.slice(start, end));
      TOKEN.lastIndex = last = end;
      continue;
    }
    if (g.line) out += span("comment", g.line);
    else if (g.ann) out += span("ann", g.ann);
    else if (g.num) out += span("num", g.num);
    else if (g.hole) out += span("hole", g.hole);
    else if (g.word) {
      const kind = WORDS.get(g.word);
      // A name at the start of a line, followed by ":" or "=" (or its arguments), is being declared.
      const atLineStart = start === 0 || text[start - 1] === "\n";
      out += kind ? span(kind, g.word) : atLineStart ? span("def", g.word) : escape(g.word);
    } else if (g.op) out += span("op", g.op);
    last = TOKEN.lastIndex;
  }
  // A trailing newline needs a character after it, or the <pre> is one line short of the textarea.
  return out + escape(text.slice(last)) + "\n";
}
