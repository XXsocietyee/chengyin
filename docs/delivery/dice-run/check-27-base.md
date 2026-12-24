# 网页对小程序再核一遍（第 10 包）

71 条核的是 `dice/base-10` 的 `bff630844`，网页 `proto/dice-run`。核的当中第 10 包又前进到 `6e27ead94`：背包和书的图标、罗盘卡两样已按新头补核（见「表外多查的四样」），71 条没有逐条重核。只读核对，只核小程序，没改产品代码。没有上真机。

## 合计（71 条）

| 标记 | 条数 |
|---|---|
| 一致 | 21 |
| 有代码手机没验 | 13 |
| 有差别 | 18 |
| 没做 | 11 |
| 业主后来改了/不做 | 6 |
| 待定 | 2 |

「待定」不在五种里，是没有依据、要组长定的。

## 要先看的

1. **「这一趟」结算单玩家打不开**（PN-032～039）。卡片画面写好了，全仓没有地方打开它；掷骰护照上的「这一趟的记录」打开的是完成面板。昨晚标「一致」的几条不成立。
2. **宠物挖到的零件没进背包**（L5-618～621）：只弹「获得」。
3. **宠物模式顶栏在纸本默认色下可能是深底深字**（L5-207，读代码判断，没出图）。
4. **掷骰局走完一站，收藏可能往正上方飞、不缩进背包按钮**（PN-004，读代码判断）。
5. **结局写那句话时顶栏没藏**（L2-082，读代码判断）。

## 没做

| 编号 | 是什么 | 会不会看见 | 动哪个文件、大约几行 |
|---|---|---|---|
| L5-618 | 挖到的零件进背包、不能丢、赢了那站消失、共 6 格 | 会：弹了「获得」但打开背包没有 | 后端存零件+panel-items/index.js，约 40～80 行（估） |
| L5-619 | 背包里零件那一格（小图、浅黄底、名字） | 会 | panel-items/index.js、proto-bag，约 15 行（估，依赖 618） |
| L5-620 | 零件详情（大图、装到哪、第 N 站用、来自路上、只有「收着」） | 会 | panel-items/index.js、proto-bag，约 20 行（估，依赖 618） |
| L5-621 | 背包满时零件进「待领取」、可装进背包、待领取里也能玩 | 背包满时会 | 后端+panel-items/index.js，约 20 行（估，依赖 618） |
| PN-033 | 结算分数条（满格彩色） | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-034 | 结算四格：走过的站、公里、分钟、一次答对 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-035 | 结算里的三颗骰子 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-036 | 「本局结局」一栏 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-037 | 「他们怎么看你」四档评语 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-038 | 当场算的成就小标签 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |
| PN-039 | 带数量的收藏标题和一排收藏 | 玩家看不到 | chengyinhub-xcx/pages/play/index.wxml 完成面板加一个开「这一趟」的按钮，约 2–5 行（033–039 共用这一处） |

## 有差别

