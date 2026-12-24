# 真机故障回填（bugs-q）

基线 `dice/ak-10` @ `972b08730`。39 条全部核完。**真机一条都没验**，过没过由手机说。没开 PR。

| 标法 | 条数 | 号 |
|---|---|---|
| 修了，有测试守着 | 34 | 其余全部 |
| 修了，没测试（本支已补测试） | 1 | 38 |
| 没修 | 3 | 10、8-4、8-5 |
| 说不准 | 1 | 9-7 |

「有测试守着」含本支才补或才修的几条（21、51、87、89、97、98），看表里说明。

## 手机上先看这几处
1. **本支改了没开掷骰的题的样子，没有并排看过、没有截图**：剧情题起笔从 28 挪到 76、长选项描过不退、题里的话一行一块（51、89、97、98）；选字题的匾离屏边 76，五个格子会从一行变两行（87）。以前几份任务书写的是「没开掷骰的不变」，不想要就撤 `49c9e87ed`/`4d8d65fe9`、`1387c8057`、`aedc18784` 里对应的那笔。
2. **选完/填满后自己示范（66、78、86）只在开了掷骰的局里有**。城市线那次如果没开掷骰，这三条手机上照旧，本支没改。
3. 39 要服务端回 `hasWord`，后端没部署或该题没配大词，刮板仍是小的。
4. 8-1、8-2 只守了状态机，按钮变淡、三个点那几处 wxml 没有测试。

## 全表

