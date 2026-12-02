// The pinned onnxruntime-web the page loads from jsDelivr (on github.io; the app serves its own copy,
// see runner/Dockerfile) to check counterexamples with the network.

export const ORT_VERSION = "1.20.1";

export const ORT_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort.wasm.min.mjs`;
export const ORT_WASM_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
