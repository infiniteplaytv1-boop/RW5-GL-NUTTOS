#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/build_sample_rpk.py
make clean
make test
echo "--- Compiled Artifacts in RW5-NutOS/dist-bin ---"
ls -lh dist-bin/
sha256sum dist-bin/*
