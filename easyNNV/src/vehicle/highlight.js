// Vehicle syntax colours, drawn in a <pre> under the editor's transparent textarea. The token kinds
// follow the Vehicle team's TextMate grammar (vehicle-lang/vscode-vehicle-syntax-highlighting, MIT).

const KINDS = {
  kw: "forall exists foreach let in if then else type record where supports and or not",
  type: "Unit Bool Nat Int Rat Real Vector Tensor List Index Type True False",
};
const KIND = new Map(Object.entries(KINDS).flatMap(([kind, words]) => words.split(" ").map((w) => [w, kind])));
// Comments, annotations, numbers, words. Runs on escaped text: &lt; &gt; &amp; are words of no kind.
const TOKEN = /(--[^\n]*|\{-[\s\S]*?(?:-\}|$))|(@[A-Za-z]+)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w']*)/g;
const span = (kind, s) => (kind ? `<span class="vcl-${kind}">${s}</span>` : s);

/** HTML for the text (a trailing newline keeps the <pre> as tall as the textarea). */
export function highlightVehicle(text) {
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped.replace(TOKEN, (m, comment, ann, num) => span(comment ? "comment" : ann ? "ann" : num ? "num" : KIND.get(m), m)) + "\n";
}
