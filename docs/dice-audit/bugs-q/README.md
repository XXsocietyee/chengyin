# 真机故障回填（bugs-q）

进行中。基线 `dice/ak-10` @ `972b08730`。真机一条都没验。

## A 组
| 10 | 没修 | 无 | `pages/playrun/components/q-shell/contract.js:25,35` | 无（键盘题现在按设计回 `''`） | 用题目是键盘输入的旧局进选字站：还是老打字面板 |
| 50 | 修了，有测试守着 | `7e52757fd`（画布）、`8932e9551`（起不来的退路） | `q-spell/index.js:57` | `m5-1/wiring.test.js`（改回去 4 条全红）；退路另有 `q-stuck/dead.test.js` | 17000079 留言条：题面下面有字可选 |
| 66 | 修了，有测试守着 | `2876e6e65` | `q-spell/draw.js:21,411,441` | `q-demo/spell.test.js`（关掉示范 22 条红） | 开掷骰，两个字选完停手 2 秒：缺口自己擦开一角 |
| 78 | 修了，有测试守着 | `74a9804bb`（随 `3f5bb2c87` 并入） | `q-choice/engine/model.js:17,121-122` | `q-demo/bamboo.test.js`（关掉 11 条红） | 城市卷轴题点一条后停手 2 秒：自己往下压一截 |
| 86 | 修了，有测试守着 | `2876e6e65` | `q-spell/draw.js:21,411` | `q-demo/spell.test.js` 含 cyber（示范推到 12 秒 23 条红） | 城市灯牌填满别描，停 2 秒看灯管是否点亮一角；不用退出再进 |
| 87 | 修了，有测试守着 | `79e868a71` | `q-spell/draw.js:37`、`q-kit/lead.js` | `q-edge/lead.test.js`（留白改 0 有 5 条红） | 城市灯牌从第一个字左边往右描：不退题 |
| 8-4 | 没修 | 无 | 同第 10 条：`q-shell/contract.js:35` | 无 | 旧局进选字题：看是不是米黄底老面板、有没有字块 |
| 8-6 | 修了，有测试守着 | `9072e04ca`（停最底下卡死）、`7e52757fd`（画布空） | `pages/play/utils/story-tail.js:36-50`、`q-spell/index.js:57` | `q-stuck/tail.test.js`（不垫 2 条红）、`m5-1/wiring.test.js` | 四套第 3 站选字题，停在故事最底下开题：有字块，离开后小程序还能点 |

## A 组没修的大项

**第 10 条、8-4（键盘输入的选字题）**：`q-shell/contract.js` 只收带候选字的题（`qa/type` 要有 `letterPool`，`hangman` 要 `inputMode==='pool'`），其余回 `''` 走老面板。改它要在 `q-spell` 里新做一套系统键盘输入（输入框、格子、画面），再改 `contract.js` 的 `kindOf` / `question` / `submit`（交 `{slots}` 或 `{mode:'type',input}`），远超三十行。旧局的题面是开局时冻结的，只改后台配置救不了旧局。8-4「答不了」是按现象推成同一个原因的，老键盘面板要点格子才唤起键盘，手机上能不能唤起没验。

8-6 和 50 的真机效果都没验（`9072e04ca` 的提交说明自己也写了「真机还没验」）。

