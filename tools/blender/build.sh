#!/bin/sh
# Rebuild every model: PYTHON=/path/to/venv/bin/python tools/blender/build.sh [assets folder]
# Four Blender processes at a time. See README.md in this folder.
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=${1:-$here/../../public/assets}
py=${PYTHON:-python3}
mkdir -p "$out"
"$py" "$here/things.py" "$out" sheet
"$py" "$here/things.py" "$out" names | xargs -P 4 -n 11 "$py" "$here/things.py" "$out" | grep triangles
for who in sundress twintails bob spiky fluffy grandpa worker-female worker-male; do echo $who; done |
  xargs -P 4 -n 1 "$py" "$here/people.py" "$out/characters" | grep triangles
