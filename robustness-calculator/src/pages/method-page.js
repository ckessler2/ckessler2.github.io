import { SUPPORTED_OPS } from "../onnx/translate.js";
import { el, code, link } from "../components/prose.js";
import { info } from "../components/ui.js";
import { docsPage, pageTitle, inShort, cards, defs, bullets, table, subhead, callout, p } from "../components/docs-layout.js";

// Estimate Method tab: how the in-browser estimate works. Scannable: "In short" first, then one
// section per part of the method, each opening with a one-sentence summary.

/** A second, muted line in a table cell. */
const note = (text) => el("span", "docs-cell-note", text);

export function renderMethodPage({ renderMath }) {
  const math = (tex) => {
    const block = el("div", "math-block");
    renderMath(tex, block, { inline: false });
    return block;
  };

  const header = [
    pageTitle("How Estimate works", "Robustness bounds for ONNX networks, computed in your browser."),
    inShort(
      p("Each point or property gets one of three answers:"),
      cards(
        [
          {
            tone: "certified",
            title: "Certified",
            text: "CROWN bounds show that no input in the box changes the answer. Certified in real arithmetic (float64), as in VNN-COMP; not a floating-point-sound proof.",
          },
          { tone: "counterexample", title: "Counterexample", text: "A concrete failing input, found by the attack and re-checked in onnxruntime." },
          { tone: "unknown", title: "Unknown", text: "Neither: the bounds were too loose and the attack found nothing." },
        ],
        "docs-verdicts",
      ),
      bullets([
        [
          el("strong", "", "Robust accuracy is a range: "),
          "at least the certified share, at most the share without a counterexample. For a complete answer, use ",
          link("#/verify", "easyNNV"),
          ".",
        ],
        ["Runs in your browser; nothing is uploaded. Benchmark accuracy is on the ", link("#/estimate-results", "Results"), " tab."],
      ]),
    ),
  ];

  const sections = [
    {
      id: "inputs",
      title: "What it checks",
      summary: "An ONNX network and a specification. The property sets which methods run.",
      body: [
        table(
          ["Property", "Specification", "Methods"],
          [
            ["Classification robustness", "CSV of inputs and labels, radius ε", "CROWN, then the attack"],
            [["Regression: standard robustness", note("‖x − x*‖∞ ≤ ε ⇒ ‖f(x) − f(x*)‖∞ ≤ δ")], "CSV of inputs, ε and δ", "Attack only"],
            [["Regression: Lipschitz robustness", note("‖x − x*‖∞ ≤ ε ⇒ ‖f(x) − f(x*)‖∞ ≤ L‖x − x*‖∞")], "CSV of inputs, ε and L", "Attack only"],
            [["Output constraints", note("input box ⇒ unsafe output condition")], "VNNLIB property files", "CROWN, input splitting, then the attack"],
          ],
        ),
        defs([
          ["Standard robustness", "The attack reports the largest output change found. Above δ is a counterexample."],
          [
            "Lipschitz robustness",
            [
              "The attack reports the largest ratio found, a lower bound on the local Lipschitz constant. ",
              info("Distances below 1% of ε are floored, so float32 noise cannot inflate the ratio."),
            ],
          ],
        ]),
        p(
          "The regression notions follow ",
          link("https://doi.org/10.1007/978-3-031-13185-1_11", "Casadio et al., “Neural Network Robustness as a Verification Property: A Principled Case Study” (CAV 2022)"),
          ". They are attack-only: they can be shown violated, never certified.",
        ),
        callout("ε is in the model's input units. If the network expects normalised inputs, normalise ε and the points too."),
        callout("Neither method is complete. Only a complete verifier (such as α,β-CROWN or Marabou) decides every point.", "note"),
      ],
    },
    {
      id: "crown",
      title: "Certification (CROWN)",
      toc: "Certification",
      summary: "CROWN passes linear bounds backwards through the network to show that no input in the box changes the answer.",
      body: [
        subhead("The network as a chain of layers"),
        p(
          "Affine operators (Gemm, MatMul; Add, Sub, Mul, Div by constants; Flatten, Reshape, Identity, Dropout) merge into one matrix per layer. 2-D convolutions stay convolutions:",
        ),
        math(String.raw`z_1 = W_1 x + b_1,\qquad z_k = W_k\,\mathrm{relu}(z_{k-1}) + b_k,\qquad y = z_n .`),
        p("Other activations (Sigmoid, Tanh), pooling, branches or products of inputs cannot be certified; only the attack runs."),

        subhead("Bounding the outputs"),
        p(
          "CROWN (",
          link("https://arxiv.org/abs/1811.00866", "Zhang et al., 2018"),
          ") lower-bounds linear functions of the outputs over the box: the margins y",
          el("sub", "", "label"),
          " − y",
          el("sub", "", "j"),
          ", or a property's linear conditions. A ReLU whose input interval [l, u] contains 0 gets two linear bounds:",
        ),
        math(String.raw`a\,z \;\le\; \mathrm{relu}(z) \;\le\; \frac{u\,(z - l)}{u - l},\qquad a = \begin{cases} 1 & u \ge -l \\ 0 & \text{otherwise.} \end{cases}`),
        defs([
          ["Hidden-layer intervals", "The same backward pass per layer, intersected with interval arithmetic. Layers wider than 1,024 units use interval arithmetic alone."],
          ["Certified when", "Point: the smallest margin bound is positive. Property: every unsafe case has a condition that cannot hold in the box."],
        ]),

        subhead("Limits and safeguards"),
        bullets([
          [el("strong", "", "No ReLU splitting. "), "With many unstable ReLUs (larger ε, networks not trained for verification) the bounds get loose and nothing is certified."],
          [
            el("strong", "", "Input splitting. "),
            "Properties with at most 4 varying inputs that CROWN leaves open are split, widest input first, into up to 10,000 pieces. Each piece is bounded again, and its centre tested as a counterexample. ",
            info("The cap is on pieces, not time, so results do not depend on the machine."),
          ],
          [
            el("strong", "", "Float32 margin. "),
            "Bounds are float64; the network runs in float32. A bound counts only if it clears its threshold by the larger of 10⁻⁵ × max(1, |threshold|) and ten times the self-test's largest float32 disagreement. A safety margin, not a float32 proof.",
          ],
          "Certified points and properties are not attacked.",
        ]),
      ],
    },
    {
      id: "attack",
      title: "The attack (PGD / APGD)",
      toc: "The attack",
      summary: "Uncertified points and properties are attacked: gradient steps search the box for a failing input.",
      body: [
        p("For classification the attack minimises the margin"),
        math(String.raw`m(x) = y_{\text{label}}(x) - \max_{j \ne \text{label}} y_j(x),`),
        p(
          "which is negative exactly when x is misclassified, over the ε-ball (clipped to the input range, if set). For a property it minimises min over unsafe cases of max over their conditions of (aᵢ·y − bᵢ), which is ≤ 0 exactly when an unsafe condition holds.",
        ),
        defs([
          ["Step", ["x ← clip(x − η·(u − l)·sign(∇m(x)), l, u), where l and u are the per-feature box bounds."]],
          [
            "Step size",
            [
              "APGD (",
              link("https://arxiv.org/abs/2003.01690", "Croce & Hein, 2020"),
              "): η starts at the full box width, momentum 0.75, and halves when progress stalls. ",
              info(
                "Checkpoints come after ⌊0.22K⌋ steps, then at gaps that shrink by ⌊0.03K⌋ down to ⌊0.06K⌋. A start halves its step and returns to its best point so far if fewer than 75% of its steps since the last checkpoint improved the margin, or if its best margin has not changed and its step was not just halved.",
              ),
              " Constant-step PGD (",
              link("https://arxiv.org/abs/1706.06083", "Madry et al., 2018"),
              ") is under Advanced.",
            ],
          ],
          ["Starts", "R random starts of K steps, batched, plus the box centre and the corner the gradient points to."],
          ["Stopping", "At the first confirmed counterexample. A point misclassified without perturbation is a counterexample."],
        ]),
        table(
          ["Property", "Starts R", "Steps K", "Why"],
          [
            ["Points (classification, standard, Lipschitz)", "10", "50", "high-dimensional ε-balls"],
            ["Regression properties", "400", "200", "low-dimensional, cheap boxes"],
          ],
          { caption: "Defaults (changeable under Advanced)" },
        ),
        subhead("Randomness and where it runs"),
        bullets([
          "A seeded generator (mulberry32).",
          [
            "Gradients come from a TensorFlow.js translation of the model, on WebGL by default, else the CPU. The CPU gives bit-for-bit identical results for the same seed; WebGL can differ slightly between devices. ",
            info("This only changes which counterexamples are found, not their validity (each is re-checked in onnxruntime) or certification (CROWN runs in float64 JavaScript)."),
          ],
          "It runs in a Web Worker; Cancel stops it at once.",
        ]),
        callout("Gradient attacks can miss counterexamples behind a rising margin or in a very thin unsafe region. Results shows how often.", "note"),
      ],
    },
    {
      id: "checks",
      title: "How results are checked",
      summary: "Counterexamples are re-checked, and the translation is tested before each run.",
      body: [
        defs([
          ["Counterexamples", "Clamped to the box, re-evaluated in onnxruntime-web on the original ONNX file, and confirmed in float64. Failures are discarded as spurious."],
          [
            "Box rounding",
            [
              "Box bounds are rounded inwards to float32, so a counterexample lies inside the box as specified. ",
              info("An input fixed to a value float32 cannot represent is set to the nearest float32."),
            ],
          ],
          ["Self-test", "Before each run, the translation is compared with onnxruntime-web on random inputs from the boxes (20 for points, 100 for properties). A relative difference above 10⁻⁴ gives a warning."],
        ]),
      ],
    },
    {
      id: "epsilon-range",
      title: "Optional: ε range per point",
      toc: "ε range per point",
      summary: "Under Advanced, ε can be bisected per point. The true robustness radius lies between:",
      body: [
        defs([
          ["Certified ε ≥", "the largest ε at which CROWN still certifies the point."],
          ["Breaking ε ≤", "the smallest ε at which the attack found a counterexample."],
        ]),
      ],
    },
    {
      id: "benchmarks",
      title: "Built-in benchmarks",
      summary: "Published VNN-COMP instances, fetched at pinned commits and shown with their published verdicts.",
      body: [
        callout(
          "Chosen for supported operators (fully connected and convolutional ReLU networks) and browser size. Left out: the two malbeware CNNs, the six largest nn4sys properties, and other VNN-COMP benchmarks (pooling, residual connections, other activations, or too large). Results on other networks may be worse.",
          "note",
        ),
        subhead("Classification"),
        p("Each property file is a box clip(x ± ε, 0, 1) around a test image; the image and label are recovered from it. 2022 images are snapped to k/255; 2025 images are the box centres."),
        table(
          ["Benchmark", "Network", "Images", "ε"],
          [
            [
              ["VNN-COMP 2022 mnist_fc (", link("https://arxiv.org/abs/2212.10376", "report"), ", §4.9, Table 27)"],
              "784 → 2, 4 or 6 hidden layers of 256 ReLUs → 10",
              "15",
              "0.03, 0.05",
            ],
            [
              ["VNN-COMP 2025 cora_2024 (", link("https://arxiv.org/abs/2512.19007", "report"), ", §0.4.19)"],
              ["7 × 250 ReLU for MNIST, SVHN, CIFAR-10", note("models point, trades and set: standard, interval-bound propagation and set-based training")],
              "20 each",
              "0.1 (MNIST, SVHN), 2/255 (CIFAR-10)",
            ],
            ["VNN-COMP 2025 malbeware", "linear, 64 × 64 malware images → 25 families", "14–19 per ε", "1/255, 2/255, 3/255"],
          ],
          { className: "docs-table-wrapcells" },
        ),
        subhead("Regression"),
        table(
          ["Benchmark", "Network", "Properties"],
          [
            [
              "VNN-COMP 2025 collins_rul_cnn_2022",
              "3 CNNs predicting an engine's remaining useful life; 2, 4, 8 or 16 sensor readings perturbed. Unsafe if the prediction leaves an interval around the true value.",
              "12 settings of 4",
            ],
            [
              "VNN-COMP 2025 nn4sys learned index",
              "2 fully connected networks mapping a key to its position; safe if it stays within bounds over up to 1,000 small key ranges.",
              ["6 per network", note("the six largest (3,000–60,000 ranges, up to 12 MB each) are left out as too large")],
            ],
            [
              "VNN-COMP 2022 reach_prob_density",
              "Fully connected dynamics models (ground-collision avoidance, a robot, a Van der Pol oscillator); the predicted state must avoid an unsafe set.",
              "12 each",
            ],
          ],
          { className: "docs-table-wrapcells" },
        ),
        subhead("Published verdicts"),
        p(
          "Robust, not robust, or undecided (every complete verifier timed out). Disagreements are recorded as not robust: a counterexample was submitted and the opposing claims were penalised. Contradictions with the tool are flagged.",
        ),
      ],
    },
    {
      id: "models",
      title: "Supported models",
      summary: "Feed-forward networks with one float32 input (batch 1 or symbolic) and weights inside the .onnx file.",
      body: [
        bullets([
          "Certification also needs a single chain of layers with ReLU as the only nonlinearity.",
          "Gzipped files work. Other operators are refused by name.",
        ]),
        el("p", "docs-eyebrow docs-ops-label", "Supported ONNX operators"),
        el("p", "docs-ops", SUPPORTED_OPS.join(" · ")),
      ],
    },
    {
      id: "not-included",
      title: "Not included",
      summary: "Left out to stay fast in the browser:",
      body: [
        bullets([
          "α-CROWN optimisation and branch and bound over ReLUs.",
          "Pooling, residual connections, grouped convolutions and non-ReLU activations (for certification).",
          "L2 perturbations.",
          "Gradient-free attacks (such as Square Attack): in our tests they found one extra counterexample, unreliably.",
        ]),
      ],
    },
  ];

  return docsPage({ header, sections, className: "docs-method" });
}
