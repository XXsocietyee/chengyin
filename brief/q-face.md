# q-face：题目那屏的毛笔字和排版
业主真机上提的，必做。先读 规矩.md 和 story-手机共同.md。从 origin/dice/fix-phone1 的最新头切 dice/q-face，把最新 feat/dice-run 并进来。只往 dice/q-face 推。真机是红米，Skyline，390×867。
能动：playrun/core/assets.js、core/fonts.js、q-shell/layout.js、q-shell/index.wxss、各题画字时取字体那一处、手机状态栏颜色那一处、故事页站卡上「去下一站」取站名那一处，和它们的测试。不动 q-shell/index.js、q-shell/index.wxml、story/quiz.js、story/host.js、flow-walk.js（story-out 在改）；不动各题的 engine/model.js、multi.js、many.js、core/quake.js（q-still 在改）；不动点站和定位、play-order.js。非动不可先在 PR 正文写明哪几行、为什么。

## 一、毛笔字成了黑体
手机上：题面那行（普通文字）是手写体，对；竹简上的「铜铃」「怀表」（画在画布上）是黑体，网页是毛笔字 CyMaShan。
查到的：core/assets.js 的 loadFont 分两路。普通文字那路先下到手机再用 base64 装，能用；画布那路是 `face(api, family, url, ['native'])`，直接给网址，回没回成功没人看。CyMaShan 的 woff2 约 1.6 MB。
要做：先读微信官方文档 wx.loadFontFace 里 scopes、native、画布、woff2、安卓的说明，把原文要点写进 PR。再查清画布那路在 Skyline 安卓上为什么没装上，修好。可以给画布换一份能用的格式或拆小，字体文件不进代码包；要新传线上文件的，把文件放分支上、在 PR 写明要传到哪，不要自己传。没有真机，拿不准的写成「待真机验」，并给一段能贴进 vConsole 的只读检查，让真机组跑。
字体没到以前不许先出黑体再跳：等它到了再画这几个字，等的时候题面和竹简照常出来。等多久由你量，超过就用最接近的手写体兜底，兜了就一直用它，这一题里不再换。没网、下载失败也不能做不了题。

## 二、题面和答案的位置
照网页的比例重新对：题面离顶、答案块的上下沿、返回、「提示」。390×844、390×867、407×904、320×693 都量，出一张表：网页多少、手机多少、差多少。返回那颗的颜色和「提示」照网页。选择题白底时，手机顶上的时间、电量要换成黑字，离开那一屏换回来。
q-sizes（PR #858）里有一份 `tests/playrun/sizes/外壳建议.patch` 和没修的几条（320 宽打开长提示，最下面的选项被推出屏）：能不缩小手指要按的地方就修掉，修不了写明为什么。
做完那一屏：宠物站在「继续」右上，不压任何东西，也不压「继续」。四套、七种题、390×844 和 407×904 都看。

## 三、站卡写错站
手机上：柜台已经打勾、下一站是「照片墙」，站卡还写「轻点 · 去下一站 柜台」。查清是没刷新还是数错站，修好。每次做完一站、退出再进、跳过一站都要对，各一条测试。

## 证明
并排图：网页一张、小程序一张，七种题 × 四套，开场和答对各一对，逐张看过，放 docs/dice-audit/q-face/，合计不超过 6 MB。跑 tests/playrun 整套、改到的文件对应的 tests/unit、ci/xcx-check.sh。开草稿 PR 到 feat/dice-run，不派整套 20 片（看 规矩.md 最后一条）。
