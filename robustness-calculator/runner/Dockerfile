# easyNNV app image: the newest Vehicle and Marabou, server.py, the easyNNV page and the browser
# libraries it uses, so `docker run` gives the whole app at http://127.0.0.1:8765. Rebuilt daily by
# .github/workflows/runner-image.yml, which publishes it only if smoke_test.py passes.
# Three variants (docker build --target), each with one solver; all share the `app` stage:
#   marabou      Vehicle and Marabou (the default, smallest download);
#   abcrown      Vehicle and alpha-beta-CROWN on the CPU, with PyTorch (a much larger download);
#   abcrown-gpu  Vehicle and alpha-beta-CROWN on an NVIDIA GPU (larger still).
# Build context: the robustness-calculator folder (docker build --target marabou -f runner/Dockerfile .).
# Vehicle publishes builds for Linux, macOS and Windows, but Marabou (maraboupy 2.0.0) only for x86
# Linux and Intel macOS, on Python 3.8-3.11; so the image is linux/amd64 (Apple Silicon Macs run it
# under emulation, slower) on Python 3.11 (Vehicle needs >= 3.10).
# The page's browser libraries, at the versions the public site loads from jsDelivr (keep these
# in step with src/lib/cdn.js and index.html; the smoke test checks they are all present).
# `npm pack` fetches each package's published files only: no dependencies, no install scripts.
FROM node:22-slim AS vendor
WORKDIR /v
RUN npm pack --silent @tensorflow/tfjs@4.22.0 onnxruntime-web@1.20.1 mathjax@3.2.2 \
 && for t in *.tgz; do mkdir -p "x/$t" && tar -xzf "$t" -C "x/$t"; done \
 && n=/out/npm \
 && mkdir -p $n/@tensorflow/tfjs@4.22.0/dist $n/onnxruntime-web@1.20.1/dist $n/mathjax@3.2.2/es5 \
 && cp x/tensorflow-tfjs-4.22.0.tgz/package/dist/tf.fesm.min.js $n/@tensorflow/tfjs@4.22.0/dist/ \
 && cp x/onnxruntime-web-1.20.1.tgz/package/dist/ort.wasm.min.mjs \
       x/onnxruntime-web-1.20.1.tgz/package/dist/ort-wasm-simd-threaded.mjs \
       x/onnxruntime-web-1.20.1.tgz/package/dist/ort-wasm-simd-threaded.wasm $n/onnxruntime-web@1.20.1/dist/ \
 && cp -r x/mathjax-3.2.2.tgz/package/es5/. $n/mathjax@3.2.2/es5/

# What both variants share: Vehicle, the server and the page.
FROM python:3.11-slim AS app

# Pre-built packages only, so no package's install scripts run. No versions pinned: always the newest.
# --no-deps: vehicle-lang declares black, pytest and pre-commit (and their dependencies) as
# requirements, but needs only typing-extensions at run time; every extra package would be one
# more release that could carry malicious code. The smoke test catches a newly needed dependency.
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps \
      vehicle-lang typing-extensions \
 && mkdir -p /app \
 && pip freeze > /app/packages.txt \
 && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin runner

COPY runner/server.py /app/server.py
# The page, served at http://127.0.0.1:8765/ (see server.py, serve_site), and its libraries.
COPY --from=vendor /out /app/vendor
COPY index.html style.css /app/site/
COPY css /app/site/css
COPY src /app/site/src
COPY runner/example /app/site/runner/example

LABEL org.opencontainers.image.source="https://github.com/ckessler2/ckessler2.github.io" \
      org.opencontainers.image.description="easyNNV: Vehicle and a verifier with their own web page, in one container" \
      org.opencontainers.image.licenses="MIT"

ARG REVISION=local
ENV EASYNNV_IMAGE_REVISION=$REVISION EASYNNV_CONTAINER=1 HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8765
ENTRYPOINT ["python", "-I", "/app/server.py"]

# The default image: Vehicle and Marabou (maraboupy, pre-built, newest; see above for --no-deps).
FROM app AS marabou
USER 0
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps maraboupy \
 && pip freeze > /app/packages.txt
USER 10001
ENV EASYNNV_VARIANT=marabou


# alpha-beta-CROWN (https://github.com/Verified-Intelligence/alpha-beta-CROWN, BSD-3), newest
# commit, in its own virtual environment so its pinned PyTorch never meets Vehicle's packages.
# Fetched once (abcrown-src) and installed twice: with CPU-only PyTorch (abcrown) and with PyTorch
# for NVIDIA GPUs, CUDA 12.6 (abcrown-gpu; several GB of GPU libraries more). Built in the full
# python image, which has git (for its auto_LiRPA submodule and its onnx2pytorch fork) and the same
# Python at the same path; only /opt/abcrown is copied into the app image.
FROM python:3.11 AS abcrown-src
RUN git clone --depth 1 --recurse-submodules --shallow-submodules \
      https://github.com/Verified-Intelligence/alpha-beta-CROWN.git /opt/abcrown/src \
 && cd /opt/abcrown/src \
 && git rev-parse HEAD > /opt/abcrown/commit \
 && sed -n 's/^version = "\([0-9.]*\)"/\1/p' pyproject.toml > /opt/abcrown/version \
 && rm -rf /opt/abcrown/src/.git /opt/abcrown/src/auto_LiRPA/.git
COPY runner/install-abcrown.sh /opt/install-abcrown.sh

FROM abcrown-src AS abcrown-build
ARG TORCH_INDEX=https://download.pytorch.org/whl/cpu
RUN sh /opt/install-abcrown.sh "$TORCH_INDEX"

FROM abcrown-src AS abcrown-gpu-build
# CUDA 12.6: PyTorch's newer CUDA builds dropped older GPUs (Pascal, e.g. GTX 1080 Ti; Volta).
ARG TORCH_GPU_INDEX=https://download.pytorch.org/whl/cu126
RUN sh /opt/install-abcrown.sh "$TORCH_GPU_INDEX"

FROM app AS abcrown
COPY --from=abcrown-build /opt/abcrown /opt/abcrown
COPY runner/vehicle-abcrown /opt/abcrown/vehicle-abcrown
ENV EASYNNV_VARIANT=abcrown

# The same with GPU support. Started with --gpus all (and NVIDIA's container toolkit), it runs
# alpha-beta-CROWN on the GPU; without a GPU it falls back to the CPU (vehicle-abcrown).
FROM app AS abcrown-gpu
COPY --from=abcrown-gpu-build /opt/abcrown /opt/abcrown
COPY runner/vehicle-abcrown /opt/abcrown/vehicle-abcrown
ENV EASYNNV_VARIANT=abcrown-gpu NVIDIA_VISIBLE_DEVICES=all NVIDIA_DRIVER_CAPABILITIES=compute,utility