| 编号 | 差在哪 |
|---|---|
| L2-011 | 接线：dice-run.js createLook → look.js 量控件 → dice.edge → index.wxml .chfull is-edge / story-veil。两端现量、渐隐 34 像素一致。差别：页面是 Skyline，小程序是盖一条同色底分 8 级变淡（不是网页的正文遮罩），雨丝、红格线在那两条里看不到，城市是纯色（依据 tests/playrun/m7-s/COMPARE.md:21）。只限掷骰主题。未真机。 |
| L2-082 | 读代码，没出图。结局时正文收起（VEIL 含 ending）、角落宠物不挂，和网页一致；但顶栏的显隐只看 dice.hud（开局/掷骰/球）和 dice.fold，结局这一屏没有任何条件把顶栏和返回钮藏掉，而 story-ending 是透明底盖层。网页 echo.js:91/echo.css:32 写那句话时顶栏、罗盘、宠物全收。story-ending/HOOK.md:20 也写明「要页面做」。 |
| L2-104 | 返回钮和章名在。掷骰主题标题只写章名（dice.on 分支只出 chapter.name），网页是「主题名 · 章名」。提交 6f4f01e8c 有意改成「标题只写章名」（tests/unit/play-topbar.test.js:87 钉着），提交里没写是业主定的，请组长确认。 |
| L2-107 | 正常章一致：「第一章 · 主题名」加章名。差别只在结局页头：小程序 idxLabel「结局」后照样接「 · 主题名」，网页只写「结局」。读代码，没出图。 |
| L2-109 | 接线：index.js 混入 playLook，_textFx 给 chapterParas。四种对上：星尘 gather、纸本/城市逐字 type、末世 mist；时长按表。差别：为了真机性能，每章第 4 段起超 120 字或逐字总量超 400 字的段改整段浮现（rise），网页每段都按主题显字。动效手机没验。 |
| L5-051 | 数字=背包物品+线索（圣诞另加 carolBag），0 不显示。网页是线索+照片+背包东西：小程序不数照片；路上捡的零件不进服务器背包也不加（tests/playrun/m7-k/COMPARE.md:26 同结论）。 |
| L5-202 | 接线：index.wxml include dice-top.wxml。宠物模式顶栏现在有返回（.rd-back）、宠物名标题（用所选宠物名）、罗盘、进度、背包、回故事、设置。差别：回故事后标题只有章名没有主题名（同 L2-104）；网页的「故事」文字钮换成书图标（提交 3ceff3e1f，仓库里没查到业主依据）。没出图，手机没验。 |
| L5-207 | 顶栏字色按主题取（与网页默认地面=主题一致），状态栏由 _syncStatusBar 按外观定。差别（读代码，没出图）：dice-pet 调 K.ink.ink(look) 没传配色 pal，纸本默认色（深底场景）顶栏拿到的是深色字 #2A1E12，而 ink.js 对这一色本来备了浅色 NIGHT；宠物模式内部传了 pal、顶栏没传，标题可能看不清。建议出图确认。 |
| L5-622 | 掷骰局空背包写「还没有」、不带第二行；网页写「背包还是空的」带一行说明。仓库里没查到业主依据。 |
| PN-002 | 掷骰局数据：utils/dice-run.js 的 _bagLive → playrun/story/bag.js → components/panel-items/index.js。昨晚说的读错数已改：掷骰局读 run.stat / run.caps；点三格走 bind:stats=openCharOverlay。图标色 #FF453A / #FFD60A / #34C759、低于四分之一变红都对上（掷骰局图标换成分点那屏的材质）。差在字：网页「生命值 / 幸运值」，小程序掷骰局没起名字时是「HP / 幸运」（docs/delivery/dice-run/hp-patch.md 有记录，没查到业主原话）。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-003 | 接线：pages/play/index.wxml 第 4 行 include theme-backpack.wxml → proto-bag（#tb-sheet）；index.js:435 引 utils/theme-backpack.js。四套样子和「得到数 / 总站数」都有。掷骰局位置和空态不同：网页这一行在读数卡下、页签上，一枚没有也显示「0 / N」和一句话；小程序掷骰局挪进「物品」页下方，0 枚整行不显示。没开掷骰的主题位置和网页一样。改动有测试 PN-017 固定，没查到业主原话。 |
| PN-004 | 接线：页面 issueThemeCollectible → utils/theme-backpack.js:394 → proto-bag.issueCollectible。时间：落下 32+520 毫秒盖印，再 1430 毫秒缩走（合计约 1982，网页 520 盖印、1950 缩走）。差：掷骰局顶栏背包是 image.dice-ic，没有 .ptb-bag，_flyToBag 找不到目标，走兜底 go(0,-480)，往正上方飞而不是缩进背包按钮（读代码得出，没在真机看）。另外网页过站后先等 1300 毫秒才发、缩进后按钮弹一下，小程序这两处没看到。 |
| PN-008 | 网页两行：「背包还是空的」加一句说明。掷骰局小程序只有「还没有」一行，说明那行 wx:if="{{!dice}}" 不显示；没开掷骰的主题两行都有。是提交 923f2b6b9 改的，没查到业主原话，交组长确认。 |
| PN-010 | 图、名字、效果/占格 1/来自（空则「路上」）、丢弃、使用或收着、返回背包都有。差：网页五件都有一句话，小程序 TIP 只有凉茶、创可贴两句（和网页原文一致），桂花糕、护身符、旧车票没有这一句（公开仓网页里这三句是占位字，原文没法对）。 |
| PN-013 | 版式两列卡片在。差：网页把拍过的照片和线索一起列；掷骰局小程序只列故事给的线索，照片和配图不进（测试「PN-013」明确这样写，提交 923f2b6b9），空态是「还没有」不是「还没有线索」加说明。没查到业主原话，交组长。没开掷骰的主题空态文字仍写「拍下的照片…会收在这里」。 |
| PN-014 | 这一章每站一行有了（昨晚没有）：✓ 已完成 / 正在前往 / 还没到，并加接了的支线。差：网页按站序、完成行带玩家答案；小程序按 正在→没到→做完 排序，完成只写「已完成」（跳过写「已跳过」），不带答案。提交 923f2b6b9 和测试如此，没查到业主原话，交组长。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-015 | 表里要求的「掷骰局直接进恢复球」已做到，旧的挑战/微信运动那套在掷骰局里关掉。差在位置和字：网页在「任务」页末一行「归零挑战 / 生命值为 0，先休息一下 / 休息」；小程序放在三格读数下面，写「HP归零类标题 / 先恢复一下 / 恢复」。 |
| PN-018 | 掷骰局大字是线索内容，赢来的线索也进表，宠物名用变量。差在小字：网页是「谁给的 · 时间」，小程序是「来源 · 线索名」或「宠物名 · 开局/路上」，没有时间。旧站大字是线索名、小字是内容。 |

## 待定（要组长定）

| 编号 | 情况 |
|---|---|
| PN-017 | 掷骰局「本局线索」里没有做完的站（网页是大字答案、小字站名）。这是有意改的（三栏各放各的，tests/playrun/m7-f/panel-items.test.js 的 PN-017 用例锁住，提交 923f2b6b9），但没查到业主或总负责的依据，交组长定。旧站仍列站：大字是作者写的过关文字或「已完成」，不是玩家答案。 |
| PN-032 | 纪念卡已按业主 Q111c 撤出游玩页（tests/unit/play-finale-single-card.test.js:16），卡上的按钮跟着没了；proto-sheets 的「这一趟」recapView 写好了，但全仓没有 openPSheet('recap')、也没有页面接 recap-host。完成面板只有 排行榜/评价/分享卡。要不要在完成面板给入口，请组长定。昨晚标一致，实际玩家点不到。 掷骰局护照上的「这一趟的记录」走的也是完成面板（dice-run.js _diceFinish → openFinish），不是这张结算单。 |

