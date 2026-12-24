#!/bin/sh
# 四套各从点下去走到掷骰屏。用法：ENTER_ART=… ENTER_SITE=… sh all.sh 输出目录 [phone|bare]。分段并行，每段一分钟以内（软件显卡）
out=$1; kind=${2:-phone}
{ for l in star cyber; do for p in 0-45 45-90 90-999; do echo "$l $kind $p"; done; done
  for l in paper surv; do for p in 0-20 20-40 40-60 60-75 75-90 90-999; do echo "$l $kind $p"; done; done; } |
  xargs -P4 -L1 sh -c 'node walk.js $0 $1 "'$out'/$0-$1/$2" ready $2 || exit 1'
