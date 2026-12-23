#!/bin/bash
# ROOT=<检出目录> review/scripts/all.sh <脚本名> [份数]   几份一起跑，结果按份排好
here=$(cd "$(dirname "$0")" && pwd); n=${2:-4}; t=$(mktemp -d)
for i in $(seq $n); do (PART=$i/$n timeout 170 node "$here/$1" > "$t/$i" 2>&1; echo "（第 $i 份退出码 $?）" >> "$t/$i") & done; wait; cat "$t"/*; rm -r "$t"
