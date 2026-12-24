#!/bin/sh
# 对掷那一屏只看等着扔（它自己的 demo 一掷就断，本来就这样）；从扔到落定由 die.js 走。
# 部件、真骰子、四本护照全查一遍（业主那台的单子和只剩算边缘的都查）。要 WEB=网页的 proto/run/site
{ echo die.js
  for l in stardust cyber paper survival; do echo "parts.js run-duel $l 开局"; done
  echo "parts.js run-ground"; echo "parts.js run-ball"; echo "parts.js run-points stardust"; echo "parts.js run-pet-mode stardust 远,到了"
  for q in q-sorting q-spell; do echo "parts.js $q stardust"; done; echo "parts.js q-story stardust open,end"
  for l in stardust cyber paper survival; do for k in phone bare; do echo "pass.js $l $k"; done; done; } > /tmp/parts.$$
xargs -P4 -L1 node < /tmp/parts.$$; a=$?; rm /tmp/parts.$$
for q in q-image q-match q-choice; do SLOW=1 node parts.js $q stardust || a=1; done   # 特别慢，单独跑
exit $a
