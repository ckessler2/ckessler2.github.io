// Example specifications for Verify. Except for the tiny built-in one, they come from the Vehicle
// tutorial (https://vehicle-lang.github.io/tutorial/) and are fetched on demand from its repository
// on GitHub, at a pinned commit; none are hosted here.
//
// Paths point at real files, not the tutorial's symbolic links (GitHub serves a link as its
// target's path). Results and times were measured with the runner image (2 CPUs, 4 GB).

export const TUTORIAL_REPO = "https://github.com/vehicle-lang/vehicle-tutorial";
export const TUTORIAL_COMMIT = "f19f48d583a9a27b6d8a60a7b334793478b5e9a1";
const RAW = `https://raw.githubusercontent.com/vehicle-lang/vehicle-tutorial/${TUTORIAL_COMMIT}/`;

const chapter = (n) => `${TUTORIAL_REPO}/tree/${TUTORIAL_COMMIT}/chapter-${n}`;
const R = "resources-by-dataset/";
const FMNIST = "chapter-3/exercises/FMNIST/";
const PDT = "chapter-4/chapter-code/capucci-pdt/";
const ACAS2 = "chapter-4/solutions/acas2/";
const WIND = "chapter-5/";

/**
 * Groups of examples. Each example: spec (path), networks {name: path}, datasets {name: path or
 * {path, first}} (first: keep only the first n entries of an IDX file), parameters {name: value},
 * properties (names ticked; default all), timeout (s), expect {holds, fails}: the verdicts that
 * runner/tutorial_test.mjs checks on each image build. `local` examples come from this site.
 * Training examples also have: steps (shown beside the editor), patch ({note: [lines], replace:
 * [[from, to]]}: text changed in the fetched specification, with the note at its top), and train: the Train panel's settings, and
 * rounds [{ epochs?, learningRate?, from?: "original", holds, fails }]: each round trains (from the
 * last round's network, or the original) and verifies; tutorial_test.mjs --training checks them.
 */
