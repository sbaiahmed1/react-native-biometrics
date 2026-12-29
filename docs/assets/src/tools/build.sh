#!/bin/sh
# Compiles the Swift tools into a folder: frames, encode, mux and gif.
#   sh build.sh <output folder>
# They use AVFoundation, so they need macOS with the Xcode command line tools.
set -e
out=${1:?Usage: sh build.sh <output folder>}
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"
for tool in frames encode mux gif; do
  swiftc -O "$here/$tool.swift" -o "$out/$tool" 2>&1 | grep "error:" && exit 1
done
echo "built frames, encode, mux and gif in $out"
