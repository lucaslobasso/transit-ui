#!/usr/bin/env bash
# Rebuilds fonts/FiraCode-<weight>.woff2 + .woff from the official Fira Code release.
#
# Usage: tools/build-fonts.sh <dir-with-FiraCode-*.ttf> [weights]
#   1. Download Fira_Code_v6.2.zip from https://github.com/tonsky/FiraCode/releases into a new,
#      empty scratch dir and unzip it there (untrusted: nothing from it is executed).
#   2. tools/build-fonts.sh /path/to/scratch/x/ttf            (default weights: 400 500 600 700)
#   3. Copy the OFL from https://github.com/tonsky/FiraCode/blob/6.2/LICENSE to fonts/OFL.txt.
#
# fonttools runs in a throwaway python:3.12-slim container; nothing is installed on the host.
# Subset: Basic Latin, Latin-1 Supplement, Latin Extended-A, General Punctuation, currency,
# letterlike, arrows, math operators, misc technical, box drawing, block elements, geometric
# shapes. --layout-features='*' keeps calt/liga/ss*/cv* (Fira Code's ligatures are unencoded
# glyphs reached through GSUB, so they survive through the layout closure).
set -euo pipefail

SRC="${1:?usage: tools/build-fonts.sh <ttf-dir> [weights]}"
WEIGHTS="${2:-400 500 600 700}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$HERE/fonts"
mkdir -p "$OUT"

# Git Bash on Windows: docker needs Windows paths and no MSYS path rewriting.
winpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else echo "$1"; fi; }
export MSYS_NO_PATHCONV=1

UNICODES="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0192,U+02C6,U+02C7,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2116,U+2122,U+2190-21FF,U+2200-22FF,U+2300-23FF,U+2500-257F,U+2580-259F,U+25A0-25FF,U+FB01,U+FB02,U+FFFD"

docker run --rm \
  -v "$(winpath "$(cd "$SRC" && pwd)"):/src:ro" \
  -v "$(winpath "$OUT"):/out" \
  -e WEIGHTS="$WEIGHTS" -e UNICODES="$UNICODES" \
  python:3.12-slim sh -c '
    set -e
    pip install --quiet --disable-pip-version-check --root-user-action=ignore fonttools brotli
    for w in $WEIGHTS; do
      case $w in 400) n=Regular;; 500) n=Medium;; 600) n=SemiBold;; 700) n=Bold;; *) echo "bad weight $w"; exit 1;; esac
      for f in woff2 woff; do
        pyftsubset /src/FiraCode-$n.ttf --unicodes="$UNICODES" --layout-features="*" \
          --flavor=$f --no-hinting --desubroutinize --name-IDs="*" --name-languages="*" \
          --output-file=/out/FiraCode-$w.$f
      done
    done
    ls -l /out'
