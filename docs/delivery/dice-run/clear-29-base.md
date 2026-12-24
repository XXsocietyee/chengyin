# 手机上报过的故障对账（base 名下）

对的是 `origin/dice/base-10`：逐条核在 `6e27ead94` 上做，行号以它为准。核的过程中它又进了 4 笔（到 `f96d33fd8`，动了 `story-tail.js`、`dice-next.js`、`story-next` 和两个测试），只影响单子9-7 和罗盘那几条，已看过差异。

**没有任何手机图，所以没有一条算“好了”。**只读代码和本机跑单测，没改产品代码。

## 合计

共 65 条。

| 状态 | 条数 |
|---|---|
| 修了待手机验 | 46 |
| 没修 | 4 |
| 修了又被盖掉 | 0 |
| 归别组 | 10 |
| 查不清 | 5 |

查不清：总表-44、总表-52、总表-56、总表-95、单子9-2

归别组：总表-24、总表-58、总表-68、单子8-5、单子8-8、单子8-9、单子9-1、单子9-12、单子9-13、单子9-16

## 没修、修了又被盖掉（按玩家看得见的程度排）

修了又被盖掉：0 条。

| 编号 | 状态 | 在哪 | 现象 | 看得见(5最重) | 怎么改 |
|---|---|---|---|---|---|
| 总表-53 | 没修 | 纪念卡「再走一条线」 | 2 秒多没动静，然后说这局暂不能再玩 | 4 | 只修了一半：能玩却被说成不能玩（d3b66603e，again.test 盯着）。“按下马上有反应”没改：story/again.js 和 utils/theme-records.js:139 replayThemeSession 要连发几次请求，护照上没有等待样子（按下的压感有没有，没核）。动 pages/playrun/story/again.js 和护照按钮（run-stage/engine），按下即出“正在开新一局”，约 10～20 行。“不能再玩就不给按钮”也没做。 |
| 总表-13 | 没修 | 分点条 | 把手掉帧；两侧小箭头又小又灰看不出能拖 | 3 | 箭头尺寸从 12-24 首版(1e2a41bf5)起没改过。改法：index.wxss 的 .rp__ar 放大（约 14×19）并相应调 top/left/right，dress.js:15 加粗、换对比更强的颜色，约 4 行。把手帧率那一半代码已改，待手机录像量。 |
| 总表-80 | 没修 | 第一章封面 | 章名压在花纹上看不清 | 3 | 动 chapter-flip/index.wxml:1 去掉 cf--dice 的 !first 限制（或另给 .cf--first 写压暗），index.wxss 约 3～6 行；look.test.js 的断言要跟着改，章名走位要复看。 |
| 总表-100 | 没修 | 没开掷骰的城市线故事页 | 导航灰字、节日白字压米黄底看不见 | 3 | 动 pages/play/index.wxss（或 flow.wxss）：纸色底的外观下给 .fest-b 和 .gos__a 的 secondary 按钮用 --lk-ink（覆盖 --cy-comp-btn-secondary-fg），约 3～6 行。根因按样式推断，未渲染核对。 |

总表-100 的根因是按样式推断的，没渲染核对。

## 全表

“测试”列只说有测试盯着代码行为，不等于手机上好了；写“没有”或只做静态检查的，手机上更要看。

