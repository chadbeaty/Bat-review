#!/usr/bin/env bash
# Finish a generated 9:16 clip: drop the AI audio, and burn in a caption PNG if one is given.
# Usage: ./finish.sh raw.mp4 out.mp4 [caption.png]
set -euo pipefail
in="${1:?pass the generated video}"
out="${2:?pass the output file}"
cap="${3:-}"
if [ -z "$cap" ]; then
  ffmpeg -y -i "$in" -an -c:v copy -movflags +faststart "$out"
else
  ffmpeg -y -i "$in" -i "$cap" \
    -filter_complex "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1[v];[1:v]scale=720:1280[c];[v][c]overlay=0:0[o]" \
    -map "[o]" -an -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart "$out"
fi
echo "Saved $out"