另外 L2-104 / L5-202（掷骰局标题不写主题名、「故事」钮换成书图标）、PN-002 / 003 / 008 / 013 / 014 / 017 相关的几处改动，有提交或测试，但仓库里没查到业主原话，也请组长过一眼。

## 表外多查的四样

### 声音
- 掷骰自己的文件（`pages/playrun/`、`subpackagePass/run*`、`pages/play/utils/dice-*`、`dice-*.wxml`）里**没有** `innerAudioContext`、`createWebAudioContext`。
- 掷骰主题用的是同一个故事页，作者配了音频时它照样会放：`pages/play/index.js:2070`（章节音频）、`2610`（NPC 语音）、`4532`（主题配乐）、`4566`（预载，音量 0）、`4596`（站点配乐）、`9460`（音乐角）、`10575`（旁白）；`pages/play/utils/cast-play.js:501`；`pages/play/utils/story-narration.js:20,41`；`pages/play/components/advanced-game/index.js:729`；`pages/playkit/components/playkit-mixer/index.js:148`；`pages/playkit/components/walk-player/index.js:88`。没看到按掷骰关掉的判断（只搜了关键字，没实跑）。

### 顶栏图标（四套外观）
| 图标 | 路径与尺寸 | 结果 |
|---|---|---|
| 背包 | `bff630844` 上是 `bag.webp`，提交 `7bd7e2f46` 写明「手机上画不出」，已换成 `/pages/play/images/dice/bag.png`，文件在，内联 64rpx | 新头四套无头画面都画出来了。换 png 后手机没验 |
| 更多 | Skyline 用 `playrun/story/icons.js` 上好色的 SVG，38rpx；其余用 `cy-icon` | 四套无头画面都画出来了。手机没验 |
| 宠物头像 | 不是 `image`，是带网络背景图的 `view`（`dice-pet.js` faceStyle），81rpx 圆钮 | 无头画面里**只有米色底、没有脸**：本机网络不许访问图床。图地址和裁脸位置**没验到**；真机上图加载失败也会是这个样子，没有别的兜底 |

### 罗盘三个样子
- `pages/play/index.wxml` 挂 `story-next`（`#diceNav`），由 `pages/play/utils/dice-next.js` 控制，`dice-run.js` 创建。顶栏小圆、展开的卡、落进正文的卡是同一个节点。
- 提交 `49f7076d6`、`327eed4d5` 改了罗盘卡的走法（样式过渡长成卡，落好换正文里另放的一张）。新头 `6e27ead94` 上 `tests/playrun/compass/` 四个测试文件 47 条全过；无头出图四套都跑了，390 宽看过小圆、展开、落进正文，三个样子都画得出来。过渡动画本身没看。
- 代码注释说照网页的 `next.js`、`next.css`，这两个文件在 `origin/proto/dice-run` 上**没查到**，所以数值没和网页对。手机没验。

### 票夹三张卡
- 任务书没说「三张卡」指什么。这里按票夹卡带最多同时画的三张（上一张、当前、下一张）核；如果指别的，就是没核到。
- 接线：`subpackageMember/signup/index.wxml` 按 `deck.wxs` 的 `role()` 只画这三张，WebGL 可用时换成 `glass-deck.js` 画布；掷骰护照回票夹经 `playrun/story/wallet.js` 交给票夹的 `takeHand()`。
- `tests/unit/playrun-wallet.test.js` 14 条、`signup-glass-deck-1213.test.js` 15 条全过。画面没跑，手机没验。

### 宠物模式顶栏的背包和书
- `pages/play/index.wxml` include `dice-top.wxml`；两颗都走 `onDicePet`：背包开 `openThemeBackpack`，书回到故事。新头上图是 `bag.png`、`book.png`（原 webp 手机上画不出，已删），文件都在，内联 64rpx。
- 新头上 `tests/playrun/m7-k/bar.test.js` 6 条全过。宠物模式的画面没跑，手机没验。字色问题见 L5-207。

## 全表