export const EXAMPLE_GROUPS = [
  {
    title: "Built in",
    examples: [
      {
        id: "tiny",
        title: "Tiny ReLU network",
        expect: { holds: 1, fails: 1 },
        local: true,
        spec: "./runner/example/spec.vcl",
        networks: { f: "./runner/example/model.onnx" },
      },
    ],
  },
  {
    title: "Tutorial chapter 2: ACAS Xu",
    href: chapter(2),
    examples: [
      {
        id: "acas-p3",
        title: "ACAS Xu, property 3",
        expect: { holds: 0, fails: 1 },
        spec: "chapter-2/chapter-code/acasXu.vcl",
        networks: { acasXu: `${R}acasXu/acasXu_1_7.onnx` },
      },
      {
        id: "iris",
        title: "Iris flower classifier (exercise 4)",
        expect: { holds: 1, fails: 5 },
        spec: `${R}iris/iris-possible-answers.vcl`,
        networks: { iris: `${R}iris/iris_model.onnx` },
        // property0 only checks that the files load, and Vehicle 0.29 cannot compile it.
        properties: ["property1", "property2", "property3", "property4", "property5", "property6"],
      },
    ],
  },
  {
    title: "Tutorial chapter 3: MNIST robustness",
    href: chapter(3),
    examples: [
      {
        id: "mnist",
        title: "MNIST robustness, 2 images",
        expect: { holds: 2, fails: 0 },
        spec: `${R}mnist/mnist-robustness.vcl`,
        networks: { classifier: `${R}mnist/mnist-classifier.onnx` },
        datasets: { trainingImages: `${R}mnist/t2-images.idx`, trainingLabels: `${R}mnist/t2-labels.idx` },
        parameters: { epsilon: "0.005" },
      },
      {
        id: "mnist-scr",
        title: "Strong classification robustness (exercise 4)",
        expect: { holds: 2, fails: 0 },
        spec: "chapter-3/solutions/mnist-robustness-scr.vcl",
        networks: { classifier: `${R}mnist/mnist-classifier.onnx` },
        datasets: { trainingImages: `${R}mnist/t2-images.idx`, trainingLabels: `${R}mnist/t2-labels.idx` },
        parameters: { epsilon: "0.005" },
      },
      {
        id: "fmnist",
        title: "Fashion-MNIST robustness, 10 images (exercise 7)",
        expect: { holds: 10, fails: 0 },
        spec: `${FMNIST}fashionRobustness-solution.vcl`,
        networks: { classifier: `${FMNIST}fashion1l32n.onnx` },
        datasets: {
          trainingImages: { path: `${FMNIST}idxdata/0-49Images.idx`, first: 10 },
          trainingLabels: { path: `${FMNIST}idxdata/0-49Labels.idx`, first: 10 },
        },
        parameters: { epsilon: "0.005" },
      },
      {
        id: "hyperrec",
        title: "Robustness over a box of inputs (exercise 5 sample)",
        expect: { holds: 0, fails: 1 },
        spec: "chapter-3/solutions/hyperrec/spec.vcl",
        networks: { classifier: "chapter-3/solutions/hyperrec/adv.onnx" },
        datasets: { inputs: "chapter-3/solutions/hyperrec/5inputs.idx" },
      },
    ],
  },
  {
    title: "Tutorial chapter 4: before and after property-driven training",
    href: chapter(4),
    examples: [
      {
        id: "acas-shipped",
        title: "ACAS Xu network 1_8, as shipped",
        expect: { holds: 1, fails: 3 },
        spec: `${ACAS2}acasXu-upstream.vcl`,
        networks: { acasXu: `${ACAS2}acasXu_1_8.onnx` },
        properties: ["property1", "property3", "property4", "property9"],
      },
      {
        id: "acas-trained",
        title: "ACAS Xu network 1_8, after training",
        expect: { holds: 4, fails: 0 },
        spec: `${ACAS2}acasXu-upstream.vcl`,
        networks: { acasXu: `${ACAS2}models/acasXu_1_8_cyc3reset_e30.onnx` },
        properties: ["property1", "property3", "property4", "property9"],
      },
      {
        id: "fmnist-vanilla",
        title: "Fashion-MNIST, trained the ordinary way",
        expect: { holds: 6, fails: 4 },
        spec: `${PDT}fashionRobustness-solution.vcl`,
        networks: { classifier: `${PDT}vanilla_e100.onnx` },
        datasets: {
          trainingImages: { path: `${PDT}0-49Images.idx`, first: 10 },
          trainingLabels: { path: `${PDT}0-49Labels.idx`, first: 10 },
        },
        parameters: { epsilon: "0.02" },
      },
      {
        id: "fmnist-pdt",
        title: "Fashion-MNIST, after property-driven training",
        expect: { holds: 8, fails: 2 },
        spec: `${PDT}fashionRobustness-solution.vcl`,
        networks: { classifier: `${PDT}capucci-models-v028/capucci_v028_e10.onnx` },
        datasets: {
          trainingImages: { path: `${PDT}0-49Images.idx`, first: 10 },
          trainingLabels: { path: `${PDT}0-49Labels.idx`, first: 10 },
        },
        parameters: { epsilon: "0.02" },
      },
    ],
  },
  {
    title: "Tutorial chapter 5: wind controller",
    href: chapter(5),
    examples: [
      {
        id: "wind",
        title: "Wind controller",
        expect: { holds: 1, fails: 0 },
        spec: `${WIND}chapter-code/windController.vcl`,
        networks: { controller: `${WIND}chapter-code/controller.onnx` },
      },
      {
        id: "wind-records",
        title: "Wind controller with records (exercise 3)",
        expect: { holds: 1, fails: 0 },
        spec: `${WIND}solutions/windController-records-solution.vcl`,
        networks: { controller: `${WIND}chapter-code/controller.onnx` },
      },
      {
        id: "wind-centred",
        title: "Centred stability (exercise 4)",
        expect: { holds: 2, fails: 0 },
        spec: `${WIND}solutions/windController-centred-stability-solution.vcl`,
        networks: { controller: `${WIND}chapter-code/controller.onnx` },
      },
      {
        id: "wind-parameters",
        title: "Stability with parameters (challenge)",
        expect: { holds: 1, fails: 0 },
        spec: `${WIND}solutions/windController-parameterised-stability-solution.vcl`,
        networks: { controller: `${WIND}chapter-code/controller.onnx` },
        parameters: { maxDistance: "0.2", maxSensorChange: "0.2", maxSpeed: "0.5" },
      },
    ],
  },
];

// The tiny network's property belowOneAndAHalf fails (outputs reach 2); training lowers them.
const TINY_TRAIN = { epochs: 5, learningRate: 0.01, batch: 32, logic: "Vehicle" };
// Vehicle 0.30.0 compiles `i != j => …` to a loss that is always 0, so training could not change
// these. Without the implication they mean the same, except at exact ties.
const ACAS_PATCH = {
  note: [
    "Changed by vehicle_web_gui: minimalScore and maximalScore are written without",
    '"i != j =>", which Vehicle 0.30.0 turns into a loss that is always 0, so training',
    "could not change them. The meaning is the same, except at exact ties.",
  ],
  replace: [
    ["minimalScore i x = forall j . i != j => normAcasXu x ! i < normAcasXu x ! j", "minimalScore i x = forall j . normAcasXu x ! i <= normAcasXu x ! j"],
    ["maximalScore i x = forall j . i != j => normAcasXu x ! i > normAcasXu x ! j", "maximalScore i x = forall j . normAcasXu x ! i >= normAcasXu x ! j"],
  ],
};

