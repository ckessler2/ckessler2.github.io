# vehicle_web_gui app image: the newest Vehicle and Marabou, server.py and the vehicle_web_gui page, so `docker run` gives the whole app at http://127.0.0.1:8765. Rebuilt daily by
# .github/workflows/runner-image.yml, which publishes it only if smoke_test.py passes.
# Given a command (docker run IMAGE vehicle verify ...), it runs that instead (server.py).
# Build context: the vehicle_web_gui folder (docker build --target marabou -f runner/Dockerfile .).
# Vehicle publishes builds for Linux, macOS and Windows, but Marabou (maraboupy 2.0.0) only for x86
# Linux and Intel macOS, on Python 3.8-3.11; so the image is linux/amd64 (Apple Silicon Macs run it
# under emulation, slower) on Python 3.11 (Vehicle needs >= 3.10).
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
COPY --chmod=755 runner/vehicle-web-gui-verify /usr/local/bin/vehicle-web-gui-verify
# Its name before the rename to vehicle_web_gui (2026-12-04), so older run records still work.
RUN ln -s vehicle-web-gui-verify /usr/local/bin/easynnv-verify
# The page, served at http://127.0.0.1:8765/ (see server.py, serve_site).
COPY index.html site.css style.css screenshot.png logo.png /app/site/
COPY css /app/site/css
COPY fonts /app/site/fonts
COPY src /app/site/src
COPY runner/example /app/site/runner/example

LABEL org.opencontainers.image.source="https://github.com/ckessler2/ckessler2.github.io" \
      org.opencontainers.image.description="vehicle_web_gui: Vehicle and a verifier with their own web page, in one container" \
      org.opencontainers.image.licenses="MIT"

ARG REVISION=local
ENV VEHICLE_WEB_GUI_IMAGE_REVISION=$REVISION VEHICLE_WEB_GUI_CONTAINER=1 HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8765
ENTRYPOINT ["python", "-I", "/app/server.py"]

# The image: Vehicle and Marabou (maraboupy, pre-built, newest; see above for --no-deps).
FROM app AS marabou
USER 0
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps maraboupy \
 && pip freeze > /app/packages.txt
USER 10001


# Optional, tag `train`: property-driven training (train.py, the page's Train button). CPU PyTorch
# from PyTorch's own index (PyPI's build carries CUDA, several GB more), onnx, and what Vehicle's
# loss code and PyTorch import (vehicle-lang's own list includes pytest and pre-commit, so the
# packages are named here; the smoke test catches a newly needed one). About 1 GB more.
FROM marabou AS train
USER 0
RUN pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps \
      --index-url https://download.pytorch.org/whl/cpu torch \
 && pip install --no-cache-dir --only-binary=:all: --upgrade --no-deps \
      numpy onnx protobuf ml_dtypes jaxtyping wadler_lindig black click mypy_extensions packaging \
      pathspec platformdirs pytokens sympy mpmath networkx jinja2 MarkupSafe filelock fsspec \
 && pip freeze > /app/packages.txt
COPY runner/train.py /app/train.py
USER 10001
