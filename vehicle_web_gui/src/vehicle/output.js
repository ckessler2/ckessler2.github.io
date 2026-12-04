// Vehicle's text output, for what its JSON events don't carry: warnings (notably that strict
// inequalities were relaxed for Marabou) and errors. Verdicts come from the events (results.js).

/** The text as last drawn: colour codes removed, and only the last of a line's \r redraws. */
export function displayText(output) {
  return output
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")
    .trimStart()
    .split("\n")
    .map((line) => line.split("\r").filter((part) => part.trim()).pop() ?? "")
    .join("\n");
}

const STRICT_WARNING = /^Warning: In property '([^']+)'.*strict inequalit/i;

/** { strict: Set<property>, warnings: [string], error: string|null } from Vehicle's text output. */
export function parseVehicleOutput(output) {
  const lines = displayText(output).split("\n");
  const result = { strict: new Set(), warnings: [], error: null };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^Error:/.test(line)) {
      result.error = lines.slice(i).join("\n").trim();
      break;
    }
    const strict = STRICT_WARNING.exec(line);
    if (strict) result.strict.add(strict[1]);
    else if (/^Warning:/.test(line)) result.warnings.push(line.replace(/^Warning:\s*/, ""));
  }
  return result;
}

/** A short label for a verdict, from Vehicle's own message. */
export function verdictLabel({ verdict, message }) {
  if (verdict === "proved") return /witness/i.test(message) ? "witness found" : "proved";
  if (verdict === "false") return /counterexample/i.test(message) ? "counterexample" : /witness/i.test(message) ? "no witness" : "false";
  if (verdict === "running") return "checking";
  return verdict === "timeout" ? "timeout" : message || "unknown";
}