EXAMPLE_GROUPS.push({
  title: "Training (needs the training image)",
  href: chapter(4),
  examples: [
    {
      id: "train-tiny",
      title: "Tiny network: train a failing property",
      expect: { holds: 1, fails: 1 },
      local: true,
      spec: "./runner/example/spec.vcl",
      networks: { f: "./runner/example/model.onnx" },
      train: { ...TINY_TRAIN, properties: ["belowOneAndAHalf"], rounds: [{ holds: 1, fails: 1 }, { from: "original", epochs: 20, holds: 2, fails: 0 }] },
      steps: [
        "Verify: belowOneAndAHalf fails.",
        "Train ▾ → Start training (5 epochs), then Verify: it still fails.",
        "Under Networks ▾, choose the original. Train with 20 epochs, then Verify: both hold.",
        "Networks ▾ keeps each version and its last result: switch and Verify to compare.",
      ],
    },
    {
      id: "train-points",
      title: "Two points: train a property over a dataset",
      expect: { holds: 1, fails: 1 },
      local: true,
      spec: "./runner/example/points.vcl",
      networks: { f: "./runner/example/model.onnx" },
      datasets: { points: "./runner/example/points.idx" },
      train: { ...TINY_TRAIN, properties: ["nearPoints"], rounds: [{ holds: 1, fails: 1 }, { from: "original", epochs: 20, holds: 2, fails: 0 }] },
      steps: [
        "Verify: nearPoints holds near the first point, not the second.",
        "Train ▾ → Start training (5 epochs), then Verify: the second still fails.",
        "Under Networks ▾, choose the original. Train with 20 epochs, then Verify: both hold.",
      ],
    },
    {
      id: "train-acas",
      title: "ACAS Xu network 1_8: train property 9",
      expect: { holds: 1, fails: 3 },
      spec: `${ACAS2}acasXu-upstream.vcl`,
      patch: ACAS_PATCH,
      networks: { acasXu: `${ACAS2}acasXu_1_8.onnx` },
      properties: ["property1", "property3", "property4", "property9"],
      train: { properties: ["property9"], epochs: 1, learningRate: 0.001, batch: 32, logic: "Vehicle", rounds: [{ holds: 1, fails: 3 }, { holds: 3, fails: 1 }, { holds: 4, fails: 0 }] },
      steps: [
        "Verify: only property1 of the four holds.",
        "Train ▾ → Start training (property9, 1 epoch), then Verify: no change yet.",
        "Train again (it continues from the trained network), then Verify: 3 of 4 hold.",
        "Once more: all 4 hold. Under Networks ▾, go back to any version, or try other settings from the original.",
        "Training uses only the properties, no flight data, so the network may now advise differently elsewhere.",
      ],
    },
  ],
});

export const EXAMPLES = EXAMPLE_GROUPS.flatMap((group) => group.examples);

const urlOf = (example, path) => (example.local ? path : RAW + path);

async function fetchOk(url, kind) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return kind === "text" ? response.text() : new Uint8Array(await response.arrayBuffer());
}

const fileName = (path) => path.split("/").pop();
const IDX_BYTES = { 0x08: 1, 0x09: 1, 0x0b: 2, 0x0c: 4, 0x0d: 4, 0x0e: 8 };

/** The first n entries of an IDX file (header: 0, 0, type, number of dimensions, then the sizes). */
export function firstEntries(bytes, n) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = IDX_BYTES[bytes[2]];
  const dims = bytes[3];
  if (view.getUint16(0) !== 0 || !size || dims < 1) throw new Error("not an IDX file");
  const header = 4 + 4 * dims;
  let entry = size;
  for (let d = 1; d < dims; d++) entry *= view.getUint32(4 + 4 * d);
  const count = Math.min(n, view.getUint32(4));
  const out = bytes.slice(0, header + entry * count);
  new DataView(out.buffer).setUint32(4, count);
  return out;
}

/** The specification with each [from, to] replaced, and the patch's note (comment lines) at the top. */
function patched(text, patch) {
  if (!patch) return text;
  for (const [from, to] of patch.replace) {
    if (!text.includes(from)) throw new Error(`the specification no longer contains: ${from}`);
    text = text.replace(from, to);
  }
  return `${patch.note.map((line) => `-- ${line}`).join("\n")}\n\n${text}`;
}

/** Fetch every file of an example. Returns { specification, networks, datasets, parameters, properties, timeout }. */
export async function fetchExample(example) {
  const entries = (obj) => Object.entries(obj ?? {});
  const [specification, networks, datasets] = await Promise.all([
    fetchOk(urlOf(example, example.spec), "text").then((text) => patched(text, example.patch)),
    Promise.all(
      entries(example.networks).map(async ([name, path]) => [
        name,
        { fileName: `${fileName(path)} (example)`, bytes: await fetchOk(urlOf(example, path), "bytes") },
      ]),
    ),
    Promise.all(
      entries(example.datasets).map(async ([name, source]) => {
        const { path, first } = typeof source === "string" ? { path: source } : source;
        let bytes = await fetchOk(urlOf(example, path), "bytes");
        if (first) bytes = firstEntries(bytes, first);
        const label = first ? `${fileName(path)}, first ${first} (example)` : `${fileName(path)} (example)`;
        return [name, { fileName: label, bytes, extension: path.split(".").pop().toLowerCase() }];
      }),
    ),
  ]);
  return {
    specification,
    networks: Object.fromEntries(networks),
    datasets: Object.fromEntries(datasets),
    parameters: { ...(example.parameters ?? {}) },
    properties: example.properties ?? null,
    timeout: example.timeout ?? null,
    train: example.train ?? null,
    steps: example.steps ?? null,
  };
}
