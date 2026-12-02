// Writes the image's example networks (node make-model.js, from this folder):
//   model.onnx (spec.vcl): the page's first example and the smoke test's main check;
//   points.idx (points.vcl): two input points for model.onnx, for a property per dataset element;
//   conv.onnx (conv.vcl): a small convolutional network in the style of older ONNX files (SAME
//     padding, a Reshape to a fixed batch size of 1), which the smoke test verifies with each solver.
// 2 inputs -> 2 ReLU units -> 1 output: y = relu(x0 + x1) + relu(x0 - x1).
// On [0, 1]^2 the largest output is 2 (at x0 = 1).
import { writeFileSync } from "node:fs";
import { model, node, tensor } from "../../tests/helpers/onnx-writer.js";

const bytes = model({
  nodes: [
    node("MatMul", ["x", "W1"], ["a"]),
    node("Relu", ["a"], ["h"]),
    node("MatMul", ["h", "W2"], ["y"]),
  ],
  initializers: [tensor("W1", [2, 2], [1, 1, 1, -1]), tensor("W2", [2, 1], [1, 1])],
  input: ["x", [2]],
  output: ["y", [1]],
});
writeFileSync(new URL("./model.onnx", import.meta.url), bytes);

// conv.onnx: x [1, 1, 3, 3] -> Conv 2x2, all weights 1, auto_pad SAME_UPPER (pads the bottom and right
// edges) -> Relu -> Reshape [1, 9] -> MatMul with ones [9, 1]: y = the sum of the nine 2x2 window
// sums. On [0, 1]^9 its largest output is 25 (every input 1: four windows of 4, four of 2, one of 1).
const conv = model({
  nodes: [
    node("Conv", ["x", "K"], ["c"], { kernel_shape: [2, 2], auto_pad: { string: "SAME_UPPER" } }),
    node("Relu", ["c"], ["r"]),
    node("Reshape", ["r", "shape"], ["flat"]),
    node("MatMul", ["flat", "W"], ["y"]),
  ],
  initializers: [
    tensor("K", [1, 1, 2, 2], [1, 1, 1, 1]),
    tensor("shape", [2], [1, 9], "int64"),
    tensor("W", [9, 1], Array(9).fill(1)),
  ],
  input: ["x", [1, 1, 3, 3]],
  output: ["y", [1, 1]],
});
writeFileSync(new URL("./conv.onnx", import.meta.url), conv);

// points.idx: an IDX file (float64, shape [2, 2]) with the points (0.1, 0.1) and (0.9, 0.9).
const points = [0.1, 0.1, 0.9, 0.9];
const idx = new DataView(new ArrayBuffer(4 + 2 * 4 + points.length * 8));
idx.setUint8(2, 0x0e); // float64
idx.setUint8(3, 2); // two dimensions
idx.setUint32(4, 2);
idx.setUint32(8, 2);
points.forEach((v, i) => idx.setFloat64(12 + 8 * i, v));
writeFileSync(new URL("./points.idx", import.meta.url), new Uint8Array(idx.buffer));