## D 组
| 号 | 哪种 | 哪一笔 | 文件和行 | 测试 | 手机上怎么验最快 |
|---|---|---|---|---|---|
| 38 | 修了，没测试（已补） | 6e7975f57、1f9ca17ab（按钮挪到返回那一行）；b1775c5a9（题开着不再出总控那条） | `pages/playrun/components/q-shell/index.wxml:22` | 新补 `tests/playrun/q-small/bugsq-retry.test.js`（把 top 改回跟题面走会红；原有用例改这行不红） | 掷骰题里开飞行模式交两次，看「再交一次」在返回那一行、下面不叠字 |
| 39 | 修了，有测试守着 | c80ef189c | `pages/play/utils/playkit-view.js`（hasWord）、`q-shell/contract.js`（sort 带 hasWord） | `tests/playrun/q-small/q-small.test.js`（两处分别改回都红） | 星尘进排序题，刮板盖住右边大字。要服务端回 `hasWord`（后端没部署，或这题没配大词，仍是小的） |
| 42 | 修了，有测试守着 | e3c260ffa（划完 0.7 秒自己裂开交上，不用再撕；代替了 8932e9551 的示范） | `q-sorting/model.js` 的 `GO`、`G.go` | `tests/playrun/q-quick/sort-go.test.js` | 分类题四样划完松手，不再动手，看它自己裂开交上 |
| 58 | 修了，有测试守着 | b1775c5a9 | `pages/playrun/story/quiz.js` 的 `_quizNet`；`play-quiz.js` 的 `_quizCut` | `tests/playrun/story-back/net.test.js`（去掉 `_quizNet` 就红） | 题里开飞行模式交，只有一颗「再交一次」；关掉飞行模式什么都不点，应自己交上 |
| 79 | 修了，有测试守着 | 38c644824、30dac9ff5、94c330948 | `pages/play/utils/run-start-mode.js:174`、`dice-seat.js` | `tests/playrun/story-gate/card.test.js`、`story-entry/entry.test.js` | 城市线开局滑到第一章末，只有一张卡 |
| 84 | 修了，有测试守着（「赢了不断」那半原来没测试，已补） | 16446db74、30d1c717c、ab7f3b7cb、972b08730 | `q-image/engine/ahead.js`、`pics.js`、`story/quiz.js` 的 `_quizPics`、`q-shell/index.js:262` 的 `hold` | `tests/playrun/q-hold/ahead.test.js`（预取改回会红）；新补 `q-hold/bugsq-win.test.js` | 城市照片题：读上一站回复后再进，三张应已在；答对那一下盯住照片有没有闪空。第 5 站配对也看一下 |
| 90 | 修了，有测试守着 | 626060eae | `story-die/index.wxss` 的 `:host`、`.sd-lone` | `tests/playrun/q-edge/die.test.js` | 城市第 6 站后滑到那颗小骰子，整颗在屏里 |
| 8-1 | 修了，有测试守着 | 30dac9ff5、94c330948（旧「我已到达」站卡撤了，换成空位/罗盘卡的「我到了」，走 goStop） | `pages/play/utils/dice-seat.js` 的 `goStop`、`_goLook`；`index.wxml:354` | `tests/playrun/story-entry/seat.test.js`、`entry.test.js`（去掉 late 那行会红）。wxml 上按钮的 `act` 那半句没有测试 | 第 1 站前开飞行模式点「我到了」，应马上换成「再试一次」并有断网条 |
| 8-2 | 修了，有测试守着 | 同 8-1 | `dice-seat.js` 的 `_goSay(g,'sent')` / `'wait'` | 同 8-1（去掉 sent 那行会红）。wxml 上变淡和三个点没有测试 | 慢网点「我到了」，按下就变淡，0.6 秒后出三个点 |
| 8-3 | 修了，有测试守着 | 同 79 | 同 79 | 同 79 | 同 79 |
| 8-5 | 没修 | 无（记号和它的边距自第 8 包以来没人改过） | `story-echo/index.wxss:4`（`.ec` 边距）、`:8`（`.ec__m{left:-38rpx}`） | 无 | 做完一站往回看「已完成」前的圆点离左边多远 |
| 9-16 | 修了，有测试守着 | 同 8-1 | 同 8-1 | 同 8-1 | 同 8-1 |

没修 / 大的：
- **8-5**：按样式算，圆点不该被切——外层 `.chfull__para--wide` 让 40rpx、`.ec` 再让 18rpx、记号往左挂 38rpx，离屏边还有约 20rpx（约 10px）。手机上说被切，最可能是记号挂到了外层块外面 20rpx、Skyline 按块裁掉（没在真机或 Skyline 验过，只是推断）。要动 `pages/playrun/components/story-echo/index.wxss`（记号和正文一起右挪，会改正文对齐），不在本次可直接修的目录里，没改。

