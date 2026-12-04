#!/usr/bin/env bash
# Burn the caption onto a generated 9:16 clip.
# Usage: ./assemble.sh raw.mp4 [output.mp4]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
in="${1:?pass the generated video}"
out="${2:-$here/ad-01-final.mp4}"
ffmpeg -y -i "$in" -i "$here/caption.png" \
  -filter_complex "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1[v];[1:v]scale=720:1280[c];[v][c]overlay=0:0[o]" \
  -map "[o]" -map "0:a?" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "$out"
echo "Saved $out"