| 号 | 哪种 | 哪一笔 | 文件和行 | 测试 | 手机上怎么验最快 |
|---|---|---|---|---|---|
| 10 | 没修 | 无 | `pages/playrun/components/q-shell/contract.js:25,35` | 无（键盘题现在按设计回 `''`） | 用题目是键盘输入的旧局进选字站：还是老打字面板 |
| 17 | 修了，有测试守着 | 055e76aca | pages/play/index.wxml:240（题盖着时滚动层 opacity:0） | tests/playrun/story-out/veil.test.js（去掉那段会红） | 开掷骰答对一道选择题，停在回复那屏：后面只有底图，没有正文叠字。右上那个圆网页也有，没去掉 |
| 21 | 修了，有测试守着（测试这次补） | cda070eff | q-shell/index.js:410（换状态栏色不带动画，失败再换一次） | tests/playrun/m5-0/bugsq-bar.test.js | 安卓进白底的圆形句号题，看顶上时间是不是黑字（机器上只能验调用，没验真机） |
| 25 | 修了，有测试守着 | b3d37ec7c | pages/play/utils/story-continuous.js:173 | tests/playrun/story-back/back.test.js（去掉 said 落盘，红 2 条） | 答对一题、点继续，退出小程序再进，完成卡后面那句还在 |
| 34 | 修了，有测试守着 | 0455db661、556bbaa80（测试 e8f1502b5） | q-choice/engine/model.js:250；q-dot/engine/model.js:340 | tests/playrun/q-still/still.test.js（抖加回去会红） | 弱网下选完盯 3 秒：只有明暗，不动 |
| 35 | 修了，有测试守着 | 055e76aca | pages/play/index.wxml:240（滚动层 veil） | tests/playrun/story-out/veil.test.js（去掉那段样式，红 38 条） | 直接点题进（不走老卡），从题开到点继续，章名和正文都不露 |
| 36 | 修了，有测试守着 | 375ba7b73 | pages/playrun/story/quiz.js:461（_quizStay）、:478（_quizCome） | tests/playrun/q-stuck/back.test.js（两处分别改回都红） | 星尘第二章任一站答对点继续：不出老卡，下一站的卡在眼前 |
| 37 | 修了，有测试守着 | b3d37ec7c | pages/playrun/story/quiz.js:344-377、:455 | tests/playrun/story-back/back.test.js 前两条。有三道互相兜底，单拿掉一道仍绿，_quizUnder、量稳后复看、_quizLost 一起拿掉才红 | 星尘答对盖章那一下，章和站名落在这一站自己那行 |
| 38 | 修了，没测试（已补） | 6e7975f57、1f9ca17ab（按钮挪到返回那一行）；b1775c5a9（题开着不再出总控那条） | `pages/playrun/components/q-shell/index.wxml:22` | 新补 `tests/playrun/q-small/bugsq-retry.test.js`（把 top 改回跟题面走会红；原有用例改这行不红） | 掷骰题里开飞行模式交两次，看「再交一次」在返回那一行、下面不叠字 |
| 39 | 修了，有测试守着 | c80ef189c | `pages/play/utils/playkit-view.js`（hasWord）、`q-shell/contract.js`（sort 带 hasWord） | `tests/playrun/q-small/q-small.test.js`（两处分别改回都红） | 星尘进排序题，刮板盖住右边大字。要服务端回 `hasWord`（后端没部署，或这题没配大词，仍是小的） |
| 41 | 修了，有测试守着 | 75584a6f3 | pages/playrun/components/story-side/index.js:63、:94 | tests/playrun/q-stuck/end.test.js（去掉 _below，红 9 条）。way.js:69 盖着东西时的补走没有测试 | 第二章滑到底停手不碰屏，应自己进第三章 |
| 42 | 修了，有测试守着 | e3c260ffa（划完 0.7 秒自己裂开交上，不用再撕；代替了 8932e9551 的示范） | `q-sorting/model.js` 的 `GO`、`G.go` | `tests/playrun/q-quick/sort-go.test.js` | 分类题四样划完松手，不再动手，看它自己裂开交上 |
| 43 | 修了，有测试守着 | 375ba7b73、a40f0f6c8 | pages/play/utils/play-quiz.js:142、:263 | tests/playrun/q-stuck/back.test.js、q-hold/slow.test.js（_quizWaits 恒假都红） | 星尘第 6 站分类答对点继续：不出白方块老面板，回到刚才那一行 |
| 50 | 修了，有测试守着 | `7e52757fd`（画布）、`8932e9551`（起不来的退路） | `q-spell/index.js:57` | `m5-1/wiring.test.js`（改回去 4 条全红）；退路另有 `q-stuck/dead.test.js` | 17000079 留言条：题面下面有字可选 |
| 51 | 修了，有测试守着（掷骰线原已修；没开掷骰的原来没修，这次修） | b442c64dc、79e868a71；本次「没开掷骰的剧情题起笔也离屏边 76」 | q-story/engine/model.js:25 penX；q-kit/lead.js | tests/playrun/q-edge/bugsq-edge.test.js、lead.test.js | 敲门/推门题，从第一个字左边起手往右划，不退题 |
| 58 | 修了，有测试守着 | b1775c5a9 | `pages/playrun/story/quiz.js` 的 `_quizNet`；`play-quiz.js` 的 `_quizCut` | `tests/playrun/story-back/net.test.js`（去掉 `_quizNet` 就红） | 题里开飞行模式交，只有一颗「再交一次」；关掉飞行模式什么都不点，应自己交上 |
| 65 | 修了，有测试守着（scene.js 那行接线没有测试盯着） | a7d8ce56f（圆）、e1eb92487（宠物） | q-dot/engine/model.js:56；run-duel/engine/reach.js:15 | tests/playrun/q-demo/dot.test.js；pages/playrun/components/run-duel/test/edge.test.js | 掷骰赢了出纸条时看阿蓬胳膊；进题 1 看「怀表」圆右边 |
| 66 | 修了，有测试守着 | `2876e6e65` | `q-spell/draw.js:21,411,441` | `q-demo/spell.test.js`（关掉示范 22 条红） | 开掷骰，两个字选完停手 2 秒：缺口自己擦开一角 |
| 78 | 修了，有测试守着 | `74a9804bb`（随 `3f5bb2c87` 并入） | `q-choice/engine/model.js:17,121-122` | `q-demo/bamboo.test.js`（关掉 11 条红） | 城市卷轴题点一条后停手 2 秒：自己往下压一截 |
| 79 | 修了，有测试守着 | 38c644824、30dac9ff5、94c330948 | `pages/play/utils/run-start-mode.js:174`、`dice-seat.js` | `tests/playrun/story-gate/card.test.js`、`story-entry/entry.test.js` | 城市线开局滑到第一章末，只有一张卡 |
| 82 | 修了，有测试守着 | 38c644824 | pages/play/index.js:6987；pages/play/utils/run-start-mode.js:94 | tests/playrun/story-gate/done.test.js、desk.test.js（分别改回都红） | 答对第 1 题不点继续，杀掉再进：直接 1/7；「按桌面完成？」不再问 |
| 83 | 修了，有测试守着 | f052138ce（没开掷骰）、375ba7b73（开了掷骰） | pages/play/index.js:7374 | tests/playrun/q-long/card.test.js、q-stuck/back.test.js（改回弹卡，红） | 城市第 2 站点继续，看「照片墙 开始任务」老卡是否还弹 |
| 84 | 修了，有测试守着（「赢了不断」那半原来没测试，已补） | 16446db74、30d1c717c、ab7f3b7cb、972b08730 | `q-image/engine/ahead.js`、`pics.js`、`story/quiz.js` 的 `_quizPics`、`q-shell/index.js:262` 的 `hold` | `tests/playrun/q-hold/ahead.test.js`（预取改回会红）；新补 `q-hold/bugsq-win.test.js` | 城市照片题：读上一站回复后再进，三张应已在；答对那一下盯住照片有没有闪空。第 5 站配对也看一下 |
| 86 | 修了，有测试守着 | `2876e6e65` | `q-spell/draw.js:21,411` | `q-demo/spell.test.js` 含 cyber（示范推到 12 秒 23 条红） | 城市灯牌填满别描，停 2 秒看灯管是否点亮一角；不用退出再进 |
| 87 | 修了，有测试守着（开掷骰的原已修；没开掷骰的原来没修，这次补） | 79e868a71；aedc18784 | q-spell/draw.js:37-38、q-kit/lead.js | tests/playrun/q-edge/bugsq-spell.test.js、lead.test.js | 城市灯牌从第一个字左边往右描，不退题 |
| 88 | 修了，有测试守着 | a40f0f6c8、017d7d01e | pages/play/utils/play-quiz.js:142；pages/play/index.wxml:1519 | tests/playrun/q-hold/slow.test.js、base-look/look.test.js（分别改回都红） | 弱网下城市第 5 站点继续：停在做完那一屏等，顶栏下只有一条提示 |
| 89 | 修了，有测试守着（原来没修：城市末站没开掷骰，起笔还在 28；这次修） | 本次（同 51） | q-story/engine/model.js:25 | tests/playrun/q-edge/bugsq-edge.test.js（四套） | 城市线最后一站，起笔应在 76 点；从那儿描到底 |
| 90 | 修了，有测试守着 | 626060eae | `story-die/index.wxss` 的 `:host`、`.sd-lone` | `tests/playrun/q-edge/die.test.js` | 城市第 6 站后滑到那颗小骰子，整颗在屏里 |
| 92 | 修了，有测试守着 | c9f3e319f（9bb2472f6 简过） | pages/play/utils/story-continuous.js:145 sayOnce | tests/playrun/q-hold/once.test.js（sayOnce 关掉红 2 条） | 城市末站答完，「进来吧」只出一遍 |
| 97 | 修了，有测试守着（原来没修：只对开掷骰的生效；这次修） | 本次「没开掷骰的长选项描过不退、题里的话一行一块」 | q-story/engine/model.js:165 | tests/playrun/q-long/bugsq-plain.test.js | 城市末站长选项描到一大半停手 5 秒，不退 |
| 98 | 修了，有测试守着（原来没修：只对开掷骰的生效；这次修） | 本次（同 97） | q-shell/index.wxml、q-story/index.wxml 的 ln.rows | q-long/reply.test.js、bugsq-plain.test.js | 同上答完那屏：长句在屏内换行，「盖了章」中间不空（Skyline 折行本机验不了） |
| 8-1 | 修了，有测试守着 | 30dac9ff5、94c330948（旧「我已到达」站卡撤了，换成空位/罗盘卡的「我到了」，走 goStop） | `pages/play/utils/dice-seat.js` 的 `goStop`、`_goLook`；`index.wxml:354` | `tests/playrun/story-entry/seat.test.js`、`entry.test.js`（去掉 late 那行会红）。wxml 上按钮的 `act` 那半句没有测试 | 第 1 站前开飞行模式点「我到了」，应马上换成「再试一次」并有断网条 |
| 8-2 | 修了，有测试守着 | 同 8-1 | `dice-seat.js` 的 `_goSay(g,'sent')` / `'wait'` | 同 8-1（去掉 sent 那行会红）。wxml 上变淡和三个点没有测试 | 慢网点「我到了」，按下就变淡，0.6 秒后出三个点 |
| 8-3 | 修了，有测试守着 | 同 79 | 同 79 | 同 79 | 同 79 |
| 8-4 | 没修 | 无 | 同第 10 条：`q-shell/contract.js:35` | 无 | 旧局进选字题：看是不是米黄底老面板、有没有字块 |
| 8-5 | 没修 | 无（记号和它的边距自第 8 包以来没人改过） | `story-echo/index.wxss:4`（`.ec` 边距）、`:8`（`.ec__m{left:-38rpx}`） | 无 | 做完一站往回看「已完成」前的圆点离左边多远 |
| 8-6 | 修了，有测试守着 | `9072e04ca`（停最底下卡死）、`7e52757fd`（画布空） | `pages/play/utils/story-tail.js:36-50`、`q-spell/index.js:57` | `q-stuck/tail.test.js`（不垫 2 条红）、`m5-1/wiring.test.js` | 四套第 3 站选字题，停在故事最底下开题：有字块，离开后小程序还能点 |
| 9-7 | 说不准 | bff630844（只管到进页头一遍） | pages/play/utils/story-tail.js:41 | 新补 tests/playrun/q-stuck/bugsq-tail.test.js（只守进页头一遍不垫高） | 做完一站后立刻猛划到最底，再进页头一遍也划一次，看有没有整屏空白 |
| 9-16 | 修了，有测试守着 | 同 8-1 | 同 8-1 | 同 8-1 | 同 8-1 |

