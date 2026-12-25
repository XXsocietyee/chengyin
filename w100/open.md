# open：开局和分点（13 条）

先读 `common.md` 全文。你的支：`dice/w100-open`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-open/**、run-points/**；线索进消息列那两条可动 pages/play/utils/dice-tale.js 和 dice-run.js 里接线索的几行。别的文件要动，写进交付单的「要别人接的」，不自己动。

## L1-065 开局 · 「跟我摇骰子／决定你的点数」
- 网页：34 像素，两行，一个字一个字立起来，每字隔 42 毫秒，0.45 秒后开始；扔出去时往下退掉
- 什么时候：—；网页源码：proto/run/src/dice.js:57,130、proto/run/src/run.css:38-41、proto/run/src/packs.js
- 小程序上一遍看到的：pages/playrun/components/run-open/index.wxss:9 两行字、34 像素、隔 42 毫秒、0.45 秒开始都对；扔出去时是往上 8 像素淡掉（index.wxss .is-bye），网页是往下退

## L1-066 开局 · 说门槛
- 网页：掷到 11，我给你看样东西。
- 什么时候：—；网页源码：proto/run/src/open.js:11、proto/run/src/packs.js
- 小程序上一遍看到的：pages/playrun/components/run-duel/engine/flow.js:86 网页「掷到 11，我给你看样东西。」；小程序把服务器这句默认话当没填，换成 core/pet-words.js 的「掷到 {n} 就算你赢…」
- **定了**：业主改过：12-24 业主准了五只宠物的开场白「掷到 {n} 就算你赢…」。不改，只写结论。

## L1-069 开局 · 纸条：浅黄纸，21 像素字，微微歪
- 网页：宽 334，角度 -1.2 度
- 什么时候：—；网页源码：proto/run/src/open.js:23-24、proto/run/src/duel.css:18-19
- 小程序上一遍看到的：pages/playrun/components/run-open/index.wxss:62 宽 334、21 像素、歪 -1.2 度对；只有纸本是浅黄纸，星尘、末世、城市是深色底浅色字

## L1-071 开局 · 输了：它把那张纸晃两下，塞回屁股底下
- 网页：晃 520 毫秒，塞 220，坐下震 22
- 什么时候：—；网页源码：proto/run/src/open.js:38-44
- 小程序上一遍看到的：pages/playrun/components/run-open/engine/flow.js:195 520 毫秒举起、220 塞回、坐下震都有，但纸是举到眼前停住，不晃两下（代码注明不来回晃）

## L1-072 开局 · 输了说的话
- 网页：先不给，路上再问我。
- 什么时候：—；网页源码：proto/run/src/open.js:7,42
- 小程序上一遍看到的：pages/playrun/components/run-duel/engine/flow.js:268 网页「先不给，路上再问我。」全仓没有；小程序开局输了说 startLost「没关系，点数照样给你。」
- **定了**：改回网页那句「先不给，路上再问我。」，五只都用这一句（业主 12-23 准过原句）。

## L1-075 开局 · 一点一点飞过来，它那颗暗，你的数往上涨
- 网页：每点隔 130 毫秒，飞 300，每点震 8
- 什么时候：—；网页源码：proto/run/src/open.js:48
- 小程序上一遍看到的：pages/playrun/components/run-open/engine/flow.js:215 每点隔 130、300 毫秒、震有；路上不画飞过来的光点，只有两颗骰子一暗一亮

## L1-076 分点 · 骰子里的光漏下来，落成横杠
- 网页：60～620 毫秒陆续出发，每格 330 毫秒，每格震 4；漏完骰子变暗
- 什么时候：—；网页源码：proto/run/src/open.js:65-67
- 小程序上一遍看到的：pages/playrun/components/run-points/engine/dust.js:7 骰子是炸成光飞向三颗图形、下面的条另外长出来（0.54 秒起），只在每颗图形蹦出时震，不是逐格漏下每格震，也不是漏完变暗
- **定了**：网页后来改过，照 web-order 的 open.js。逐处并排，一样就写一样。生命、体力、幸运三样必须是实心的（业主说过三次）。

## L1-078 分点 · 三个大数：生命、体力、幸运
- 网页：44 像素，下面图标加名字
- 什么时候：—；网页源码：proto/run/src/open.js:53、proto/run/src/run.css:13
- 小程序上一遍看到的：pages/playrun/components/run-points/engine/deal.js:47 数字是 52 像素（窄屏 44），图标在数字左边，不在下面和名字一起
- **定了**：同上，照 web-order。生命叫 HP（业主 12-24）。

## L1-079 分点 · 一条横杠三种颜色，两个把手拨开
- 网页：红 #ff453a、黄 #f0b414、绿 #34c759；拨一格震 5
- 什么时候：—；网页源码：proto/run/src/open.js:54-63、proto/run/src/run.css:15-16
- 小程序上一遍看到的：pages/playrun/components/run-points/engine/solid.js:5 条的三色是 #ff8d7e／#f5c66a／#7fdca0（亮纸另一套），网页是 #ff453a／#f0b414／#34c759；拨一格震有；生命体力最少 1
- **定了**：同上，颜色照 web-order open.js:60 的 TINT。

## L1-080 分点 · 键盘左右键也能拨
- 网页：「生命和体力之间」「体力和幸运之间」
- 什么时候：—；网页源码：proto/run/src/open.js:55
- 小程序上一遍看到的： 没有键盘左右键，也没有「生命和体力之间」「体力和幸运之间」两句读屏名；读屏只能点某一项「加一」
- **定了**：手机没有实体键盘：读屏名字两句要有，读屏的加减动作要能拨把手；真键盘事件小程序没有接口就查官方文档写出处。

## L1-081 分点 · 拨幸运时，台上骰子跟着变色、转给你看
- 网页：170 毫秒变色，再转
- 什么时候：—；网页源码：proto/run/src/open.js:58-59
- 小程序上一遍看到的： 进分点时台上骰子已经打碎收走（flow.js cue die smash），拨幸运没有骰子变色转给你看
- **定了**：看 web-order 的 open.js 拨幸运时台上还有没有骰子。有就照做；没有就写明行号，算和网页一样。

## L5-819 五个宠物可换 · 写死的地方 · run.js 第 39 行：阿蓬
- 网页：写死了 阿蓬，前后文：…ng', t: c.clue, who: '阿蓬', av: '蓬', time: '线索'…
- 什么时候：换宠物时；网页源码：proto/run/src/run.js:39
- 小程序上一遍看到的： 网页把线索当成阿蓬发的一条消息（名字、头像字「蓬」）；小程序开局线索是一张纸条，没有以宠物名义进消息列

## L5-820 五个宠物可换 · 写死的地方 · run.js 第 39 行：蓬
- 网页：写死了 '蓬'，前后文：….clue, who: '阿蓬', av: '蓬', time: '线索'}); };…
- 什么时候：换宠物时；网页源码：proto/run/src/run.js:39
- 小程序上一遍看到的： 网页把线索当成阿蓬发的一条消息（名字、头像字「蓬」）；小程序开局线索是一张纸条，没有以宠物名义进消息列
