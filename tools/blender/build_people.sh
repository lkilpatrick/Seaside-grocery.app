#!/bin/sh
# Builds every person, a few at a time. PYTHON is a Python 3.13 with bpy, numpy and Pillow (see README.md).
cd "$(dirname "$0")" || exit 1
OUT=${1:-../../public/assets/characters}
printf '%s\n' sundress twintails bob spiky fluffy grandpa worker-female worker-male |
  xargs -P 4 -I{} "${PYTHON:-python3}" people.py "$OUT" {} | grep triangles
