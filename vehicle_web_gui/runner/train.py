"""Property-driven training for vehicle_web_gui (the image's `train` variant; server.py runs it).

Usage: python -I train.py job.json, in a job folder holding spec.vcl and the job's .onnx and
.idx files. Vehicle compiles the chosen properties to PyTorch losses (vehicle_lang.loss.pytorch);
this script runs each network's ONNX graph in PyTorch, with its weights as trainable tensors,
lowers that loss with Adam, and writes the new weights back into a copy of the same graph
(trained-<name>.onnx). The graph is unchanged, so a network Marabou could read still can.

The loss is the sum of the chosen properties' losses: no ordinary (cross-entropy) loss. Prints JSON lines:
{"event": "start" | "epoch" | "saved", ...}. Errors go to stderr as text.
"""

import inspect
import json
import math
import re
import sys
import time
import warnings

import numpy as np
import onnx
import torch
import torch.nn.functional as F
from onnx import helper, numpy_helper

import vehicle_lang as vcl
from vehicle_lang.loss import pytorch as vehicle_loss

warnings.filterwarnings("ignore", category=UserWarning)  # Vehicle's loss code warns on every step
LOGICS = {"Vehicle": vcl.VehicleDifferentiableLogic, "DL2": vcl.DL2DifferentiableLogic}
IDX_TYPES = {0x08: ">u1", 0x09: ">i1", 0x0B: ">i2", 0x0C: ">i4", 0x0D: ">f4", 0x0E: ">f8"}


def emit(**event):
    print(json.dumps(event), flush=True)


def read_idx(path):
    with open(path, "rb") as f:
        data = f.read()
    if len(data) < 4 or data[0] or data[1] or data[2] not in IDX_TYPES:
        sys.exit(f"{path}: not an IDX file")
    dims = [int.from_bytes(data[4 + 4 * i:8 + 4 * i], "big") for i in range(data[3])]
    values = np.frombuffer(data, IDX_TYPES[data[2]], offset=4 + 4 * len(dims)).reshape(dims)
    return torch.tensor(values.astype(np.float32 if data[2] >= 0x0D else np.int64))


# --- an ONNX graph in PyTorch: the operations Marabou reads, plus a few common ones --------------


