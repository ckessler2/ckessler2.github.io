# Estimate (deprecated)

In-browser robustness bounds for ONNX models: [ckessler2.github.io/Estimate](https://ckessler2.github.io/Estimate/).
It used to share a page with [vehicle_web_gui](../vehicle_web_gui/) and moved to its own folder on 2026-12-02. It is
kept as it was and is no longer developed; for complete verification, use vehicle_web_gui.


A static, client-side tool, separate from vehicle_web_gui, that checks the robustness of ONNX networks: ε-ball
robustness of classifiers, and published-style regression properties (an
input box and an unsafe condition on the outputs). For each point or property
it either **certifies** it with CROWN (a bound propagation method), finds a
**counterexample** with a gradient attack (PGD with the APGD step schedule),
or reports **unknown**. Results are reported as a range: certified share ≤
exact value ≤ share without a counterexample. On the built-in VNN-COMP
benchmarks (35 settings, chosen among those whose operators the tool
supports), the range contains the published result in every setting and
equals it in 23 (a comparison of aggregate ranges, not of individual points). Nothing is
uploaded and nothing needs installing. The
original plan is in `robustness_checker_brief.md`; Estimate's **Method** tab
documents the method in full.

Neither half is complete. "Certified" means the CROWN bounds show that no
input in the box changes the answer, in real arithmetic on the float64
network (as in VNN-COMP), with a float32 safety margin; it is not a
floating-point-sound proof. Certification has no branch and bound, so it
fails at larger ε, and the attack can miss counterexamples (a counterexample,
when found, is a concrete input re-checked with onnxruntime). Only a complete
verifier decides every point; for that, use vehicle_web_gui.

Regression around points comes in two attack-only modes: standard robustness
(outputs move by at most δ within ε) and Lipschitz robustness (output change
≤ L × input change), following
[Casadio et al., CAV 2022](https://doi.org/10.1007/978-3-031-13185-1_11).
They can show a violation but never certify, so passing points are reported
as "no violation found".

## Using it

1. Choose the robustness type.
2. Pick a built-in benchmark and press **Load benchmark**, or choose your own
   model (`.onnx`) and either a CSV of points (classification: one row per
   point, the input features, then the class label) or one or more VNNLIB
   property files (regression: output constraints).
3. For points, set ε (the L∞ radius). Press **Run**.

ε is in the model's own input units, so if the model normalises its inputs
outside the ONNX file, ε (and the points) must be normalised too.

Classification needs a model with at least two outputs (one logit per class)
and CSV labels below the number of outputs; otherwise **Run** is blocked with
a message (a single-output model always predicts class 0).

**Advanced** holds:

- the certification switch;
- the per-point ε range (certified up to / broken from);
- input clipping (for example [0, 1] for images);
- seed, restarts R, steps K and self-test samples (defaults: 10 / 50 / 20 for
  points, 400 / 200 / 100 for regression properties), step schedule and
  tf.js backend (WebGL by default; CPU for bit-for-bit reproducible attacks);
- (input splitting for regression properties with at most 4 varying inputs is
  automatic).

## Built-in benchmarks

Published VNN-COMP instances (32 benchmarks, 35 settings), fetched on demand
from the competition repositories (pinned commits) and shown next to their
published verdicts. None of the files are hosted here.

Classification (ε-balls around images):

| Benchmark | Network | Points | ε |
|---|---|---|---|
| VNN-COMP 2022 `mnist_fc` | 784 → 6, 4 or 2 × 256 ReLU → 10 | 15 MNIST images | 0.03, 0.05 |
| VNN-COMP 2025 `cora_2024` | 7 × 250 ReLU (models `set`, `point`, `trades`) for MNIST, SVHN, CIFAR-10 | 20 images each | 0.1 (MNIST, SVHN), 2/255 (CIFAR-10) |
| VNN-COMP 2025 `malbeware` | linear, 64 × 64 → 25 malware families | 14–19 images per ε | 1/255, 2/255, 3/255 |

Regression (input box ⇒ output conditions, as VNNLIB properties):

| Benchmark | Network | Properties |
|---|---|---|
| VNN-COMP 2025 `collins_rul_cnn_2022` | 3 CNNs predicting remaining useful life; 2–16 perturbed readings | 48, as 12 settings of 4 |
| VNN-COMP 2025 `nn4sys` learned index | 2 fully connected networks (key → position) | 12 (the 6 properties per network with ≤ 1,000 key ranges) |
| VNN-COMP 2022 `reach_prob_density` | fully connected dynamics models (gcas, robot, vdp) | 36 |

**Where the images come from:** they are recovered from the property files.
Each box is clip(x ± ε, 0, 1). The 2022 pixels are snapped to k/255; the 2025
images are the box centres.

**Where the verdicts come from:** they are in `src/spec/benchmark.js`, as
published by the competitions' complete verifiers:

- *robust* (unsat), *not robust* (sat) or *undecided* (every verifier timed
  out);
- where verifiers disagreed the instance is recorded as not robust, because a
  counterexample was submitted and the opposing claims were penalised.

Sources: [2022 results](https://github.com/VNN-COMP/vnncomp2022_results)
(also Table 27 of the [2022 report](https://arxiv.org/abs/2212.10376));
[2025 results](https://github.com/VNN-COMP/vnncomp2025_results)
([2025 report](https://arxiv.org/abs/2512.19007)).

## Validation

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 39/39 pass |
| Classification benchmarks, default settings: 320 images in 18 settings (`node tests/benchmarks/crown.js --tasks=classification`) | No contradiction with published verdicts (no certified image is published non-robust and no counterexample is for a published-robust one; a soundness sanity check, not a measure of accuracy). Certified 99/142 published-robust images; counterexamples for 145/150 published-non-robust images. The range contains the published robust accuracy in all 18 settings and equals it (or the published range) in 10. |
| Regression benchmarks, default settings: 96 properties in 17 settings (`node tests/benchmarks/crown.js --tasks=properties`) | No contradiction with published verdicts. Certified 45/64 published-safe properties; counterexamples for 29/32 published-unsafe ones. The range contains the published value in all 17 settings and equals it in 13. |
| Small 2-input network vs exact branch and bound (`tests/exact-toy.test.js`, `tests/crown.test.js`) | The attack finds every non-robust point. The breaking ε is never below the exact value and at most 0.7% above it. CROWN certifies 134/142 robust (point, ε) pairs and never a non-robust one. |
| Translation vs onnxruntime-web | Within 2·10⁻⁵ relative on all 45 ACAS Xu networks and 6·10⁻⁶ on the Collins CNNs. The CROWN layer chain matches onnxruntime on the benchmark networks (including convolutions) and ACAS Xu. |

"Equals" compares the aggregate range with the published one, not
individual verdicts. The benchmarks were chosen among those whose operators
the tool supports (fully connected and convolutional ReLU networks) and that
fit in a browser: the two malbeware CNNs and the six largest nn4sys
properties were left out, and other VNN-COMP benchmarks (many with pooling,
residual connections or other activations) were not added, so results on
other networks may be worse.

The per-benchmark tables are on Estimate's **Results** tab (`src/pages/results-page.js`).

Further scripts in `tests/benchmarks/`:

- `attack-variants.js` compares attack variants;
- `triage.js` compares PGD signals against a gradient-free Square Attack.

Both download what they need into `.bench-cache/` (git-ignored), except
`attack-variants.js`, which takes local data directories.

## Running it locally

There is no build step. The site loads tf.js, onnxruntime-web and MathJax
from jsDelivr, with pinned versions in `src/lib/cdn.js`. Serve the repository
root over HTTP:

```sh
python3 -m http.server 8000   # from the repository root
# open http://localhost:8000/Estimate/
```

Tests run in Node with the same library versions. `package.json` and
`node_modules/` are for development only.

```sh
cd Estimate
npm install
npm test
node tests/benchmarks/crown.js     # validation on all built-in benchmarks
```

## Layout

```
src/
  onnx/      protobuf reader, ONNX model decoder, graph -> tf.js translator
  bounds/    crown.js (layer chain incl. convolutions; interval and CROWN bounds)
  attack/    pgd.js (PGD / APGD schedule), objectives.js, box.js, rng.js,
             run-points.js (points: certify, then attack),
             run-properties.js (properties: certify, split, then attack), run-vnnlib.js
  spec/      points.js (CSV mode), vnnlib.js (VNNLIB properties), benchmark.js (built-in benchmarks)
  check/     ort-check.js (onnxruntime-web forward pass + self-test)
  worker/    attack-worker.js (owns tf, ort, the model and its layer chain)
  app/, components/, pages/   UI (same structure and styles as ../FFPsim)
tests/       node:test suites; helpers/ (ONNX writer, seeded toy classifier,
             exact branch and bound); benchmarks/ (crown.js, attack-variants.js, triage.js)
```

## Known limitations

The tool is designed to be fast rather than complete. Estimate's Results tab ("Where
the gaps come from") explains the two gaps in detail.

- **Certification is incomplete.** There is no branch and bound over ReLUs or
  α-CROWN (input splitting is used only for properties with ≤ 4 varying
  inputs), so it certifies little at larger ε, on networks not trained for
  verification, or on large regression boxes (reach_prob gcas and robot). For example, on the 6×256 network at ε = 0.05 it certifies 0
  of 12 published-robust images: roughly 750–1,300 of the 1,536 ReLUs are
  unstable, and the margin bounds fall to between −300 and −16,000. No setting
  changes this.
- **Float32 is handled with a margin, not a proof.** Bounds are computed in
  float64 for the real-valued network; a bound must clear its threshold by the
  larger of 10⁻⁵ × max(1, |threshold|) and 10× the float32 disagreement the
  run's self-test measures. This is not a formal float32 proof.
- **The attack misses some counterexamples:** 5 of 150 published ones in
  classification and 3 of 32 in regression (all on the robot benchmark; not
  analysed). The classification one
  analysed (6×256, prop_1, ε = 0.05) sits beyond a region where the margin
  first rises, so the gradient points away from it. More restarts or steps,
  targeted attacks and random sampling do not find it; a gradient-free Square
  Attack found it once but not reliably.
- **Scope:** ReLU networks built from dense and 2-D convolution layers for
  certification (no pooling or residual connections); L∞ only; the six
  largest learned-index properties are excluded as too large; a benchmark run
  takes seconds to about two minutes.