| 编号 | 标记 | 依据 |
|---|---|---|
| L1-070 | 有代码手机没验 | chengyinhub-xcx/pages/playrun/components/run-open/engine/flow.js:110-125；engine/handoff.js:5,31。接线：pages/play/index.wxml（dice-stage 里的 run-stage）→ run-stage/index.wxml 引 run-open → flow.js bag()。按钮字「收进背包」；掉落 FALL=300 毫秒，位移 u²×330、旋转 -1.2-9u²、缩放 1-0.45u²，与网页 open.js:25 一致；震动走 clue=medium（haptic.js:33，注释 14～22，网页 14）。手机没验：震感和掉落画面。 |
| L2-008 | 有代码手机没验 | chengyinhub-xcx/pages/play/utils/dice-bar.js:5-22,73-93。接线：dice-run.js → _diceHead.view → dice-bar；index.wxml:239 .dice-shade。最深 0.6、步长 0.02、对比 4.8、96→190 像素，与网页 stage.js/stage.css 一致；只在开局/分点/掷骰时压。手机没验：离屏画布量背景色后的实际深浅。 |
| L2-011 | 有差别 | chengyinhub-xcx/pages/playrun/story/page-edges.js:6,13-24；playrun/story/look.js:38-40；playrun/components/story-veil/。接线：dice-run.js createLook → look.js 量控件 → dice.edge → index.wxml .chfull is-edge / story-veil。两端现量、渐隐 34 像素一致。差别：页面是 Skyline，小程序是盖一条同色底分 8 级变淡（不是网页的正文遮罩），雨丝、红格线在那两条里看不到，城市是纯色（依据 tests/playrun/m7-s/COMPARE.md:21）。只限掷骰主题。未真机。 |
| L2-025 | 有代码手机没验 | chengyinhub-xcx/pages/playrun/components/story-side/index.js:42；playrun/core/haptic.js:59；playrun/components/panel-items/index.js:47。接线：index.wxml:357 story-side。做完后 gift 那一句显示、线索进背包线索页（run.side.gift）；震动 cheer（注释 [20,40,60]）一致；+2 加成由服务器 bonus 给（contract/dice-run/README.md:92）。手机没验：震动。 |
| L2-082 | 有差别 | chengyinhub-xcx/pages/play/index.wxml:161（顶栏）；playrun/story/host.js:32；run-stage/engine/view.js:141-149。读代码，没出图。结局时正文收起（VEIL 含 ending）、角落宠物不挂，和网页一致；但顶栏的显隐只看 dice.hud（开局/掷骰/球）和 dice.fold，结局这一屏没有任何条件把顶栏和返回钮藏掉，而 story-ending 是透明底盖层。网页 echo.js:91/echo.css:32 写那句话时顶栏、罗盘、宠物全收。story-ending/HOOK.md:20 也写明「要页面做」。 |
| L2-104 | 有差别 | chengyinhub-xcx/pages/play/index.wxml:187。返回钮和章名在。掷骰主题标题只写章名（dice.on 分支只出 chapter.name），网页是「主题名 · 章名」。提交 6f4f01e8c 有意改成「标题只写章名」（tests/unit/play-topbar.test.js:87 钉着），提交里没写是业主定的，请组长确认。 |
| L2-105 | 有代码手机没验 | chengyinhub-xcx/pages/play/index.wxml:171-186；play/utils/play-topbar.js:58-61；play/utils/flow-walk.js:39,64。接线：index.wxml bindtap=onNavTap：罗盘→雷达→openStoryMap（整条路线，注释写业主 1224）。读数：网页 >20 米写「N 米」、否则「到了」；小程序 50 米内「到了」（arrival-radius.js:15，按 docs/contracts/arrival-policy.v2.json 的提示半径），≥1000 米写「公里」。手机没验：指针、定位、雷达。 |
| L2-106 | 一致 | chengyinhub-xcx/pages/play/index.wxml:189 起（.theme-gpill）；play-stage.wxss:161-162。总数>0 时出「已走/总数」和底下进度条 scaleX，与网页 base.html:4759 一致（index.wxml 顶栏直接引用）。 |
| L2-107 | 有差别 | chengyinhub-xcx/pages/play/index.wxml（chh__k，约 254 行）、1935（plim.no）。正常章一致：「第一章 · 主题名」加章名。差别只在结局页头：小程序 idxLabel「结局」后照样接「 · 主题名」，网页只写「结局」。读代码，没出图。 |
| L2-108 | 有代码手机没验 | chengyinhub-xcx/pages/play/index.js:4136-4230；play/utils/play-look.js:483-486。接线：index.js chEnter hold→arm→on→go，index.wxml .chfull 按它分段放出；点一下 _releaseChapterEntrance 跳过。等字时长 300+min(900, 纸本 46/城市 35 毫秒每字)。放开后 1.3 秒收尾（网页 1.1 秒），表内写明时长按小程序。手机没验：动效。 |
| L2-109 | 有差别 | chengyinhub-xcx/pages/play/utils/play-look.js:35-44,189-227。接线：index.js 混入 playLook，_textFx 给 chapterParas。四种对上：星尘 gather、纸本/城市逐字 type、末世 mist；时长按表。差别：为了真机性能，每章第 4 段起超 120 字或逐字总量超 400 字的段改整段浮现（rise），网页每段都按主题显字。动效手机没验。 |
| L2-110 | 有代码手机没验 | chengyinhub-xcx/pages/play/index.wxml:1923-1925；play/utils/play-look.js:298-345；playrun/story/reading.js:187。接线：index.js onStoryTap → openHeroPic → heroBox；从原位长大弹簧 230/20（Skyline 走 reading.js _heroGrow），关 320 毫秒，长按可存图。一致于网页 lightbox。手机没验：长大动画。 |
| L2-111 | 有代码手机没验 | chengyinhub-xcx/pages/playrun/story/reading.js:16,143-175；play/index.js:4650。接线：旁白 onPlay → _narrFollow → _readTo，滚到屏高 0.38（同网页）；正念段加 is-reading；多一条：手刚滑过 3 秒内不抢。只在掷骰主题挂上（reading.into）。手机没验：真出声时跟读。 |
| L2-112 | 有代码手机没验 | chengyinhub-xcx/pages/playrun/story/hand.js:5-28；playrun/story/host.js:183-192；play/utils/dice-run.js:464-471。接线：index.wxml .chfull bindtouchstart/end=onDicePet → host.hand；总控层 onDiceHand。横滑>70 像素且为竖向 1.5 倍，左滑进宠物、右滑回故事，一致；屏边 32 像素内起手不接。tests/playrun/m7-u 9 条通过。表里「没做」已过时。手机没验：和滚动抢不抢手势。 |
| L2-114 | 业主后来改了/不做 | 任务书 check-27-base-task.md「L2-114 纸本红印」一行。业主意见整套删掉（任务书写明）。 |
| L2-116 | 一致 | chengyinhub-xcx/pages/play/index.wxml:246 起（ch-route）；play/index.wxss:2129-2132；play/utils/flow-walk.js:109-134。「本章要走 N 站 · 约 M 分钟」+站名列表，跟在第一段后，当前站实色圆、做完打钩，与网页一致。分钟是按路线距离估的，网页是各站 min 相加。 |
| L5-051 | 有差别 | chengyinhub-xcx/pages/play/index.wxml 顶栏背包 .pbag-n；play/dice-top.wxml。数字=背包物品+线索（圣诞另加 carolBag），0 不显示。网页是线索+照片+背包东西：小程序不数照片；路上捡的零件不进服务器背包也不加（tests/playrun/m7-k/COMPARE.md:26 同结论）。 |
| L5-202 | 有差别 | chengyinhub-xcx/pages/play/dice-top.wxml（dice.bar 那一段）；play/utils/dice-pet.js:183-190。接线：index.wxml include dice-top.wxml。宠物模式顶栏现在有返回（.rd-back）、宠物名标题（用所选宠物名）、罗盘、进度、背包、回故事、设置。差别：回故事后标题只有章名没有主题名（同 L2-104）；网页的「故事」文字钮换成书图标（提交 3ceff3e1f，仓库里没查到业主依据）。没出图，手机没验。 |
| L5-207 | 有差别 | chengyinhub-xcx/pages/play/utils/dice-pet.js:186；playrun/components/run-pet-mode/ink.js:9-10；play/utils/dice-bar.js:61。顶栏字色按主题取（与网页默认地面=主题一致），状态栏由 _syncStatusBar 按外观定。差别（读代码，没出图）：dice-pet 调 K.ink.ink(look) 没传配色 pal，纸本默认色（深底场景）顶栏拿到的是深色字 #2A1E12，而 ink.js 对这一色本来备了浅色 NIGHT；宠物模式内部传了 pal、顶栏没传，标题可能看不清。建议出图确认。 |
| L5-300 | 业主后来改了/不做 | 任务书表内 L5-300 备注。表里备注写明「归 App」，小程序不做。 |
| L5-618 | 没做 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js（take/partArt）；play/utils/dice-pet.js take()。接线查过：take 发 pet.take，只到页面（flow.js TO_PAGE），dice-pet 记内存 got 并弹「获得」，不进服务器背包；背包行只来自 run.items（panel-items/index.js）。 6 格上限已有（CAP=6）。「聊天给的东西进背包」没核到。 |
| L5-619 | 没做 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js（take/partArt）；play/utils/dice-pet.js take()。接线查过：take 发 pet.take，只到页面（flow.js TO_PAGE），dice-pet 记内存 got 并弹「获得」，不进服务器背包；背包行只来自 run.items（panel-items/index.js）。 |
| L5-620 | 没做 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js（take/partArt）；play/utils/dice-pet.js take()。接线查过：take 发 pet.take，只到页面（flow.js TO_PAGE），dice-pet 记内存 got 并弹「获得」，不进服务器背包；背包行只来自 run.items（panel-items/index.js）。 |
| L5-621 | 没做 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js（take/partArt）；play/utils/dice-pet.js take()。接线查过：take 发 pet.take，只到页面（flow.js TO_PAGE），dice-pet 记内存 got 并弹「获得」，不进服务器背包；背包行只来自 run.items（panel-items/index.js）。 普通道具的待领取有，零件没有。 |
| L5-622 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-empty__b）。掷骰局空背包写「还没有」、不带第二行；网页写「背包还是空的」带一行说明。仓库里没查到业主依据。 |
| L5-623 | 一致 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.wxml:23；index.js:7,339-342。饼干只在宠物模式托盘上显示数字（起始 3），不进 run.items、不占格。 |
| L5-624 | 一致 | chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js:339-345。喂食只减饼干、做动作和震动，不发任何改数值的请求。 |
| PN-001 | 有代码手机没验 | pages/play/index.wxml:207（openThemeBackpack）；pages/play/theme-backpack.wxml:5；chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（proto-sheet #pbSheet）。接线：pages/play/index.wxml 第 4 行 include theme-backpack.wxml → proto-bag（#tb-sheet）；index.js:435 引 utils/theme-backpack.js。底部卡、遮罩 rgba(0,0,0,.45) 0.35 秒、右上关闭都在，收起后 380 毫秒卸下。从按钮长出来靠按下时记的位置和 morph.wxs，只能真机看。掷骰局顶栏按钮换成 bag.webp 图，没有 .ptb-bag 类，锚点兜底选择器找不到，靠按下记录起点。 |
| PN-002 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.js statModel/_statArt；pages/playrun/components/panel-items/stat.js；pages/playrun/core/hp.js。掷骰局数据：utils/dice-run.js 的 _bagLive → playrun/story/bag.js → components/panel-items/index.js。昨晚说的读错数已改：掷骰局读 run.stat / run.caps；点三格走 bind:stats=openCharOverlay。图标色 #FF453A / #FFD60A / #34C759、低于四分之一变红都对上（掷骰局图标换成分点那屏的材质）。差在字：网页「生命值 / 幸运值」，小程序掷骰局没起名字时是「HP / 幸运」（docs/delivery/dice-run/hp-patch.md 有记录，没查到业主原话）。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-003 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-sr / pb-sr--in）；chengyinhub-xcx/pages/playkit/components/proto-bag/stamps.js:63-87；stamps.wxml。接线：pages/play/index.wxml 第 4 行 include theme-backpack.wxml → proto-bag（#tb-sheet）；index.js:435 引 utils/theme-backpack.js。四套样子和「得到数 / 总站数」都有。掷骰局位置和空态不同：网页这一行在读数卡下、页签上，一枚没有也显示「0 / N」和一句话；小程序掷骰局挪进「物品」页下方，0 枚整行不显示。没开掷骰的主题位置和网页一样。改动有测试 PN-017 固定，没查到业主原话。 |
| PN-004 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.js issueCollectible/_flyToBag（约 215-265 行）；pages/play/index.js:6810、8151（issueThemeCollectible）；pages/play/index.wxml:207。接线：页面 issueThemeCollectible → utils/theme-backpack.js:394 → proto-bag.issueCollectible。时间：落下 32+520 毫秒盖印，再 1430 毫秒缩走（合计约 1982，网页 520 盖印、1950 缩走）。差：掷骰局顶栏背包是 image.dice-ic，没有 .ptb-bag，_flyToBag 找不到目标，走兜底 go(0,-480)，往正上方飞而不是缩进背包按钮（读代码得出，没在真机看）。另外网页过站后先等 1300 毫秒才发、缩进后按钮弹一下，小程序这两处没看到。 |
| PN-005 | 有代码手机没验 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-tabs/pb-ind/pb-body）；index.wxss:85-97；pages/play/utils/theme-backpack.js:400-403。接线：pages/play/index.wxml 第 4 行 include theme-backpack.wxml → proto-bag（#tb-sheet）；index.js:435 引 utils/theme-backpack.js。三页签「物品/线索/任务」；选中块 0.5 秒 cubic-bezier(.45,0,.2,1)、内容横移 26px（50rpx）0.42 秒，和网页最终值一致。卡高跟着滑靠 morph.wxs，只能真机看。 |
| PN-006 | 一致 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-cap/pb-pips/pb-grid）；index.wxss:100-105；panel-items/index.js CAP=6。「已用 x / 6 格」、小点、三列方格，间距 10px=19rpx、圆角 18px=35rpx。主题自己另配了背包容量时，掷骰局格数是 6 加上主题的格数。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-007 | 一致 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（待领取 pb-row）；panel-items/index.js itemAct；pages/play/utils/theme-backpack.js _bagItem、:459。掷骰局数据：utils/dice-run.js 的 _bagLive → playrun/story/bag.js → components/panel-items/index.js。掷骰局行里写效果（如「体力 +2」），按钮「装进背包」，满了点按钮弹「背包满了，先用掉或丢掉一件」，昨晚两处差别已改。动作经 onDiceAct → story/host.js:170 → 服务器。没开掷骰的主题仍是「×n · 占 n 格」加按钮变灰。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-008 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-empty）。网页两行：「背包还是空的」加一句说明。掷骰局小程序只有「还没有」一行，说明那行 wx:if="{{!dice}}" 不显示；没开掷骰的主题两行都有。是提交 923f2b6b9 改的，没查到业主原话，交组长确认。 |
| PN-009 | 有代码手机没验 | chengyinhub-xcx/pages/play/utils/item-art.js；panel-items/index.js（image: i.img，art: itemArtFor）；chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-art）。五件按名字认图（cake/tea/charm/plaster/ticket.png），服务器带 img 时用 img。网页是现场画三维，小程序是静态图。线上图本次访问被网络策略拦下（403），没打开，能不能显示要联网/真机看。 |
| PN-010 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-det）；panel-items/index.js TIP（第 6 行附近）。图、名字、效果/占格 1/来自（空则「路上」）、丢弃、使用或收着、返回背包都有。差：网页五件都有一句话，小程序 TIP 只有凉茶、创可贴两句（和网页原文一致），桂花糕、护身符、旧车票没有这一句（公开仓网页里这三句是占位字，原文没法对）。 |
| PN-011 | 一致 | chengyinhub-system/src/main/java/com/chengyinhub/business/service/support/DiceRunExtras.java:30-45、116-121；panel-items/index.js；theme-backpack.js _showGains。掷骰局数据：utils/dice-run.js 的 _bagLive → playrun/story/bag.js → components/panel-items/index.js。昨晚「接口里没有道具」已过时：服务器按站号轮发 桂花糕→护身符→旧车票→创可贴→凉茶，一次答对（没答错过）才送，和网页顺序一致；小程序列进背包并弹「获得」。后端多一个可按站限定 itemStops 的配置，不配就每站都送。只读代码和前端测试，后端测试没跑、线上是否已部署没查。 |
| PN-012 | 一致 | DiceRunExtras.java:30-45、265-290；panel-items/index.js itemAct；theme-backpack.js _bagItem。数值：桂花糕体力+2、凉茶体力+3、护身符幸运+1、创可贴 HP+1、旧车票不能用；上限体力 10、其余 5；满了提示「{名字}已经是满的」。使用经服务器改 run.stat。后端测试没跑。 |
| PN-013 | 有差别 | pages/play/theme-backpack.wxml（slot=clues）；panel-items/index.js bag() 的 clues。版式两列卡片在。差：网页把拍过的照片和线索一起列；掷骰局小程序只列故事给的线索，照片和配图不进（测试「PN-013」明确这样写，提交 923f2b6b9），空态是「还没有」不是「还没有线索」加说明。没查到业主原话，交组长。没开掷骰的主题空态文字仍写「拍下的照片…会收在这里」。 |
| PN-014 | 有差别 | panel-items/index.js bag() 的 taskRows/ORDER；chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-task）。这一章每站一行有了（昨晚没有）：✓ 已完成 / 正在前往 / 还没到，并加接了的支线。差：网页按站序、完成行带玩家答案；小程序按 正在→没到→做完 排序，完成只写「已完成」（跳过写「已跳过」），不带答案。提交 923f2b6b9 和测试如此，没查到业主原话，交组长。跑过单份测试 tests/playrun/m7-f/panel-items.test.js（22 过 0 败）。 |
| PN-015 | 有差别 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml（pb-heal）；panel-items/index.js healRow；theme-backpack.js _openBagHeal；story/host.js:171；run-stage/engine/flow.js:344。表里要求的「掷骰局直接进恢复球」已做到，旧的挑战/微信运动那套在掷骰局里关掉。差在位置和字：网页在「任务」页末一行「归零挑战 / 生命值为 0，先休息一下 / 休息」；小程序放在三格读数下面，写「HP归零类标题 / 先恢复一下 / 恢复」。 |
| PN-016 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:58 openClueDrawer → pages/play/index.js:3961-3968 → utils/evidence-cards.js clueRows → play-help.wxml:36 list-sheet（index.wxml include play-tools / play-help）。眉标「本局线索」、标题「你已经知道的」、底部卡都对。空状态：掷骰局写「还没有」，旧站写「完成站点后，答案和选择会记在这里。」；公开版网页这句是占位字，没法逐字对。 |
| PN-017 | 待定 | chengyinhub-xcx/pages/play/play-tools.wxml:58 openClueDrawer → pages/play/index.js:3961-3968 → utils/evidence-cards.js clueRows → play-help.wxml:36 list-sheet（index.wxml include play-tools / play-help）；掷骰局行来自 pages/playrun/components/panel-items/index.js clueRows。掷骰局「本局线索」里没有做完的站（网页是大字答案、小字站名）。这是有意改的（三栏各放各的，tests/playrun/m7-f/panel-items.test.js 的 PN-017 用例锁住，提交 923f2b6b9），但没查到业主或总负责的依据，交组长定。旧站仍列站：大字是作者写的过关文字或「已完成」，不是玩家答案。 |
| PN-018 | 有差别 | chengyinhub-xcx/pages/play/play-tools.wxml:58 openClueDrawer → pages/play/index.js:3961-3968 → utils/evidence-cards.js clueRows → play-help.wxml:36 list-sheet（index.wxml include play-tools / play-help）；掷骰局行来自 pages/playrun/components/panel-items/index.js clueRows。掷骰局大字是线索内容，赢来的线索也进表，宠物名用变量。差在小字：网页是「谁给的 · 时间」，小程序是「来源 · 线索名」或「宠物名 · 开局/路上」，没有时间。旧站大字是线索名、小字是内容。 |
| PN-019 | 有代码手机没验 | chengyinhub-xcx/pages/play/play-tools.wxml:62 openEvidenceCards → utils/evidence-cards.js:29-30 → play-help.wxml:38 list-sheet（components/list-sheet）；掷骰局照片来自 panel-items photos；components/list-sheet/index.wxss:12-14,39-40。掷骰局为三列照片格，圆角 31rpx、留边 12rpx（原型 16px/6px）。照片实际画得出要真机看。旧站仍是过关文字一行行。另：index.js:5728 重建章节时 evidenceCount 仍按过关文字数，掷骰局工具行的「N 张」可能短暂不对（读代码推断，没跑）。 |
| PN-020 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:62 openEvidenceCards → utils/evidence-cards.js:29-30 → play-help.wxml:38 list-sheet（components/list-sheet）。掷骰局 0 张也出这一行（bagRunOn），空状态「打卡站拍的照片会变成证据卡。」。旧站 0 张时仍不出这一行。 |
| PN-021 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:56 openPSheet(hints) → play-topbar.wxml:27 proto-sheets → proto-sheets/build.js hintsView。「提示 · 站名」「已看过的提示 / 这一站还没用提示」一字不差。空状态小字公开版网页是占位，没法对。掷骰七种新题的提示是否都进这张表：没核到。 |
| PN-022 | 业主后来改了/不做 | chengyinhub-xcx/pages/play/play-help.wxml:6-15（index.wxml:1640 那一行 include）。逐条解锁、价格都有。「已解锁」是灰字不变绿（网页 #34C759，play-help.wxss 没有这条色）。依据：表备注「只在旧站出现，保持小程序现在的样子」。 |
| PN-023 | 业主后来改了/不做 | —。没有「用 1 点幸运值」按钮。依据：表备注「12-23 总负责定：旧站保持现在的样子，不加花幸运按钮」。 |
| PN-024 | 一致 | chengyinhub-xcx/pages/play/utils/play-help-panel.js:76,146-151,308 → play-help.wxml:14；文字在 pages/playrun/components/panel-run/index.js pay。昨晚标没做，现已接上：服务器标 DICE 免费的那一层，按钮写「<宠物名>换来的，免费」，点了直接用。跑了 tests/playrun/m7-g/panels.test.js 通过。真机没看。 |
| PN-025 | 一致 | chengyinhub-xcx/pages/play/play-help.wxml 的 hl__orb（tapHintChargeOrb）。充能球在，点满解锁；次数以服务器下发的 target 为准。只在旧站出现。 |
| PN-026 | 业主后来改了/不做 | play-help.wxml「分数明细」。没有常显的「这一站现在能拿 N 分」，只有点开的分数明细。依据：表备注「只在旧站出现；旧站保持现在的样子」。 |
| PN-027 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:63 openJourneyRewards → play-topbar.wxml:27 proto-sheets(rewards) → build.js rewardsView。✓/序号、站名、已得/未到一致，另多一种「已领」。 |
| PN-028 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:53 openPSheet(record) → proto-sheets → build.js recordView + panel-run record。掷骰局站数、一次答对、答错次数改读服务器 run.tally，四行文字与网页一致；测试通过。旧站仍记在页面里，重进归零。 |
| PN-029 | 一致 | proto-sheets/index.js _reward、index.wxss:88-99；play-topbar.wxml:27。右 23rpx / 顶 285rpx（原型 12px/148px），从右滑入停 2.6 秒；背包满了写「背包满了，先放在待领取」。位置是否压顶栏要真机看。 |
| PN-030 | 有代码手机没验 | proto-sheets/index.js _reward → utils/item-art.js itemArtFor。掷骰局左边改成这件东西的图（已跑 itemArtFor，五件「获得 X」都认得出）；取不到退回第一个字。图地址没打开过，真机看是否出图。旧站仍是首字。 |
| PN-031 | 一致 | chengyinhub-xcx/pages/play/utils/theme-backpack.js:184-194,281,768-774。掷骰局一件件排队提示（间隔 3.2 秒，上一张停 2.6 秒）。旧站只提示第一件。 |
| PN-032 | 待定 | pages/playkit/components/chapter-flip/index.wxml:158（finale 模式，页面不用）。纪念卡已按业主 Q111c 撤出游玩页（tests/unit/play-finale-single-card.test.js:16），卡上的按钮跟着没了；proto-sheets 的「这一趟」recapView 写好了，但全仓没有 openPSheet('recap')、也没有页面接 recap-host。完成面板只有 排行榜/评价/分享卡。要不要在完成面板给入口，请组长定。昨晚标一致，实际玩家点不到。 掷骰局护照上的「这一趟的记录」走的也是完成面板（dice-run.js _diceFinish → openFinish），不是这张结算单。 |
| PN-033 | 没做 | proto-sheets/build.js recapView（没接上）。完成面板只有「解谜分」数字，没有分数条。入口缺失见 PN-032。 |
| PN-034 | 没做 | proto-sheets/build.js recapView（没接上）。完成面板有点亮站点/用时/距离/解谜分，没有「一次答对」这一套四格。入口缺失见 PN-032。 |
| PN-035 | 没做 | proto-sheets/build.js recapView（没接上）。run-trio 只被 proto-sheets 的 recap 引用，等于没接上。入口缺失见 PN-032。 |
| PN-036 | 没做 | proto-sheets/build.js recapView（没接上）。完成面板只在有故事结局数据时另有结局块，不是这张结算单。入口缺失见 PN-032。 |
| PN-037 | 没做 | proto-sheets/build.js recapView（没接上）。只有人物线主题完成面板另有自己的「他们怎么看你」，四档评语看不到。入口缺失见 PN-032。 |
| PN-038 | 没做 | proto-sheets/build.js recapView（没接上）。完成面板的「成就」是服务器勋章和成就行，不含这几条。入口缺失见 PN-032。 |
| PN-039 | 没做 | proto-sheets/build.js recapView（没接上）。完成面板没有这一排。入口缺失见 PN-032。 |
| PN-040 | 一致 | chengyinhub-xcx/pages/play/play-overlays.wxml:6-18 ccp；utils/play-hud-overlays.js diceCharView。雷达、三条、三格数字都在，掷骰局读 run.stat（分点以前不出数）。m7-g 测试通过。 |
| PN-041 | 一致 | chengyinhub-xcx/pages/play/utils/play-hud-overlays.js:98-108；panel-run/index.js char。掷骰局取服务器 run.log 前四条，没有记录时给一句规则。旧站仍是那句规则。条目文字由服务器给，没核措辞。 |
| PN-042 | 业主后来改了/不做 | components/tools-sheet → openPSheet(settings) → proto-sheets；build.js settingsView。三个开关：动态效果、大字号、音频（旁白、音乐和音效）。依据：业主 12-13 定合成一个「音频」，总负责 12-23 确认（表备注）。 |
| PN-043 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml:55 openCastBill → cast-play.wxml:19 list-sheet。角色一行一位。只有带人物线的主题出这一行。 |
| PN-044 | 一致 | chengyinhub-xcx/pages/play/play-tools.wxml + components/tools-sheet（index.wxml include play-tools）。提示、本局线索、证据卡、各站奖励、记录、背包与任务、暂停、切换章节、旅程手记、权益、设置都在；顺序不同、另有组队几行。「回到主题列表」在 tools-sheet 里走 onLeave，只读了 js 没跑画面。顶栏已有背包时不出「背包与任务」行。 |