| 编号 | 现象 | 状态 | 提交 | 现在的位置 | 页面怎么接到 | 测试 | 备注 |
|---|---|---|---|---|---|---|---|
| 总表-5 | 点「出发」后只剩星空，骰子被故事页盖住 | 修了待手机验 | b8d95995c（12-24） | chengyinhub-xcx/pages/playrun/components/run-stage/index.wxss:1 | index.wxml 的 run-stage（#diceStage）← utils/dice-run.js _diceStart | chengyinhub-xcx/tests/playrun/guard/rules.test.js（本次跑 20 过；只静态禁 fixed） | 层级效果只能手机看。 |
| 总表-6 | 宠物被裁没 | 修了待手机验 | b8d95995c 2026-12-24 | chengyinhub-xcx/pages/playrun/components/run-stage/index.wxss:20 | index.wxml:1941 的 .dice-stage → run-stage → .rs__pet → run-pet | chengyinhub-xcx/tests/playrun/guard/rules.test.js | 宠物外层改成铺满；静态检查拦「没高度的外层只包绝对定位」。rules.test 本次跑过 20/20。 |
| 总表-7 | 按不动、字发灰 | 修了待手机验 | 07a626067 2026-12-24 | chengyinhub-xcx/pages/playrun/components/run-open/index.js:10 | index.wxml:1941 的 .dice-stage → run-stage → run-open | chengyinhub-xcx/tests/playrun/guard/rules.test.js | 没有按表里写的把 .dz 降到 0，改法是 run-open 开 virtualHost，让 47 能压过 46。rules.test 查「写了层级的组件都开 virtualHost」。 |
| 总表-8 | 该换行处变空格 | 修了待手机验 | 07a626067 2026-12-24 | chengyinhub-xcx/pages/playrun/components/run-open/index.wxml:11 | index.wxml:1941 的 .dice-stage → run-stage → run-open 的 .ro__paper | 无（run-open/test/flow.test.js 只查文字里插了换行符，不查外面有没有 &lt;text>） | 换行符放进了 &lt;text>。把 &lt;text> 去掉不会有测试变红。 |
| 总表-9 | 出老卡、底下全黑 | 修了待手机验 | 64d20463b 2026-12-24 | chengyinhub-xcx/pages/play/index.js:6715；pages/play/utils/play-quiz.js:103 | 章末 continueChapterStory → openSheet(index.js:4775) → _quizTap → _quizGo | chengyinhub-xcx/tests/playrun/story-in/tap.test.js | 只对开了掷骰的主题生效；没开掷骰的照旧出站点卡。story-in 本次通过（与 story-back 合跑 85/85）。 |
| 总表-11 | 封面和故事页的字之间有空星空、黑屏 | 修了待手机验 | cb9279577、be49b8039（12-24） | chengyinhub-xcx/pages/play/utils/play-order.js:155（_orderLand） | index.js:5019 continueChapterGate → _orderLand；封面组件 cy-chapter-flip | chengyinhub-xcx/tests/playrun/story-page/order.test.js（封面与露字同一下；本次 42 过） | 测试看先后，不量手机上的黑帧。 |
| 总表-12 | 等 8 秒后变文字版「骰子没拿到」 | 修了待手机验 | de473b169（12-24） | chengyinhub-xcx/pages/play/utils/dice-run.js:26、80、93 | index.js → dice-run.js _diceOpen/_diceFetch；预取在 pages/topic/utils/dice-ahead.js | chengyinhub-xcx/tests/playrun/story-page/wait.test.js（本次 14 过） | 现在最多等 20 秒再问；占网时还会等，只是不再 8 秒退成按钮版。 |
| 总表-13 | 把手掉帧；两侧小箭头又小又灰看不出能拖 | 没修 | 31fcbc81f 12-24（只修了把手跟手：渲染层挪） | chengyinhub-xcx/pages/playrun/components/run-points/index.wxss:48-50（箭头 10.5×14）；engine/dress.js:15（箭头颜色）；把手在 run-points/sky.js、drag.wxs | pages/play/index.wxml &lt;run-stage id=diceStage> → playrun/components/run-stage/index.wxml → run-points | 把手：run-points/test/drag.test.js（已跑过；测位置算法与手势接线，不测帧率）；箭头大小/颜色：没有 | 箭头尺寸从 12-24 首版(1e2a41bf5)起没改过。改法：index.wxss 的 .rp__ar 放大（约 14×19）并相应调 top/left/right，dress.js:15 加粗、换对比更强的颜色，约 4 行。把手帧率那一半代码已改，待手机录像量。 |
| 总表-14 | 没有路线图，直接到第一章封面 | 修了待手机验 | 416ddc025、1e521d906（12-24） | chengyinhub-xcx/pages/play/utils/play-order.js:189；chengyinhub-xcx/pages/play/utils/play-fly.js:135 | play-order.js _orderFly → play-fly.js → index.wxml cy-route-fly | chengyinhub-xcx/tests/playrun/story-page/order.test.js | 与总表-31 同根。 |
| 总表-15 | 先在屏中间，顶栏进来后整块上跳 | 修了待手机验 | be49b8039 2026-12-24 | chengyinhub-xcx/pages/play/utils/play-order.js:33、163 | play-order 的 _orderLand/_orderEnter（index.js:28 引入、混进页面）→ index.wxml:240 的 --ch-shift | chengyinhub-xcx/tests/playrun/story-page/order.test.js | 章名和第一段一出来就在最后位置（chShift 恒 0），其余淡入。本次 42/42。只对开了掷骰的主题。 |
| 总表-16 | 先出老卡再进题，中间黑、闪 | 修了待手机验 | 64d20463b 2026-12-24 | chengyinhub-xcx/pages/play/index.js:6715；pages/play/utils/play-quiz.js:103 | 点站 openSheet → _quizTap → _quizGo → startGame | chengyinhub-xcx/tests/playrun/story-in/tap.test.js | 黑和闪的实际时长要手机录屏看。只对掷骰主题。 |
| 总表-18 | 回到老卡、这时才问定位和桌面完成 | 修了待手机验 | 64d20463b、0dea71aea 2026-12-24 | chengyinhub-xcx/pages/play/utils/play-location-once.js:219；pages/play/index.js:7235 | 点站 → startGame → _startGate（开题前问） | chengyinhub-xcx/tests/playrun/story-in/start.test.js；tests/playrun/story-land/check.test.js | story-land/check 本次跑过。真机定位授权框走向要手机验。 |
| 总表-19 | 下一站卡只露一条边 | 修了待手机验 | 055e76aca、cf76eef46 2026-12-24 | chengyinhub-xcx/pages/playrun/story/quiz.js:419（_quizLead） | play-quiz 开题后混入 story/quiz.js；判对 → _quizLed → _quizLead 自动往下带 | chengyinhub-xcx/tests/playrun/story-out/lead.test.js | 本次跑过（与 q-stuck/back 合跑 28/28）。Skyline 量行高是模拟的，要手机验。 |
| 总表-22 | 画布放大到 1776，手机 2 倍清晰 | 修了待手机验 | d24f57a56（12-24） | chengyinhub-xcx/pages/playrun/components/run-duel/index.js | run-stage → run-duel | chengyinhub-xcx/pages/playrun/components/run-duel/test/crop.test.js（断言 1776、2 倍；本次 6 过） | 清单里的手机帧数本次没复量，没有手机图。 |
| 总表-24 | 三张图变成「第一张…」文字 | 归别组 | — | chengyinhub-xcx/pages/play/utils/playkit-view.js:669 | — | 无（本次没找盯这条的） | 归 questions。代码里写明：选项图是 media-asset 引用时只显示文字（有意兜底）。要换成网址的是测试机/服务端；正式服务器给不给网址，本次没核。 |
| 总表-28 | 空底等 7 秒多，退成文字版「骰子没拿到」 | 修了待手机验 | de473b169（12-24） | chengyinhub-xcx/pages/play/utils/dice-run.js:26、93 | 同总表-12 | chengyinhub-xcx/tests/playrun/story-page/wait.test.js | 「空底为什么要 7 秒」没量；改的是提前取分包、最多等 20 秒、到点先问。 |
| 总表-29 | 阿蓬和骰子先在黑底上，地面约 2 秒后才出 | 修了待手机验 | fc2a4a975、212b530be（12-24） | chengyinhub-xcx/pages/playrun/components/scene-pic/index.js:21 | run-duel/index.wxml 的 run-ground → scene-pic | chengyinhub-xcx/tests/playrun/scene/scene.test.js（先显示包里小图；本次 10 过） | 测试不量地面和骰子谁先上屏。 |
| 总表-30 | 左上没有返回键 | 修了待手机验 | 44703c322（12-24） | chengyinhub-xcx/pages/play/index.wxml:1929 | 根节点 rd-back，条件含 order === 'dice' | 没有 | 只管开局和分点两屏。 |
| 总表-31 | 底图清单 404，没有路线图 | 修了待手机验 | 416ddc025（12-24） | chengyinhub-xcx/pages/play/utils/play-fly.js:101-102、135 | play-order.js _orderFly → _flyDraw → cy-route-fly | chengyinhub-xcx/tests/playrun/story-page/order.test.js（清单 404 的局也有路线图） | 清单取不到时画代码底图；测试机清单本身是否补上没核。 |
| 总表-32 | 三个圆浅底浅图标看不清 | 修了待手机验 | 923f2b6b9 2026-12-24（样式行 cf170f8e0 12-23） | chengyinhub-xcx/pages/play/index.wxss:2525；pages/play/utils/play-look.js | index.wxml:205 .fx-story__acts；play-look 给 lookClass 补 look-palette--default | chengyinhub-xcx/tests/playrun/base-look/look.test.js | 没带配色名的纸本原来匹配不到深纸规则。look.test 本次 7/7。测试直接喂带 default 的类名，play-look 补类名那一步没见单独断言。 |
| 总表-33 | 整屏空、回不到故事 | 修了待手机验 | 859c0d2f5、0db9583f7 2026-12-24（画的路线图 18969addc） | chengyinhub-xcx/pages/play/index.js:3922；pages/play/utils/dice-map.js:35 | play-topbar.js onNavTap → openStoryMap → _diceMapOpen/_diceFlatOpen | chengyinhub-xcx/tests/playrun/story-page/compass.test.js | 测试含「留在故事里」能把故事打开。本次 3/3。 |
| 总表-44 | 小程序内存涨到 4.3GB | 查不清 | 16f042909 / 85b3db1e3（12-24，还内存）；9876cf2fc（12-24，离页时屏上画布改为随页面收） | chengyinhub-xcx/pages/playrun/core/canvas.js:34 | pages/play/index.js → 掷骰分包 core/canvas.js、pages/playkit 各组件 | tests/playrun/core/keep-gl.test.js、tests/unit/play-memory-1220.test.js（本次跑过；都不量真机内存） | 差：换最新包后手机上进出一次的内存实测，以及原生堆/显存归属。9876cf2fc 为防闪退收回了“离页时主动还屏上画布”那一部分，是否仍回得到原量要手机量。 |
| 总表-45 | 整屏全黑、无等待、无重试 | 修了待手机验 | 04feac2c1 2026-12-24 | chengyinhub-xcx/pages/play/utils/start-wait.js:10 | index.js 的 startGame → _startWait（index.js:28 引入 start-wait） | chengyinhub-xcx/tests/playrun/base-fix/start.test.js | 本次 8/8。没开掷骰的主题行为不变（照旧一点就打开玩法）。 |
| 总表-46 | 按了没反应 | 修了待手机验 | 04feac2c1 2026-12-24 | chengyinhub-xcx/pages/play/index.wxml:938 | .cover-tag__tap catchtap=closeSheet | chengyinhub-xcx/tests/playrun/base-fix/bar.test.js | 本次 7/7。掷骰主题现在点站一般不再出老卡。 |
| 总表-52 | 按下后十几秒什么都没打开 | 查不清 | 未见针对这条的改动（c87282f70 12-23 起 record → 通关页） | chengyinhub-xcx/pages/playrun/story/host.js:127 → pages/play/utils/dice-run.js:319 _diceFinish → pages/play/index.js:9775 openFinish | run-stage 护照 act record → host.js → finish → openFinish | tests/playrun/story-page/page.test.js:40、:108（只查 showFinish / finish 被叫到，不查屏上看得见；本次 20/20 过，不会为本现象变红） | 差：手机上点完这颗后 showFinish、_holdFinishForTrail 返回值、完成面板是否被护照那层盖住。代码上 openFinish 会先清暂存（对得上 run-session/clear），之后哪一步停住读代码定不了。护照页，或应由 finale 看。 |
| 总表-53 | 2 秒多没动静，然后说这局暂不能再玩 | 没修 | d3b66603e（12-24） | chengyinhub-xcx/pages/play/utils/dice-run.js:234；pages/playrun/story/again.js | 护照 act again → story/host.js:126 → dice-run.js:234 → utils/theme-records.js replayThemeSession | tests/playrun/m7-p/again.test.js（本次 6/6） | 只修了一半：能玩却被说成不能玩（d3b66603e，again.test 盯着）。“按下马上有反应”没改：story/again.js 和 utils/theme-records.js:139 replayThemeSession 要连发几次请求，护照上没有等待样子（按下的压感有没有，没核）。动 pages/playrun/story/again.js 和护照按钮（run-stage/engine），按下即出“正在开新一局”，约 10～20 行。“不能再玩就不给按钮”也没做。 |
| 总表-56 | 按下后有一格停 727 毫秒 | 查不清 | 候选 284ddfc2c（12-24） | chengyinhub-xcx/pages/play/utils/play-fly.js:240（_flyHold） | run-points → dice-run.js onDiceView → _flyHold | chengyinhub-xcx/tests/playrun/story-page/order.test.js 只看先后，不量停顿 | 差手机逐帧记录确认那一格在做什么；284ddfc2c 把备地图挪到分点屏期间（没备好最多扣 3 秒），没有证据说它消掉了这一格。 |
| 总表-57 | 头几秒点了没反应 | 修了待手机验 | ea9e101e5 2026-12-24 | chengyinhub-xcx/pages/play/utils/dice-pet.js；pages/play/dice-top.wxml | index.wxml 引 dice-top.wxml → onDicePet | chengyinhub-xcx/tests/playrun/story-land/pet.test.js | 本次 9/9。 |
| 总表-58 | 压暗、两颗按钮叠着、再交一次没请求 | 归别组 | b1775c5a9、e9aa1d3b6（12-24） | chengyinhub-xcx/pages/play/utils/play-quiz.js:298；pages/playrun/story/quiz.js | pages/play/index.wxml → 新题面（playrun/story/quiz.js） | tests/playrun/story-back/net.test.js（本次 18/18） | 归 questions（题目）。顺带核到：代码和测试在 base-10 里，待手机验。 |
| 总表-59 | 整屏黑，网好了也不回来 | 修了待手机验 | 04feac2c1（12-24） | chengyinhub-xcx/pages/play/utils/start-wait.js；pages/play/index.wxml:321 | index.wxml 开始任务按钮（openKitStart / startStoryGame）→ start-wait.js | tests/playrun/base-fix/start.test.js（本次 8/8） | 只改开了掷骰的主题。 |
| 总表-60 | 盖住顶栏五颗，网好了不消 | 修了待手机验 | 04feac2c1（12-24） | chengyinhub-xcx/pages/play/play-topbar.wxml:2；pages/play/utils/wxs/note-top.wxs；pages/play/utils/dice-run.js:53 | index.wxml include play-topbar.wxml；index.js 每个请求回话调 diceRun.heard | tests/playrun/base-fix/bar.test.js（本次 7/7） | 只改开了掷骰的主题；没开的主题位置一字未变。 |
| 总表-62 | 才弹定位/桌面完成，背后老卡、0/7 | 修了待手机验 | 64d20463b、0dea71aea 2026-12-24 | chengyinhub-xcx/pages/play/utils/play-location-once.js:219；pages/play/index.js:7235 | 点站 → startGame → _startGate | chengyinhub-xcx/tests/playrun/story-land/check.test.js | 四套外观第一题以前问，本次通过（land+check 23/23）。 |
| 总表-63 | 页面不动、新段在屏外、第 2 章完跳回开头 | 修了待手机验 | 055e76aca、375ba7b73 2026-12-24 | chengyinhub-xcx/pages/playrun/story/quiz.js:419、455 | 判对 → _quizLead（下滚）/ _quizLost（防跳回顶） | chengyinhub-xcx/tests/playrun/story-land/check.test.js；tests/playrun/story-out/lead.test.js | 含最后一掷那颗骰子露全。手机上整章重铺跳顶只能模拟，要手机验。 |
| 总表-64 | 顶上键跳位、图标白块、进度晚、老键闪 | 修了待手机验 | ea9e101e5、90528ed16 2026-12-24 | chengyinhub-xcx/pages/playrun/story/quiz.js；pages/playrun/story/icons.js；pages/play/index.wxss | story/quiz.js（开题时混入故事页）与 index.wxml 顶栏 | chengyinhub-xcx/tests/playrun/story-land/land.test.js | 本次通过。白方块是 Skyline 遮罩图问题，测试只能查用了上色图，要手机验。 |
| 总表-67 | 约 8 秒放弃，叫玩家再掷 | 修了待手机验 | 9bcbee380（12-24） | chengyinhub-xcx/pages/playrun/core/run-api.js；pages/play/utils/dice-plain.js | index.wxml run-stage → run-duel / run-api | tests/unit/playrun-dice-wait.test.js（本次 27/27） | 改成骰子接着滚，等满 35 秒。 |
| 总表-68 | 故事页又露出来，灰壳再出票 | 归别组 | — | chengyinhub-xcx/pages/play/utils/dice-run.js _diceGoWallet | — | 未查 | 归 finale（路线图护照进出场），本组未核。 |
| 总表-71 | 主题封面从骰子底下透出来 | 修了待手机验 | 1c0d67ebe、ef2140e59（12-24） | chengyinhub-xcx/pages/playrun/components/run-duel/index.wxml:3 | run-stage → run-duel 的 dz__sky | chengyinhub-xcx/pages/playrun/components/run-duel/test/sky.test.js；chengyinhub-xcx/tests/playrun/m7-s/backdrop.test.js（本次 3、9 过） | 清单「该怎样」要雨巷场景；之后 f7784d452（业主 12-24）改回城市平底色，雨巷不再垫。「顶上一条黑边」没核到。 |
| 总表-73 | 上下渐隐是十来道横条 | 修了待手机验 | ef2140e59（12-24） | chengyinhub-xcx/pages/play/utils/play-look.js:105、116 | play-look.js 开了掷骰不铺封面和街景 → index.wxml 底图层 | chengyinhub-xcx/tests/playrun/m7-s/backdrop.test.js（封面从不写进底图） | 做法是开了掷骰不再铺封面，不是把渐变做平滑；没开掷骰的主题封面渐隐没核。 |
| 总表-75 | 黑屏、加载中、再黑约 7 秒 | 修了待手机验 | fa6d004d1、1671e96de（12-24） | chengyinhub-xcx/subpackagePass/enter/wallet.js:12、240、269 | 票夹 → enter/wallet.js → 游玩页 index.js:677 _enterStart | chengyinhub-xcx/tests/unit/enter-first.test.js（本次 15 过） | 这条链从票夹接进 pages/play。提交说明自述真机没量。 |
| 总表-76 | 闪白再闪黑 | 修了待手机验 | b8529125e（白）、d24435cc1（黑）（12-24） | chengyinhub-xcx/pages/play/index.json:7；chengyinhub-xcx/pages/play/index.js:677 | index.json 底色；index.js 开页先盖交接图 | chengyinhub-xcx/tests/unit/enter-first.test.js 只看交接图；底色那一行没有测试 | 黑帧有没有归零要手机逐帧量。 |
| 总表-80 | 章名压在花纹上看不清 | 没修 | a3617aebf / 0a1db2b9b（12-24）只修了第二章起 | chengyinhub-xcx/pages/playkit/components/chapter-flip/index.wxml:1；index.wxss:211 | index.wxml cy-chapter-flip（mode=gate, first） | tests/playrun/base-look/look.test.js 断言第一章不加压暗（本次 7/7）；没有会为本现象变红的 | 动 chapter-flip/index.wxml:1 去掉 cf--dice 的 !first 限制（或另给 .cf--first 写压暗），index.wxss 约 3～6 行；look.test.js 的断言要跟着改，章名走位要复看。 |
| 总表-81 | 滚到底翻不满；和底图叠着像坏了 | 修了待手机验 | 601a44bca（12-24，到位置就揭完）、f7784d452（12-24，故事页不再垫封面）；0e1bb5f16 停手自己合完 | chengyinhub-xcx/pages/playrun/components/story-pic/index.js:165 | index.wxml story-pic ← pages/play/utils/dice-cover.js _dicePics | tests/playrun/m7-a/story-pic.test.js（本次 24/24，盯“揭完”；“和底图同一张”没有单独测试） | 靠的是整页底图撤掉，不是按“同一张就不放”判断。 |
| 总表-82 | 进度没记，桌面完成又问一遍 | 修了待手机验 | 38c644824（12-24） | chengyinhub-xcx/pages/playrun/story/quiz.js；pages/play/utils/run-start-mode.js | 新题面判对 → playrun/story/quiz.js 当场交到站 | tests/playrun/story-gate/done.test.js、desk.test.js（本次 15/15、6/6） | 只改开了掷骰的主题。 |
| 总表-83 | 刚做完那站的老站卡整屏闪一下 | 修了待手机验 | 375ba7b73（12-24） | chengyinhub-xcx/pages/play/index.js:7374 _quizCome | 继续 → continueStoryGame → index.js:7374 | tests/playrun/q-stuck/back.test.js（本次 15/15） | — |
| 总表-88 | 老配对面板露出、提示叠两条 | 修了待手机验 | a40f0f6c8（12-24） | chengyinhub-xcx/pages/play/utils/play-quiz.js:263 _quizRest | index.js → play-quiz.js | tests/playrun/q-hold/slow.test.js（本次 16/16）；提示只留一条见 base-look/look.test.js（7/7） | “网络异常”与“还没回来”在这一步是否还叠，要手机慢网验。 |
| 总表-91 | 小骰子没掷时底下是点不动的「下一章」 | 修了待手机验 | 601a44bca（12-24）；6637d5f7d 把条件挪到外层 | chengyinhub-xcx/pages/play/index.wxml:353 | index.wxml 章末 block 条件 | 没有 | 改法是小骰子没掷时不放这张卡；“点它就去掷”没做（二选一即可）。 |
| 总表-94 | 「第一章在家就能听…」白字压米黄纸 | 修了待手机验 | 601a44bca（12-24） | chengyinhub-xcx/pages/play/index.wxss:2462 | index.wxml:400 .st-intro__how | 没有 | 颜色改为跟 --lk-ink-rgb；出发页自带 atmosphere 类会重设这个变量，米黄底上是否够深必须看手机。 |
| 总表-95 | 两张票没有封面图 | 查不清 | 无 | chengyinhub-xcx/subpackageMember/signup/index.js:384 | 票夹页，不经 pages/play | 没有 | 票面图直接取接口 cmsTopic.imgUrl；差这两条主题的接口返回里 imgUrl 是否为空，分不出是数据还是代码。06939d4d5 的兜底只管刚走完交过来的票。 |
| 总表-100 | 导航灰字、节日白字压米黄底看不见 | 没修 | — | chengyinhub-xcx/pages/play/theme-backpack.wxss:60（节日章继承面板次级色）；pages/play/index.wxml:284（secondary 按钮） | index.wxml fest-b（festival-overlay.js 下发）与「去起点」卡 | 没有 | 动 pages/play/index.wxss（或 flow.wxss）：纸色底的外观下给 .fest-b 和 .gos__a 的 secondary 按钮用 --lk-ink（覆盖 --cy-comp-btn-secondary-fg），约 3～6 行。根因按样式推断，未渲染核对。 |
| 单子8-5 | 玩满那一刻手还在滑，多出的滑动落在题上算作答 | 归别组 | 663cbf1ed 12-24（恢复球改成只能摇） | chengyinhub-xcx/pages/playrun/components/run-ball/index.js:187（_finish 立即收画面）；index.wxml:6（在场时挡触摸） | pages/play/index.wxml &lt;run-stage id=diceStage> → playrun/components/run-stage/index.wxml → run-ball | run-ball/test/index.test.js 测只靠摇数到底；「收场后等手指离开」没有测试（这次没跑 run-ball 测试） | 属 pet / questions。现状：base-10 里恢复球只认摇，单子说的“只用手指能玩满”这条路代码里没有；但收场时仍不等手指离开。 |
| 单子8-6 | 入口只有一颗小骰子，没有字 | 修了待手机验 | c3bfa6702 12-24 | chengyinhub-xcx/pages/playrun/components/story-die/index.wxml:9；index.wxss:33 | pages/play/index.wxml:352 &lt;story-die id=diceEnd data=dice.end> → story-die | 没有（m7-e/story-die.test.js 不断言「掷最后一次」这行字） | 代码里骰子下有「掷最后一次」（骰子飞走时隐藏）。该提交晚于第 8 包记录；手机上字是否画得出没核。 |
| 单子8-8 | 原文只写「同总负责 C 条」 | 归别组 | — | — | — | 没有核 | 属 finale。任务书里没有现象描述，也没拿到 C 条原文，没核。 |
| 单子8-9 | 先「已通关」，闪「加载中」后变回「开始游戏」，票面图空 | 归别组 | 911fd9fdd 12-24（护照交接那张票） | chengyinhub-xcx/subpackageMember/signup/index.js:157-207、413-417；pages/playrun/story/wallet.js:60-90 | pages/play/utils/dice-run.js:357-375 _diceGoWallet → playrun/story/wallet.js back() → signup takeHand | tests/unit/playrun-wallet.test.js（已跑过；是否覆盖「席位票读回后变回开始游戏」没核） | 属 finale。现状：读回真数据后会把已通关/封面从交接票补上(413-417)；同伴席位、测试票数据这两种是否仍回退没核实。 |
| 单子9-1 | 一掷就卡死 | 归别组 | 38b90deac 12-24 | chengyinhub-xcx/pages/playrun/components/run-die/engine/sim.js:176-177 | pages/play/index.wxml &lt;run-stage id=diceStage> → playrun/components/run-stage/index.wxml → run-duel/run-open → run-die/engine/roll.js → sim.js | run-die/test/strict.test.js（已跑过，通过；按严格模式跑） | 属 pet。现状：修复已在 base-10，待手机验。 |
| 单子9-2 | 整个小程序闪退(signal 11，Skyline 界面线程) | 查不清 | 候选 bff630844 12-24（开题时不垫高） | chengyinhub-xcx/pages/play/utils/story-tail.js（asking / TALL） | pages/play/index.js 故事页 setData 经 story-tail.js 包一层 | q-stuck/tail-own.test.js、tail.test.js（已跑过；测不到原生闪退） | 任务书这条在「共 4 次：」处截断，四次的场景没有；原生崩溃从代码证不了。差：4 次的复现场景、崩溃栈、新包真机复测。bff630844 的注释说开题垫高会让界面线程死，可能同因，未证实。46b9c4fe8/3d2b04219 只是对照开关不是修复。 |
| 单子9-5 | 罗盘跑到左上角盖住时钟 | 修了待手机验 | a37840f4c 12-24；后由 49f7076d6 12-24 改成样式过渡 | chengyinhub-xcx/pages/playrun/components/story-next/index.wxml:5；index.js:52-53；move.js:43-54 | pages/play/index.wxml &lt;story-next id=diceNav / nextCard> → playrun/components/story-next | tests/playrun/compass/card.test.js（10 条已跑过；含 Skyline 终点写在节点上） | — |
| 单子9-6 | 背包、「⋯」图标空白 | 修了待手机验 | 背包 7bd7e2f46 12-24；⋯ a37840f4c 12-24 | chengyinhub-xcx/pages/play/index.wxml（背包 bag.png、more 图标）；pages/playrun/story/icons.js:16-18；chengyinhub-xcx/pages/play/utils/dice-run.js:116 | pages/play/index.wxml 顶栏 .fx-story__acts | 没有 | 背包改成 png；⋯ 仍是 SVG data URI，只对纸本默认色换了反色，手机能否画出没核。 |
| 单子9-7 | 先是一整屏空白，几秒后才收回 | 修了待手机验 | bff630844 / 49f7076d6 / 6e27ead94 12-24；之后 6a066eb2b（12-24）又去掉两种垫高 | chengyinhub-xcx/pages/play/utils/story-tail.js:56-75（_tailOn）、same() | utils/dice-run.js 开掷骰后调 _tailOn；垫高在 pages/play/index.wxml:355 #storyTail | q-stuck/tail-own.test.js、tail.test.js（已跑过，通过） | 只去掉了进页头一遍、开题、原样重写这几种垫高；别的变矮时仍会先垫 3000 再收，这段时间划到底是否还见空白没核。 |
| 单子9-8 | JS 报 clearAnimation unimplemented (story-air) | 修了待手机验 | e62e7096a 12-24 | chengyinhub-xcx/pages/playrun/components/story-air/flash.js:21 | pages/play/index.wxml &lt;story-air wx:if=dice.air> → flash.js | tests/playrun/story-air/quiet-sky.test.js（已跑过，通过） | story-pic/index.js:154 还有一处对宿主 clearAnimation 没按渲染器挡，是否会走到没核。 |
| 单子9-9 | 弹「没连上」，点「再试一次」能接上 | 修了待手机验 | 329bdeffe 12-23 | chengyinhub-xcx/pages/play/utils/dice-run.js:314 | dice-run.js _diceEndingChapter → cyModal | tests/playrun/m7-t/plain.test.js:168（已跑过，通过） | 记录项，单子自己写的是正常兜底，没有要改的。 |
| 单子9-10 | 状态变 open 但画面还是 46×46，点不到 | 修了待手机验 | a37840f4c 12-24；49f7076d6 12-24 | chengyinhub-xcx/pages/playrun/components/story-next/move.js:43-54；index.js:40-48 | pages/play/index.wxml &lt;story-next id=diceNav / nextCard> → playrun/components/story-next | tests/playrun/compass/card.test.js:47 起（已跑过：Skyline 展开/收回宽高到位） | — |
| 单子9-11 | 背包、书两个图标空白 | 修了待手机验 | 7bd7e2f46 12-24 | chengyinhub-xcx/pages/play/dice-top.wxml:2（bag.png / book.png） | pages/play/index.wxml include dice-top.wxml | 没有 | 两张 webp 换成 png。 |
| 单子9-12 | 地面还是层层撕纸 | 归别组 | 87a1e835c 12-24（纸本地址换平纸） | chengyinhub-xcx/pages/playrun/components/scene-pic/scene.js；run-pet-mode/index.wxml:3 → run-ground | pages/play/index.wxml &lt;run-stage id=diceStage> → playrun/components/run-stage/index.wxml → run-pet-mode → run-ground → scene-pic | 没有核 | 属 pet。代码里地址已换成平纸那套（该提交注明图上线后才并）；远端图实际是不是平纸、手机缓存没核。 |
| 单子9-13 | 气泡和钟楼叠着，描边穿过钟楼 | 归别组 | 相关 d5efbba1e、ad6db66d0 12-24（纸本气泡垫实底） | chengyinhub-xcx/pages/playrun/components/run-pet-mode/、run-pet/bubble.js | pages/play/index.wxml &lt;run-stage id=diceStage> → playrun/components/run-stage/index.wxml → run-pet-mode | 没有核 | 属 pet。气泡垫了实底；气泡避不避钟楼没核。 |
| 单子9-16 | 按钮不变「再试一次」，没有提示 | 归别组 | 94c330948c 12-24（断网即 late） | chengyinhub-xcx/pages/play/utils/dice-seat.js:104-105；story-next/index.wxml 的 nc__me 按钮 | pages/play/index.wxml &lt;story-next id=diceNav / nextCard> → playrun/components/story-next → dice-next.js here() → goStop | tests/playrun/story-entry/seat.test.js:25（已跑过：netOff 时状态变 late）；cut.test.js 测只断开题请求（这次没跑） | 属 questions。现状：代码里断网应显示「再试一次」；请求失败但 netOff 没置位的情况是否也提示没核。 |
