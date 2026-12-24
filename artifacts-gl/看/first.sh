#!/bin/sh
# 新装的手机第一次点：分包、图都晚 5 秒到，每 100 毫秒一格，四套。用法：ENTER_ART=… ENTER_SITE=… sh first.sh 输出目录 [哪几套] [first|last]
# 等的那段画得快；演的那段软件显卡慢，切开并行
out=$1; how=${3:-first}; { for l in ${2:-star cyber paper surv}; do
    case $l in star|cyber) p='0-100 100-116 116-132 132-150 150-999';; *) p='0-100 100-108 108-116 116-124 124-132 132-140 140-148 148-156 156-999';; esac
    [ $how = last ] && p='0-70 70-144 176-999'   # 故事页的分包最后到：只看等的那段和落地
    for q in $p; do echo "$l $q"; done; done; } |
  xargs -P4 -L1 sh -c 'node walk.js $0 phone "'$out'/$0-'$how'/$1" '$how' $1 || exit 1'