## C 组
| 号 | 哪种 | 哪一笔 | 文件和行 | 测试 | 手机上怎么验最快 |
|---|---|---|---|---|---|
| 25 | 修了，有测试守着 | b3d37ec7c | pages/play/utils/story-continuous.js:173 | tests/playrun/story-back/back.test.js（去掉 said 落盘，红 2 条） | 答对一题、点继续，退出小程序再进，完成卡后面那句还在 |
| 35 | 修了，有测试守着 | 055e76aca | pages/play/index.wxml:240（滚动层 veil） | tests/playrun/story-out/veil.test.js（去掉那段样式，红 38 条） | 直接点题进（不走老卡），从题开到点继续，章名和正文都不露 |
| 36 | 修了，有测试守着 | 375ba7b73 | pages/playrun/story/quiz.js:461（_quizStay）、:478（_quizCome） | tests/playrun/q-stuck/back.test.js（两处分别改回都红） | 星尘第二章任一站答对点继续：不出老卡，下一站的卡在眼前 |
| 37 | 修了，有测试守着 | b3d37ec7c | pages/playrun/story/quiz.js:344-377、:455 | tests/playrun/story-back/back.test.js 前两条。有三道互相兜底，单拿掉一道仍绿，_quizUnder、量稳后复看、_quizLost 一起拿掉才红 | 星尘答对盖章那一下，章和站名落在这一站自己那行 |
| 41 | 修了，有测试守着 | 75584a6f3 | pages/playrun/components/story-side/index.js:63、:94 | tests/playrun/q-stuck/end.test.js（去掉 _below，红 9 条）。way.js:69 盖着东西时的补走没有测试 | 第二章滑到底停手不碰屏，应自己进第三章 |
| 43 | 修了，有测试守着 | 375ba7b73、a40f0f6c8 | pages/play/utils/play-quiz.js:142、:263 | tests/playrun/q-stuck/back.test.js、q-hold/slow.test.js（_quizWaits 恒假都红） | 星尘第 6 站分类答对点继续：不出白方块老面板，回到刚才那一行 |
| 82 | 修了，有测试守着 | 38c644824 | pages/play/index.js:6987；pages/play/utils/run-start-mode.js:94 | tests/playrun/story-gate/done.test.js、desk.test.js（分别改回都红） | 答对第 1 题不点继续，杀掉再进：直接 1/7；「按桌面完成？」不再问 |
| 83 | 修了，有测试守着 | f052138ce（没开掷骰）、375ba7b73（开了掷骰） | pages/play/index.js:7374 | tests/playrun/q-long/card.test.js、q-stuck/back.test.js（改回弹卡，红） | 城市第 2 站点继续，看「照片墙 开始任务」老卡是否还弹 |
| 88 | 修了，有测试守着 | a40f0f6c8、017d7d01e | pages/play/utils/play-quiz.js:142；pages/play/index.wxml:1519 | tests/playrun/q-hold/slow.test.js、base-look/look.test.js（分别改回都红） | 弱网下城市第 5 站点继续：停在做完那一屏等，顶栏下只有一条提示 |
| 9-7 | 说不准 | bff630844（只管到进页头一遍） | pages/play/utils/story-tail.js:41 | 新补 tests/playrun/q-stuck/bugsq-tail.test.js（只守进页头一遍不垫高） | 做完一站后立刻猛划到最底，再进页头一遍也划一次，看有没有整屏空白 |

## C 组没修清的
- 9-7：进页头一遍那种空白代码上堵了。正文变矮以后仍会在底下垫 3000px（story-tail.js，为防 Skyline 停在最底时界面线程死掉），停稳量过才撤；撤之前手快划进去仍可能看到空屏，章节正文刚重铺时还会多留 1.5 秒（HOLD）。node 里量不出手机上停多久，要手机定。若还有，动的是 pages/play/utils/story-tail.js（不在本支可直接改的范围），且不能简单去掉垫高。
- 88 里「网络异常，请重试」那一条的来源没有逐一对出来，只核了总控提示条和路线横幅不叠；手机上再看一眼。
