#!/bin/sh
# 新装的手机第一次点，每 50 毫秒一格，四套。用法：ENTER_ART=… ENTER_SITE=… sh first.sh 输出目录 [哪几套] [first|last]
# first 分包、图各晚 5 秒到；last 故事页的分包最后到（14 秒）。等的那段画得快；演的那段软件显卡慢，切开并行
out=$1; how=${3:-first}; [ $how = last ] && a=278 || a=204; { for l in ${2:-star cyber paper surv}; do
    p="0-$a"; i=$a; while [ $i -lt $((a + 126)) ]; do p="$p $i-$((i + 14))"; i=$((i + 14)); done
    for q in $p $i-999; do echo "$l $q"; done; done; } |
  xargs -P4 -L1 sh -c 'node walk.js $0 phone "'$out'/$0-'$how'/$1" '$how' $1 || exit 1'
