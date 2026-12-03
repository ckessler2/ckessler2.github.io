# easyNNV app image: the newest Vehicle and Marabou, server.py, the easyNNV page and the browser
# libraries it uses, so `docker run` gives the whole app at http://127.0.0.1:8765. Rebuilt daily by
# .github/workflows/runner-image.yml, which publishes it only if smoke_test.py passes.
# Given a command (docker run IMAGE vehicle verify ...), it runs that instead (server.py).
# Build context: the easyNNV folder (docker build --target marabou -f runner/Dockerfile .).
# Vehicle publishes builds for Linux, macOS and Windows, but Marabou (maraboupy 2.0.0) only for x86
# Linux and Intel macOS, on Python 3.8-3.11; so the image is linux/amd64 (Apple Silicon Macs run it
# under emulation, slower) on Python 3.11 (Vehicle needs >= 3.10).
# The page's browser libraries, at the versions the public site loads from jsDelivr (keep these
# in step with src/lib/cdn.js and index.html; the smoke test checks they are all present).
# `npm pack` fetches each package's published files only: no dependencies, no install scripts.
FROM node:22-slim AS vendor
WORKDIR /v
# easyNNV needs only onnxruntime-web (to check counterexamples with the network); TensorFlow.js and
# MathJax were for Estimate, which moved to ../Estimate.
RUN npm pack --silent onnxruntime-web@1.20.1 \
 && for t in *.tgz; do mkdir -p "x/$t" && tar -xzf "$t" -C "x/$t"; done \
 && n=/out/npm \
 && mkdir -p $n/onnxruntime-web@1.20.1/dist \
 && cp x/onnxruntime-web-1.20.1.tgz/package/dist/ort.wasm.min.mjs \
       x/onnxruntime-web-1.20.1.tgz/package/dist/ort-wasm-simd-threaded.mjs \
       x/onnxruntime-web-1.20.1.tgz/package/dist/ort-wasm-simd-threaded.wasm $n/onnxruntime-web@1.20.1/dist/

# Vehicle, the server and the page.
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
# For scripts and CI: vehicle verify with an exit code that says whether every property holds.
COPY --chmod=755 runner/easynnv-verify /usr/local/bin/easynnv-verify
# The page, served at http://127.0.0.1:8765/ (see server.py, serve_site), and its libraries.
COPY --from=vendor /out /app/vendor
COPY index.html style.css screenshot.png /app/site/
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

# The image: Vehicle and Marabou (maraboupy, pre-built, newest; see above for --no-deps).
FROM app AS marabou
USER 0
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps maraboupy \
 && pip freeze > /app/packages.txt
USER 10001

