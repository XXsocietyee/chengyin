# q-small：提示压按钮、刮板太小
两条都是真机上看到的（红米，Skyline，390×867，星尘，排序题）。先读 规矩.md 和 story-手机共同.md。从 origin/dice/fix-phone1 的最新头切 dice/q-small，并进最新 feat/dice-run。只往 dice/q-small 推。
能动：q-shell/index.wxss 和 q-shell 里只管「还没回来」「再交一次」的那几行、q-order/layout.js、q-order/index.js、q-order/tool.js、出题那边把「有没有大词」传给排序的那一处，和它们的测试。不动 q-order/model.js（q-still 在改）、story/quiz.js、story/host.js（story-out 在改）、core/fonts.js、core/assets.js、q-shell/layout.js（q-face 在改）。

## 第 38 条：「还没回来」盖住「再交一次」
服务器 8 秒没回话时，题面的位置出一条深色圆角底的「还没回来」，它盖住了下面「再交一次」那颗按钮的上半截。要的：两样不重叠，按钮露全、手指能按的地方不小于 44，下面的题也不被压。所有七种题、四套外观、390×867 和 320×693、一行字和两行字都看。提示还在时再点「再交一次」，两样一起收。

## 第 39 条：排序的刮板只有网页三分之一宽
网页星尘的刮板横跨右边那一栏大字；真机上缩成一小块，停在第一条上面。
查到的：q-order/layout.js 里没有大词的题走 `bare`（BARE 72、SMALL 0.6），工具故意缩小。这道题是配了大词「末班船」的（局里冻的配置也有），所以真机上是没认出「有大词」。服务器只在填了大词时给 `sort.hasWord: true`，大词本身答对以前不给。从服务器的回话一路查到 q-order，看在哪一步丢了，修好。答对以后「末班船」要照网页显出来。
没填大词的题照现在这样缩小，不改。
加测试：有 hasWord、没有 hasWord、老局（局里没有这一项）各一条，工具宽度都断言；四套外观都量。

## 证明
网页一张、小程序一张并排，每条四套外观，逐张看过，放 docs/dice-audit/q-small/，不超过 3 MB。跑 tests/playrun 整套、相关 tests/unit、ci/xcx-check.sh。开草稿 PR 到 feat/dice-run，不派整套 20 片（看 规矩.md 最后一条）。真机没验就写没验。
