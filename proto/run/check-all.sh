#!/bin/bash
# 全部检查，一项不少，按外观拆开、同时跑 N 份（默认 4）。先起服务：python3 -m http.server 8811 --bind 127.0.0.1 --directory proto/run/site
# 用法：PORT=8811 N=4 bash check-all.sh <结果目录> [只跑名字里带这个字的]
# 减弱动态那一闪要真时钟，机器得闲着，排在最后，一次只跑两份
cd "$(dirname "$0")"; D=${1:?结果目录}; mkdir -p "$D"; export PORT=${PORT:-8811} D; F=${2:-}
{ for l in stardust cyber paper survival; do
  echo "走两遍-$l|node walk.mjs '{\"look\":\"$l\",\"max\":900}'"
  echo "返回-$l|node walk.mjs '{\"look\":\"$l\",\"n\":1,\"max\":900,\"back\":{\"enter\":1200,\"points\":900,\"map\":2000,\"pass\":3000,\"tally\":3000}}'"
  echo "减弱动态-$l|node walk.mjs '{\"look\":\"$l\",\"rm\":true,\"max\":900}'"
  echo "320-$l|node walk.mjs '{\"look\":\"$l\",\"w\":320,\"h\":568,\"n\":1,\"max\":900}'"
  for net in fast slow off; do for flow in new dice split half; do echo "先后-$l-$net-$flow|N=1 node order.mjs '{\"look\":\"$l\",\"net\":\"$net\",\"flow\":\"$flow\"}'"; done; done
  echo "先后-$l-plain|N=1 node order.mjs '{\"look\":\"$l\",\"net\":\"fast\",\"flow\":\"plain\"}'"
  echo "先后-$l-rm|N=1 node order.mjs '{\"look\":\"$l\",\"net\":\"fast\",\"flow\":\"rm\"}'"
  echo "先后-$l-320|N=1 node order.mjs '{\"look\":\"$l\",\"net\":\"fast\",\"flow\":\"new\",\"w\":320}'"
done; echo "机读码|node mrz-check.mjs"; } | grep -- "$F" > "$D/单子.txt"
one() { n=${1%%|*}; c=${1#*|}; s=$(date +%s); if eval "$c" > "$D/$n.txt" 2>&1; then r=过; else r=不过; fi; echo "$r $n $(( $(date +%s) - s ))秒" | tee -a "$D/结果.txt"; }; export -f one
: > "$D/结果.txt"; tr '\n' '\0' < "$D/单子.txt" | xargs -0 -P "${N:-4}" -I{} bash -c 'one "$1"' _ {}
rmone() { l=${1%%:*}; m=${1#*:}; n="那一闪-$l-$m"; if MODE=$m node rm-check.mjs $l > "$D/$n.txt" 2>&1; then r=过; else r=不过; fi; echo "$r $n" | tee -a "$D/结果.txt"; }; export -f rmone
for l in stardust cyber paper survival; do for m in first again back later; do echo "$l:$m"; done; done | grep -- "$F" | xargs -P 2 -I{} bash -c 'rmone {}'
echo "一共 $(wc -l < "$D/结果.txt") 项，不过 $(grep -c ^不过 "$D/结果.txt") 项"; ! grep -q ^不过 "$D/结果.txt"
