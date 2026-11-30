import { el, code } from "../components/prose.js";
import { createSplitBars } from "../components/split-bars.js";
import { info, segmented } from "../components/ui.js";
import { pageTitle, inShort, bullets, table, p } from "../components/docs-layout.js";
import { BENCHMARKS } from "../spec/benchmark.js";

// Results of tests/benchmarks/crown.js at the default settings (APGD,
// seed 0, CPU backend; R = 10, K = 50 for classification and R = 400,
// K = 200 for regression properties). Each row:
// [benchmark, setting, instances, certified, counterexamples, unknown, tool's range, published].
const CLASSIFICATION = [
    ["2025 CORA MNIST, set", "0.1", 20, 19, 1, 0, "95.0%", "95.0%"],
    ["2025 CORA MNIST, point", "0.1", 20, 0, 18, 2, "0.0–10.0%", "0.0–10.0%"],
    ["2025 CORA MNIST, trades", "0.1", 20, 0, 2, 18, "0.0–90.0%", "0.0–90.0%"],
    ["2025 CORA SVHN, set", "0.1", 20, 0, 20, 0, "0.0%", "0.0%"],
    ["2025 CORA SVHN, point", "0.1", 20, 0, 20, 0, "0.0%", "0.0%"],
    ["2025 CORA SVHN, trades", "0.1", 20, 0, 20, 0, "0.0%", "0.0%"],
    ["2025 CORA CIFAR-10, set", "2/255", 20, 1, 15, 4, "5.0–25.0%", "15.0–25.0%"],
    ["2025 CORA CIFAR-10, point", "2/255", 20, 0, 19, 1, "0.0–5.0%", "0.0–5.0%"],
    ["2025 CORA CIFAR-10, trades", "2/255", 20, 0, 14, 6, "0.0–30.0%", "0.0–20.0%"],
    ["2025 MalBeWare, linear", "1/255", 14, 14, 0, 0, "100.0%", "100.0%"],
    ["2025 MalBeWare, linear", "2/255", 19, 19, 0, 0, "100.0%", "100.0%"],
    ["2025 MalBeWare, linear", "3/255", 17, 16, 1, 0, "94.1%", "94.1%"],
    ["2022 mnist_fc, 6×256", "0.03", 15, 9, 1, 5, "60.0–93.3%", "93.3%"],
    ["2022 mnist_fc, 6×256", "0.05", 15, 0, 1, 14, "0.0–93.3%", "80.0–86.7%"],
    ["2022 mnist_fc, 4×256", "0.03", 15, 11, 1, 3, "73.3–93.3%", "93.3%"],
    ["2022 mnist_fc, 4×256", "0.05", 15, 0, 3, 12, "0.0–80.0%", "80.0%"],
    ["2022 mnist_fc, 2×256", "0.03", 15, 9, 2, 4, "60.0–86.7%", "80.0%"],
    ["2022 mnist_fc, 2×256", "0.05", 15, 1, 7, 7, "6.7–53.3%", "46.7%"],
];

const REGRESSION = [
    ["2025 Collins RUL, small, window 20", "2 perturbed", 4, 3, 1, 0, "75.0%", "75.0%"],
    ["2025 Collins RUL, small, window 20", "4 perturbed", 4, 0, 4, 0, "0.0%", "0.0%"],
    ["2025 Collins RUL, small, window 20", "8 perturbed", 4, 4, 0, 0, "100.0%", "100.0%"],
    ["2025 Collins RUL, small, window 20", "16 perturbed", 4, 2, 2, 0, "50.0%", "50.0%"],
    ["2025 Collins RUL, full, window 20", "2 perturbed", 4, 3, 1, 0, "75.0%", "75.0%"],
    ["2025 Collins RUL, full, window 20", "4 perturbed", 4, 0, 4, 0, "0.0%", "0.0%"],
    ["2025 Collins RUL, full, window 20", "8 perturbed", 4, 4, 0, 0, "100.0%", "100.0%"],
    ["2025 Collins RUL, full, window 20", "16 perturbed", 4, 2, 2, 0, "50.0%", "50.0%"],
    ["2025 Collins RUL, full, window 40", "2 perturbed", 4, 4, 0, 0, "100.0%", "100.0%"],
    ["2025 Collins RUL, full, window 40", "4 perturbed", 4, 1, 3, 0, "25.0%", "25.0%"],
    ["2025 Collins RUL, full, window 40", "8 perturbed", 4, 1, 1, 2, "25.0–75.0%", "75.0%"],
    ["2025 Collins RUL, full, window 40", "16 perturbed", 4, 0, 0, 4, "0.0–100.0%", "100.0%"],
    ["2025 nn4sys learned index", "4 layers", 6, 6, 0, 0, "100.0%", "100.0%"],
    ["2025 nn4sys learned index", "deep", 6, 6, 0, 0, "100.0%", "100.0%"],
    ["2022 reach_prob_density", "ground-collision avoidance", 12, 0, 4, 8, "0.0–66.7%", "66.7%"],
    ["2022 reach_prob_density", "robot", 12, 0, 4, 8, "0.0–66.7%", "41.7%"],
    ["2022 reach_prob_density", "Van der Pol", 12, 9, 3, 0, "75.0%", "75.0%"],
];

