#!/bin/sh
# 新装的手机第一次点，每 50 毫秒一格，四套。用法：ENTER_ART=… ENTER_SITE=… sh first.sh 输出目录 [哪几套] [first|last]
# first 分包、图各晚 5 秒到；last 骰子的分包 4 秒、故事页的再 9 秒：票先飞，停着等。等的那段画得快；演的那段软件显卡慢，切开并行
out=$1; how=${3:-first}; if [ $how = last ]; then a=116; n=16; z=390; else a=204; n=14; z=345; fi; { for l in ${2:-star cyber paper surv}; do
    echo "$l 0-$a"; i=$a; while [ $i -lt $z ]; do echo "$l $i-$((i + n))"; i=$((i + n)); done; echo "$l $i-999"; done; } |
  xargs -P4 -L1 sh -c 'node walk.js $0 phone "'$out'/$0-'$how'/$1" '$how' $1 || exit 1'
