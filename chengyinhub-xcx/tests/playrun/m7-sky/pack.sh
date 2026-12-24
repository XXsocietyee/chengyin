#!/bin/sh
# sh pack.sh <录像目录> <名字> [每帧多少毫秒]   → shots/<名字>.mp4，780×844，左网页右小程序
set -e; D="$1/$2"; R="1000/${3:-40}"; O="$(dirname "$0")/shots/$2.mp4"
ffmpeg -loglevel error -y -framerate $R -i "$D/web/%04d.jpg" -framerate $R -i "$D/mini/%04d.jpg" -filter_complex "[0]scale=390:844[a];[1]scale=390:844[b];[a][b]hstack" -c:v libx264 -crf 23 -preset slow -pix_fmt yuv420p -movflags +faststart "$O"
