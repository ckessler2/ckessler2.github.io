#!/bin/sh
# Installs alpha-beta-CROWN (fetched to /opt/abcrown/src by the Dockerfile) into its own virtual
# environment, with PyTorch from the given package index: CPU-only or a CUDA build.
# Usage: install-abcrown.sh TORCH_INDEX
set -eu
index="$1"
cd /opt/abcrown/src
# The PyTorch version alpha-beta-CROWN pins (pyproject.toml), from the chosen index.
torch="$(sed -n 's/^ *"torch==\([0-9.]*\)",.*/\1/p' pyproject.toml | head -1)"
python -m venv /opt/abcrown/venv
/opt/abcrown/venv/bin/pip install --no-cache-dir --index-url "$index" "torch==$torch" torchvision
/opt/abcrown/venv/bin/pip install --no-cache-dir /opt/abcrown/src
/opt/abcrown/venv/bin/pip freeze > /opt/abcrown/packages.txt