/** Published verdict counts for one task, from src/spec/benchmark.js. */
function publishedTotals(task) {
  const totals = { certified: 0, counterexample: 0, unknown: 0 };
  for (const b of BENCHMARKS.filter((bm) => bm.task === task)) {
    for (const verdicts of Object.values(b.reference.verdicts)) {
      for (const v of verdicts) totals[{ unsat: "certified", sat: "counterexample", unknown: "unknown" }[v]]++;
    }
  }
  return totals;
}

/** Totals for one task: instances, the tool's verdicts, the published ones, cases whose range string equals the published one. */
function summarise(rows, task) {
  const sum = (i) => rows.reduce((a, r) => a + r[i], 0);
  return {
    cases: rows.length,
    instances: sum(2),
    tool: { certified: sum(3), counterexample: sum(4), unknown: sum(5) },
    published: publishedTotals(task),
    exact: rows.filter((r) => r[6] === r[7]).length,
  };
}

const TASKS = {
  classification: {
    label: "Classification",
    rows: CLASSIFICATION,
    task: "classification",
    words: { setting: "ε", units: "Images", unit: "images", safe: "robust", unsafe: "not robust" },
    notes: [
      [el("strong", "", "Where it struggles: "), "larger ε (few images certified) and a few missed counterexamples (for example CORA CIFAR-10 trades)."],
    ],
  },
  properties: {
    label: "Regression",
    rows: REGRESSION,
    task: "properties",
    words: { setting: "Case", units: "Properties", unit: "properties", safe: "safe", unsafe: "unsafe" },
    notes: [
      [el("strong", "", "Fully decided: "), "many Collins cases and all included nn4sys cases."],
      [el("strong", "", "Where it struggles: "), "reach_prob_density and the larger Collins window-40 cases stay partly unknown."],
    ],
  },
};

let activeTask = "classification"; // kept across re-renders (e.g. a theme switch)

const pct = (a, b) => (b ? (a / b) * 100 : 0).toFixed(1);

/** A number tile: label with ⓘ, a big value, and a small line of detail. */
function tile({ label, value, unit, sub, help }) {
  const li = el("li", "docs-tile");
  const l = el("span", "docs-tile-label", label);
  if (help) l.append(" ", info(help));
  const v = el("span", "docs-tile-value", value);
  if (unit) v.append(" ", el("span", "docs-tile-unit", unit));
  li.append(l, v);
  if (sub) li.append(el("span", "docs-tile-sub", sub));
  return li;
}

function taskPanel(key) {
  const { rows, task, words, notes } = TASKS[key];
  const t = summarise(rows, task);

  const tiles = el("ul", "docs-tiles");
  tiles.append(
    tile({
      label: "No contradiction with published verdicts",
      value: `${t.cases} / ${t.cases}`,
      unit: "cases",
      sub: `0 contradictions in ${t.instances} ${words.unit}`,
      help: `A soundness sanity check, not a measure of accuracy: no ${words.unit === "images" ? "image" : "property"} certified here is published ${words.unsafe}, and no counterexample is for one published ${words.safe}. Unknown never contradicts.`,
    }),
    tile({
      label: "Range equals published",
      value: `${t.exact} / ${t.cases}`,
      unit: "cases",
      sub: `${pct(t.exact, t.cases)} %`,
      help: "The aggregate range equals the published value (or range, where verifiers were undecided). Ranges are compared, not individual verdicts.",
    }),
    tile({
      label: `Recovered: ${words.safe}`,
      value: pct(t.tool.certified, t.published.certified),
      unit: "%",
      sub: `${t.tool.certified} of ${t.published.certified} published ${words.safe}`,
      help: `Share of the published ${words.safe} ${words.unit} that CROWN certified.`,
    }),
    tile({
      label: `Recovered: ${words.unsafe}`,
      value: pct(t.tool.counterexample, t.published.counterexample),
      unit: "%",
      sub: `${t.tool.counterexample} of ${t.published.counterexample} published ${words.unsafe}`,
      help: `Share of the published ${words.unsafe} ${words.unit} for which the attack found a confirmed counterexample.`,
    }),
  );

  const bars = createSplitBars({
    parts: [
      { key: "certified", label: `Certified ${words.safe}` },
      { key: "counterexample", label: `Counterexample (${words.unsafe})` },
      { key: "unknown", label: "Unknown" },
    ],
    rows: [
      { label: "This tool", values: t.tool },
      { label: "Published verifiers", values: t.published },
    ],
  });
  const barsNote = el("p", "docs-figure-note", "No decided instance contradicts its published verdict. ");
  barsNote.append(
    info(`The same ${t.instances} ${words.unit}, judged by this tool and by the competition verifiers. This tool leaves more unknown.`),
  );

  const tableRows = rows.map((r) => {
    const exact = r[6] === r[7];
    const match = el("span", exact ? "is-exact" : "is-range", exact ? "equal" : "contains");
    return [...r.map(String), match];
  });
  const tableNode = table(
    ["Benchmark", words.setting, words.units, "Certified", "Counter­example", "Unknown", "Tool’s range", "Published", "Range"],
    tableRows,
  );

  const left = el("div", "docs-results-col");
  left.append(tiles, bars, barsNote, bullets(notes));
  const right = el("div", "docs-results-col");
  const tableHead = el("h3", "docs-h3", `Per benchmark case (${t.cases} cases, ${t.instances} ${words.unit}) `);
  tableHead.append(info("One row per benchmark and ε or variant. “equal”: same range as published; “contains”: wider, but contains it. Ranges are compared, not individual verdicts."));
  right.append(tableHead, tableNode);

  const panel = el("div", "docs-results-panel");
  panel.id = "docs-results-panel";
  panel.setAttribute("role", "tabpanel");
  panel.append(left, right);
  return panel;
}

