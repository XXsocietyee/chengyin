# r3-c 骰子和输赢：四套主题逐帧和网页对

业主的原话意思：小程序和网页要做到一样，现在差得还多。**网页是标准：先一步一步列出不同，再改到看不出不同。**

从 `origin/dice/dice-integ` 拉分支，**再合进 `origin/dice/r2-a`**（第二轮骰子、输赢、较量接成一个的最新代码，还有人在推；开工、每推一次以前都重新 fetch 合一次，它改过的以它为准）。草稿 PR 目标 `dice/dice-integ`。
宠物和地面用底座里真的 `run-ground`、`run-pet`，不要改。截图台可以直接用 r2-a 写好的 `run-duel/test/shots.js`。

分支 `dice/r3-c`。只写 `components/{run-die,run-win}/`、`docs/delivery/dice-run/{compare,shots/r3-c,status}/`。`run-duel` 是 r3-d 的，不要碰。

## 要对的
1. 骰子：等着时的样子和呼吸、拎起来、甩出去、滚、撞、慢下来、落定、脚下那滩光、数字发光、幸运面 0～5 颗、满 5 颗的金色、烧掉幸运、它那颗。四套主题各自的材质。
2. 输赢：光路一格一格亮、停住那一下、放开；小胜、险胜、大胜、掷出 20 的二十面光、幸运面的金缝和倒吸回来的光；差一点够不着退回去、差得多；结尾的赢和输。
3. r2-a 正在查两处：赢的那一刻地平线有一道硬边、末世赢了以后的光色偏黄（原型偏冷白）。它推了就用它的；到你收尾时还没好，你来改掉。
4. `run-win/demo.js` 改成 `scripts/dice-shot/README.md` 的 `scenes` 写法。
5. 对照表输赢缺 win.js 190、198、204、208、217。
6. `run-die/index.wxml` 整块能点，没有按压反馈登记：写 `hover-class`（骰子自己会动，写成条件式）。`run-win` 的 `label` 只给读屏用：放进会显示的对象里或直接写在 wxml。

## 两个组件之间说好的（r3-c 写 run-win，r3-d 写 run-duel，都照这个来）
开局赢了、又有线索时，骰子落定到能点「收进背包」要 ≤ 4000 毫秒（现在险胜约 5130，掷出 20 约 4210）。总负责同意的做法：**递线索和输赢的余光同时演，动作一个不删，也不加快。**
- `playWin` 多收两样：`next`（后面那段要多少毫秒，递线索是 1264；没有就是 0 或不传）和 `onHand()`。
- 有 `next` 时，`run-win` 算出交接的时刻：不早于光亮满、它那颗灭掉（`tFree`），并且「落定到交接 + next」≤ 4000。到点叫一次 `onHand()`，只叫一次；没有 `next` 就不叫，时间和现在一样。
- 叫过 `onHand()` 以后，地上的光、扬尘、骰子的亮照样演到原来的 `tEnd`，但**不再发任何宠物动作**：交接以后才轮到的宠物动作，挪到交接前做完或不与递线索抢。`skip()` 时还没叫过的，马上叫。
- `run-duel` 收到 `onHand()` 就发 `done`（全程只发一次），画面留着；从这时起宠物听 `run-open` 的。减弱动态、快进、断网、切后台、余光没演完就拆掉，两边都要测。

## 都要做
- **连续截图对**：网页和小程序从同一毫秒起，每 80～120 毫秒一张，左网页右小程序并排。四套主题都做；纸本用 `paper + yellow`（网页样例故事写的是黄纸）；城市五种配色都看，确认没有铺底色变紫。每张不超过 200 KB。
- 每一步都比：位置、大小、颜色、亮度、字体字重、出场先后、每段多少毫秒、缓动、宠物姿势和台词、震动。
- 改不掉的写清原因和差多少，放在状态文件最前面，不要自己决定「差不多就行」。
- 对照表按现在的原型重新核行号补齐，`scripts/dice-check` 第 15 条你这部分要过。
- 你这几个组件过这三项门禁：`node chengyinhub-xcx/scripts/setdata-dead-field-lint.js`、`node chengyinhub-xcx/tests/lint/ui-integrity.js --warn-as-error`、`node --test chengyinhub-xcx/tests/unit/reduced-motion-coverage-contract.test.js`。不是你目录的红，写进报告，不去改。
- **默认跑在故事页（Skyline）里**，普通页面只是退路，两边都要能用；写法逐项对照微信官方 Skyline 文档。真机已验：安卓 14 的 Skyline 拿得到 WebGL 画布、骰子在滚。云端测不了的写「未验」。拿不到画布的退路不许删。
- 落点、点数、输赢只认服务器；「赢了就亮满要够的格数」、每帧 16 毫秒线都不许改回去或放宽。
- 交一张表：每一处不同、改没改掉、证据是哪张图。做成一块推一次。不许自己建定时任务或「复查 PR」的任务，做完就停。

## 合并组整套检查查出来的，这一轮改掉
- 减少动态时还会动的：你这两个组件里有就补。在 wxss 里给每条写 `.xx--still .那个类 { animation: none }`（只在 wxml 里不加类，检查器看不见，也要补）。
- 能点但没登记按压反馈的：`run-die`。按钮加 `hover-class`，整屏手势层写条件式 `hover-class`。
- 写死的曲线换成 `style/tokens.wxss` 里的 `--cy-ease-*` 变量。
- 自查：`node --test chengyinhub-xcx/tests/unit/reduced-motion-coverage-contract.test.js chengyinhub-xcx/tests/unit/press-feedback-coverage-contract.test.js chengyinhub-xcx/tests/unit/motion-property-ratchet.test.js`。
