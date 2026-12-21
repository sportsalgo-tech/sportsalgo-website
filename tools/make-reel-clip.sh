#!/usr/bin/env bash
# Cuts a short silent background loop (and its poster image) for the home-page reel band.
#   tools/make-reel-clip.sh <video.mp4> <start, e.g. 1:05> <name> [seconds=10] [crop, e.g. 776:480:0:0]
# Writes site/reel/<name>.mp4 and site/reel/<name>.jpg. Then add the clip to REEL in site/site-config.js.
# Download your own videos from YouTube Studio → Content → ⋮ → Download.
set -euo pipefail
IN="$1"; START="$2"; NAME="$3"; LEN="${4:-10}"; CROP="${5:-}"
cd "$(dirname "$0")/.."
mkdir -p site/reel
VF="scale='min(1280,iw)':-2"
[ -n "$CROP" ] && VF="crop=$CROP,$VF"
ffmpeg -v error -y -ss "$START" -i "$IN" -t "$LEN" -an -vf "$VF" -c:v libx264 -preset veryfast -crf 27 \
  -profile:v high -pix_fmt yuv420p -movflags +faststart "site/reel/$NAME.mp4"
ffmpeg -v error -y -i "site/reel/$NAME.mp4" -frames:v 1 -q:v 4 "site/reel/$NAME.jpg"
ls -la "site/reel/$NAME.mp4" "site/reel/$NAME.jpg"