def conv(x, w, b, a):
    strides, dilations = a.get("strides", [1, 1]), a.get("dilations", [1, 1])
    pads = a.get("pads", [0] * 2 * (x.dim() - 2))
    if a.get("auto_pad", b"NOTSET") in (b"SAME_UPPER", b"SAME_LOWER"):
        pads = [0] * 2 * (x.dim() - 2)
        for i, size in enumerate(x.shape[2:]):
            total = max((math.ceil(size / strides[i]) - 1) * strides[i] + (w.shape[2 + i] - 1) * dilations[i] + 1 - size, 0)
            small = total // 2
            pads[i], pads[i + len(pads) // 2] = (small, total - small) if a["auto_pad"] == b"SAME_UPPER" else (total - small, small)
    half = len(pads) // 2
    x = F.pad(x, [p for i in reversed(range(half)) for p in (pads[i], pads[i + half])])
    return F.conv2d(x, w, b, strides, 0, dilations, a.get("group", 1)) if x.dim() == 4 else F.conv1d(x, w, b, strides, 0, dilations, a.get("group", 1))


def gemm(x, w, b, a):
    x = x.t() if a.get("transA") else x
    w = w.t() if a.get("transB") else w
    y = a.get("alpha", 1.0) * x @ w
    return y if b is None else y + a.get("beta", 1.0) * b


def reshape(x, shape):
    shape = [int(s) for s in shape]
    return x.reshape([x.shape[i] if s == 0 else s for i, s in enumerate(shape)])


OPS = {
    "Add": lambda a, x, y: x + y, "Sub": lambda a, x, y: x - y, "Mul": lambda a, x, y: x * y,
    "Div": lambda a, x, y: x / y, "MatMul": lambda a, x, y: x @ y, "Neg": lambda a, x: -x,
    "Relu": lambda a, x: F.relu(x), "Sigmoid": lambda a, x: torch.sigmoid(x), "Tanh": lambda a, x: torch.tanh(x),
    "LeakyRelu": lambda a, x: F.leaky_relu(x, a.get("alpha", 0.01)),
    "Softmax": lambda a, x: F.softmax(x, a.get("axis", -1)),
    "Identity": lambda a, x: x, "Dropout": lambda a, x, *rest: x, "Cast": lambda a, x: x,
    "Flatten": lambda a, x: x.reshape(int(np.prod(x.shape[:a.get("axis", 1)])), -1),
    "Reshape": lambda a, x, s: reshape(x, s),
    "Transpose": lambda a, x: x.permute(a.get("perm", list(reversed(range(x.dim()))))),
    "Squeeze": lambda a, x, axes=None: x.squeeze(tuple(int(i) for i in (axes if axes is not None else a.get("axes", range(x.dim()))) if x.shape[int(i)] == 1)),
    "Unsqueeze": lambda a, x, axes=None: unsqueeze(x, axes if axes is not None else a["axes"]),
    "Concat": lambda a, *xs: torch.cat(xs, a["axis"]),
    "Gemm": lambda a, x, w, b=None: gemm(x, w, b, a),
    "Conv": lambda a, x, w, b=None: conv(x, w, b, a),
    "MaxPool": lambda a, x: F.max_pool2d(x, a["kernel_shape"], a.get("strides", a["kernel_shape"]), a.get("pads", [0, 0, 0, 0])[:2]),
    "BatchNormalization": lambda a, x, s, b, m, v: F.batch_norm(x, m, v, s, b, False, 0.0, a.get("epsilon", 1e-5)),
}


def unsqueeze(x, axes):
    for axis in sorted(int(i) % (x.dim() + len(axes)) for i in axes):
        x = x.unsqueeze(axis)
    return x


class OnnxNetwork:
    """Runs an ONNX graph with PyTorch; its float initializers are the trainable weights."""

    def __init__(self, path):
        self.model = onnx.load(path)
        graph = self.model.graph
        self.weights, self.constants = {}, {}
        for init in graph.initializer:
            value = torch.tensor(numpy_helper.to_array(init).copy())
            if value.is_floating_point():
                self.weights[init.name] = value.float().requires_grad_()
            else:
                self.constants[init.name] = value
        for node in graph.node:
            if node.op_type == "Constant":
                self.constants[node.output[0]] = torch.tensor(numpy_helper.to_array(node.attribute[0].t).copy())
            elif node.op_type not in OPS:
                sys.exit(f"{path}: training does not support the ONNX operation {node.op_type}")
        inputs = [i for i in graph.input if i.name not in self.weights and i.name not in self.constants]
        self.input = inputs[0].name
        self.shape = [d.dim_value or 1 for d in inputs[0].type.tensor_type.shape.dim]

    def run(self, x):
        values = {**self.constants, **self.weights, self.input: x}
        for node in self.model.graph.node:
            if node.op_type == "Constant":
                continue
            attrs = {a.name: helper.get_attribute_value(a) for a in node.attribute}
            args = [values[name] if name else None for name in node.input]
            while args and args[-1] is None:
                args.pop()
            values[node.output[0]] = OPS[node.op_type](attrs, *args)
        return values[self.model.graph.output[0].name]

    def __call__(self, x):
        """One input, shaped as the specification declares it. ONNX files often add leading
        dimensions of 1 (a batch of one); they are added here and taken off the output."""
        x = x.float()
        if list(x.shape) == self.shape:
            return self.run(x)
        if int(np.prod(self.shape)) != x.numel():
            sys.exit(f"the network takes inputs of shape {self.shape}, the specification gives {list(x.shape)}")
        added = len(self.shape) - x.dim()
        y = self.run(x.reshape(self.shape))
        while added > 0 and y.dim() > 1 and y.shape[0] == 1:
            y, added = y[0], added - 1
        return y

    def save(self, path):
        for init in self.model.graph.initializer:
            if init.name in self.weights:
                original = numpy_helper.to_array(init)
                init.CopyFrom(numpy_helper.from_array(self.weights[init.name].detach().numpy().astype(original.dtype), init.name))
        onnx.save(self.model, path)


# --- training -----------------------------------------------------------------------------------


def mean_loss(value):
    """A property over a dataset (Vector Bool n) gives one loss per element: take their mean."""
    if isinstance(value, (list, tuple)):
        return torch.stack([mean_loss(v) for v in value]).mean()
    return value.float().mean()


def parameter(text):
    if text in ("True", "False"):
        return text == "True"
    return torch.tensor(float(text)) if re.search(r"[.eE]", text) else int(text)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        job = json.load(f)
    torch.manual_seed(job.get("seed", 0))
    spec = open("spec.vcl", encoding="utf-8").read()
    inferred = re.findall(r"@parameter\s*\(\s*infer\s*=\s*True\s*\)\s*(?:--[^\n]*\n\s*)*([A-Za-z_][\w']*)\s*:", spec)
    networks = {name: OnnxNetwork(path) for name, path in job["networks"].items()}
    datasets = {name: read_idx(path) for name, path in job["datasets"].items()}
    parameters = {name: parameter(value) for name, value in job["parameters"].items()}
    compiled = vehicle_loss.load_specification("spec.vcl", logic=LOGICS[job["logic"]](), declarations=job["properties"])
    # Each loss takes only the declarations it uses (more raise an error).
    losses = [(compiled[name], inspect.signature(compiled[name]).parameters) for name in job["properties"]]

    # Datasets as long as the first one are cut into batches together; the others go in whole.
    size = next(iter(datasets.values())).shape[0] if datasets else 1
    batched = [name for name, data in datasets.items() if data.dim() and data.shape[0] == size]
    batch = min(job["batch"], size)
    weights = [w for network in networks.values() for w in network.weights.values()]
    if not weights:
        sys.exit("the networks have no weights to train")
    optimizer = torch.optim.Adam(weights, lr=job["learningRate"])
    emit(event="start", epochs=job["epochs"], batches=math.ceil(size / batch), weights=sum(w.numel() for w in weights))
    started = time.monotonic()
    for epoch in range(1, job["epochs"] + 1):
        order = torch.randperm(size)
        total = 0.0
        for first in range(0, size, batch):
            chosen = order[first:first + batch]
            data = {name: (value[chosen] if name in batched else value) for name, value in datasets.items()}
            n = len(chosen) if batched else size
            optimizer.zero_grad()
            given = {**networks, **data, **parameters, **{name: n for name in inferred if name not in parameters}}
            loss = sum(mean_loss(fn(**{k: v for k, v in given.items() if k in wanted})) for fn, wanted in losses)
            if not torch.isfinite(loss):
                sys.exit(f"epoch {epoch}: the loss is {loss.item()}, not a number training can lower. Nothing was saved. "
                         "Try the Vehicle logic, or a smaller learning rate.")
            loss.backward()
            optimizer.step()
            total += loss.item() * len(chosen)
        emit(event="epoch", epoch=epoch, loss=total / size, seconds=round(time.monotonic() - started, 2))
    for name, network in networks.items():
        network.save(f"trained-{name}.onnx")
    emit(event="saved", networks=list(networks))


if __name__ == "__main__":
    main()