export function renderResultsPage() {
  const card = el("article", "page-card prose docs-results");

  const c = summarise(CLASSIFICATION, "classification");
  const r = summarise(REGRESSION, "properties");
  const cases = c.cases + r.cases;
  const instances = c.instances + r.instances;

  card.append(
    pageTitle("Results", "Estimate against published VNN-COMP verdicts, on the built-in benchmarks."),
    inShort(
      bullets([
        [
          el("strong", "", "No contradiction with published verdicts. "),
          `In ${instances} instances (${cases} cases), nothing certified is published unsafe and no counterexample is published safe. `,
          info("A soundness sanity check, not a measure of accuracy: unknown never contradicts."),
        ],
        [
          el("strong", "", `Range equals published in ${c.exact + r.exact} of ${cases} cases `),
          `(classification ${c.exact}/${c.cases}, regression ${r.exact}/${r.cases}). Elsewhere it is wider but contains the published answer.`,
        ],
        [
          el("strong", "", "Recovers most verdicts. "),
          `${pct(c.tool.certified + r.tool.certified, c.published.certified + r.published.certified)} % of published robust or safe instances are certified; ${pct(c.tool.counterexample + r.tool.counterexample, c.published.counterexample + r.published.counterexample)} % of published non-robust or unsafe ones get a counterexample.`,
        ],
        [
          el("strong", "", "Chosen benchmarks. "),
          "Supported, browser-sized ReLU networks only; the malbeware CNNs and the six largest nn4sys properties are left out. Expect less on other networks.",
        ],
      ]),
    ),
  );

  const intro = el("div", "docs-results-intro");
  const switcher = el("div", "docs-results-switch");
  const meta = el("p", "docs-results-meta", "Default settings: APGD, seed 0, CPU backend ");
  meta.append(info("The page defaults to WebGL, which may find slightly different counterexamples; certification is unchanged. Most runs take seconds to about a minute."));
  intro.append(switcher, meta);

  let panel = taskPanel(activeTask);
  const drawSwitch = () => {
    switcher.replaceChildren(
      segmented({
        label: "Benchmark type",
        value: activeTask,
        options: Object.entries(TASKS).map(([value, t]) => ({ value, label: t.label })),
        onChange: (value) => {
          activeTask = value;
          const next = taskPanel(value);
          panel.replaceWith(next);
          panel = next;
          drawSwitch();
        },
      }),
    );
  };
  drawSwitch();
  card.append(intro, panel);

  const closing = el("div", "docs-results-closing");
  const gaps = el("section");
  gaps.append(
    el("h2", "", "Where the gaps come from"),
    bullets([
      [el("strong", "", "Certification (lower bound): "), "on harder cases, such as 2022 mnist_fc 6×256 at ε = 0.05, few robust images are certified."],
      [el("strong", "", "Attack (upper bound): "), "it misses 5 of 150 published non-robust classification images."],
      [el("strong", "", "Undecided cases: "), `where the published verifiers were undecided, this tool usually is too (${c.published.unknown} classification images).`],
    ]),
  );
  const other = el("section");
  other.append(
    el("h2", "", "Other checks"),
    bullets([
      [el("strong", "", "Toy network with exact ground truth: "), "the attack finds every non-robust point; certification never certifies a non-robust one."],
      [el("strong", "", "Model translation: "), "checked against onnxruntime-web on ACAS Xu and the benchmark networks."],
      ["Rerun: ", code("node tests/benchmarks/crown.js"), ", ", code("npm test"), "."],
    ]),
  );
  closing.append(gaps, other);
  card.append(closing);

  return card;
}
