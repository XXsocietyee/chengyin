#!/bin/bash
# 改前改后并排：sheet.sh 改前那份 chengyinhub-xcx 改后那份 出图目录。红线上面是改前，下面是改后
set -e; T=$(mktemp -d); mkdir -p "$3"
one() { for l in $3; do (cd "$1" && node tests/playrun/story-land/film.js $l "$T/$2-$l.png"); done; }
one "$1" old "stardust paper" & one "$1" old "survival cyber" & one "$2" new "stardust paper" & one "$2" new "survival cyber" & wait
for l in stardust paper survival cyber; do
  ffmpeg -y -v error -i $T/old-$l.png -i $T/new-$l.png -filter_complex "[0]pad=iw:ih+14:0:0:red[a];[a][1]vstack" -q:v 4 "$3/$l.jpg"
  ffmpeg -y -v error -i $T/old-$l-top.png -i $T/new-$l-top.png -filter_complex "[0]pad=iw:ih+8:0:0:red[a];[a][1]vstack" $T/top-$l.png
done
ffmpeg -y -v error -i $T/top-stardust.png -i $T/top-paper.png -i $T/top-survival.png -i $T/top-cyber.png -filter_complex "[0]pad=iw:ih+20[a];[1]pad=iw:ih+20[b];[2]pad=iw:ih+20[c];[a][b][c][3]vstack=4" -q:v 3 "$3/top.jpg"