（表里的路径省了 `chengyinhub-xcx/`。）

## 没修和说不准

- **10、8-4（键盘输入的选字题）**：`q-shell/contract.js` 只收带候选字的题，其余走老面板。要在 `q-spell` 新做键盘输入（输入框、格子、画面），再改 `contract.js` 的 `kindOf`/`question`/`submit`，远超 30 行。旧局题面开局时冻结，只改后台配置救不了旧局。8-4 是按现象推成同一原因，老键盘面板在手机上能不能唤起键盘没验。
- **8-5**：按样式算圆点离屏边约 10px，不该被切；推断是记号挂到外层块外面、Skyline 按块裁掉（没在真机或 Skyline 验过）。要动 `pages/playrun/components/story-echo/index.wxss`，会改正文对齐，不在可直接修的目录里。
- **9-7**：进页头一遍的空白代码上堵了。正文变矮后 `pages/play/utils/story-tail.js` 仍会垫 3000px（防 Skyline 停在最底时界面线程死掉），停稳量过才撤，撤之前手快划进去可能看到空屏。node 里量不出停多久。
- 补充：88 里「网络异常，请重试」那条的来源没逐一对出来；65 里 `q-dot/engine/scene.js` 那行接线没有测试盯着；41 里 `way.js:69` 的补走没有测试；50 由画布那一行的测试守着（单关 `pick.js` 的 `dead` 不会红）；8-6 的提交自己写了真机没验。

## 跑了什么

- `tests/playrun` 整个目录（本机，node 22）：`dice/ak-10` 原样 230 份红 2（`m5-0/shell.test.js`、`mem/leave.test.js`）；本支 237 份红 2（`mem/leave.test.js`、`story-back/edge.test.js`）。
  - `story-back/edge.test.js` 是新红：旧断言要求没开掷骰起笔在 28。已改成 76，单跑 7/7 过；改完没有再跑整个目录。
  - `mem/leave.test.js` 基线也红，本支单跑 10/10 过。
  - 结论：没有剩下的新红。跑的时候代理挡了测试里对 OSS 的请求，两边一样。
- 提到 q-story / q-spell / q-shell 的 6 份 `tests/unit`：两边都是 131 过 0 红。
- `bash ci/xcx-check.sh`：8 个子门禁红，和 `dice/ak-10` 原样是同样 8 个。
- 改过旧断言的测试：`q-edge/lead.test.js`、`q-long/hand.test.js`、`q-seen/story.test.js`、`story-back/edge.test.js`。
