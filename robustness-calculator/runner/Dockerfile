# easyNNV app image: the newest Vehicle and Marabou, server.py, the easyNNV page and the browser
# libraries it uses, so `docker run` gives the whole app at http://127.0.0.1:8765. Rebuilt daily by .github/workflows/runner-image.yml, which publishes it only if smoke_test.py passes.
# Build context: the robustness-calculator folder (docker build -f runner/Dockerfile .).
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

FROM python:3.11-slim

# Pre-built packages only, so no package's install scripts run. No versions pinned: always the newest.
# --no-deps: vehicle-lang declares black, pytest and pre-commit (and their dependencies) as
# requirements, but needs only typing-extensions at run time; every extra package would be one
# more release that could carry malicious code. The smoke test catches a newly needed dependency.
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps \
      vehicle-lang maraboupy typing-extensions \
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
      org.opencontainers.image.description="easyNNV: Vehicle and Marabou with their own web page, in one container" \
      org.opencontainers.image.licenses="MIT"

ARG REVISION=local
ENV EASYNNV_IMAGE_REVISION=$REVISION EASYNNV_CONTAINER=1 HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8765
ENTRYPOINT ["python", "-I", "/app/server.py"]
