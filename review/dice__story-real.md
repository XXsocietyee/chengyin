分支：dice/story-real　提交：8f19beddc9bf022d92d6b34e128682ebb489c8e3　PR：#623
结论：**改完再合**（第 1～4 条会让玩家卡死；0f1b28537 审过一遍，新提交里这几条都还在，重新跑过）

跑过（逐份 `node <文件>`；整份单子在 0f1b28537 上跑，新提交上重跑了 story-page、m7-i、m7-j、m7-b 组件、m7-c 组件、m7-e、m7-d 卡片和全部 playrun 单测）：
- story-page/page.test 9 条、m7-i/page.test 13 条（新提交上红 1 条，见第 10 条）、m7-j 两份、m7-h 两份、m7-a、m7-b 的 model 和 ink、m7-c 两份、m7-d 的 card 和 die-mini、m7-e、m5-0 四份、playrun 单测里的 api-net / core / fonts / hands / hint / run-api / skins / stage / tools / visit → 全过
- `tests/unit/playrun-feel-names.test.js` → **不过**，见第 8 条
- `tests/playrun/m7-b/component.test.js` → **不过**（14 处），见第 9 条。这两份在 `feat/dice-run` 上也一样不过，不是这个 PR 弄坏的
- 另写了几个小脚本，用 story-page/kit.js 的真页面加假服务器走，结果贴在下面

没跑：真机、开发者工具、画面、整套单测、m5-1～m5-8（题目组件由别人审）。

### 1. [严重] 路上那颗骰子没点就读到下一章，这一局再也到不了结局
- 位置：chengyinhub-xcx/pages/playrun/story/place.js:8-14（`midAt` 只在当前这一章找）；chengyinhub-xcx/pages/play/index.wxml:254（前几章的段落里不放 story-die）；chengyinhub-xcx/pages/play/utils/dice-run.js:103（`_diceHoldFinish` 一直拦通关）
- 触发：走完第 3 站，骰子出来了，不点它，继续走到下一章，一直走完。骰子从画面上消失；往回滑也没有；章末没有结尾骰子；再点、重新打开通关页都没有反应。退出重进一样。
  作者把骰子放在一章的最后一站之后时更容易碰上：点「下一章」或者中途退出重进，骰子就没了。
- 应该：合同第 3 节「走过了还没掷，随时能补，但不掷它就掷不了结尾」；RULES 第 1 节「一定会玩到」。`canRoll === 'mid'` 而这一章找不到位置时，放到现在这一章里（下一站前面，或者章末）。dice/m7-t 的按钮路已经这样做（dice-plain.js 的 `blocks`：`mid < 0 ? nextAt(paras) : mid`），正常这条路没有。
- 证据：
  ```
  走 4 站 章 702 canRoll mid  画面上的骰子 idle
  走 5 站 章 703 canRoll mid  画面上的骰子 没有
  走 8 站 章 704 canRoll mid  路上 没有  结尾 没有  路走完 true  通关页 false
  再点章末、再开通关：一样
  关掉重进：章 701  路上 没有  结尾 没有  通关页 false
  ```
- 把握：跑出来的

### 2. [严重] 骰子分包没下到，玩家卡在第一站
- 位置：chengyinhub-xcx/pages/play/utils/dice-run.js:40（失败就 `_diceOff`，只给一句提示）；同样走 `_diceOff` 的还有 :46（总控 4 秒没挂上，连提示都没有）
- 触发：网络差，分包下载失败。画面退回现有样子，正文能读；但这一局没有掷开局，到第一站时服务器回 `DR_NEED_UPDATE`「这一局要先掷骰子，请更新小程序再继续」。更新也没用，第一站过不去。
- 应该：退回以后这一站、整条路线都要能做完。dice/m7-t 正在做的按钮路就是补这个，#623 合并前要带上它，或者先不对玩家开掷骰。
- 证据：合同第 5 节 `DR_NEED_UPDATE`；后端在 dice/backend-integ 的 TopicRouteRuntimeServiceImpl.java `diceArrival`：没分过点、又没走过别的站，直接抛这个错。现有测试只看了「正文铺出来了」，没有往下走一站。
- 把握：读代码追到的。PR 正文写明 M7-t 还在做

### 3. [严重] 支线的题外壳不认时，整屏锁住，什么都没有
- 位置：chengyinhub-xcx/pages/playrun/components/q-shell/index.js:41-42（认不出就直接返回，不说话）；chengyinhub-xcx/pages/playrun/components/q-shell/contract.js:55（`sideKit` 对 `qa` 不带 `letterPool`）；run-stage/engine/flow.js:198（已经进了 `quiz`，没有超时）
- 触发：支线是选字题，作者没填候选字（`hangman` 没有 `pool`），或者用了后端允许的「选字 = qa 填答案」。玩家点支线：滚动锁住，题不出来，没有返回按钮，也没有提示，只能退出小程序页面。重进后再点还是一样；不点支线能走完。
- 应该：打不开就发 `question-fallback` 或 `question-closed` 退回故事。`sideKit` 把 `letterPool` 带上；后端对没有候选字的支线选字题发布时拦下。
- 证据：换成没有候选字的选字题，等 30 秒：`scene quiz，锁滚动 true，外壳画出来了 false，提示条 null`。后端 DiceRunRules.java 的 `KITS` 里 spell 允许 `hangman` 和 `qa`，没有查候选字。
- 把握：画面锁住是跑出来的；作者能不能发出这样的题是读后端代码追到的

### 4. [严重] 作者选了「换掉结局」时，最后一屏是空的，收不下纪念，整局卡在这里
- 位置：chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js:141（`replace` 时同一个组件从 `solo` 直接换成 `last`）；chengyinhub-xcx/pages/playrun/components/story-ending/index.js:49-57（只换 `part` 不会重新开演，`_flow` 还停在 `gone`）
- 触发：遗憾版写了整段换掉（`ending.replace=true`），玩家在剧情选择里写过话。先还他那句话，那句话让开以后屏幕就空了：故事页收着，最后一屏不出，点、滑都没反应。退出重进能看到最后一屏。
- 应该：合同第 2 节 `replace=true`：字换成 `lines`，接着「收下」。#556（dice/m7-c-r2）已经修了这一条，这里没带上；带上就好。
- 证据：
  ```
  进结局 solo，replace true
  15 秒后 part last  at gone  画出来了 false
  点了、滑了 20 次以后  scene ending  step last
  换成 #556 的 story-ending 再跑：ending/solo → ending/last → card
  ```
- 把握：跑出来的

### 5. [重要] 走完全程、还没掷结尾就退出，重进回到第一章
- 位置：chengyinhub-xcx/pages/play/index.js:5297（掷骰主题走完以后也走 `_openStory`）、:5593（`buildChapter` 固定取第一章）；chengyinhub-xcx/pages/play/utils/dice-cover.js:49（`here` 用页面当前这一章，没用服务器给的 `run.road`）
- 触发：8 站都走完，结尾骰子出来了，退出，再进来点「接着上次」。落在第 1 章，前后几章都没有，结尾骰子接在第 1 章末尾。
- 应该：合同第 2 节，`road.nodeId`、`road.chapterId` 就是「接着上次」要回到的那一站和那一章，走完了是最后那一站。
- 证据：
  ```
  离开前 章 704  road {"now":0,"over":true,"nodeId":"9008","chapterId":"704"}
  点接着上次：章 701  allDone true  end idle  前几章 空
  ```
  走 2、4、5 站时退出重进，章都对。
- 把握：跑出来的

### 6. [重要] 结局正文没拿到就直接跳过，以后也读不到
- 位置：chengyinhub-xcx/pages/play/utils/dice-run.js:106-114（断网和「没有结局章」走同一条路 `end()`）；chengyinhub-xcx/pages/playrun/story/host.js:54（`told` 只给一次）；run-stage/engine/flow.js:47（重进直接到最后一屏）
- 触发：掷完结尾，这时断网。作者写的结局正文一个字都不出，直接到「收下」那一屏。读结局读到一半退出，重进也是直接到最后一屏。
- 应该：合同第 2 节 `replace=false`：原来的结局照讲，后面接 `lines`。没连上要给「再试一次」；重进时原结局还能读到。
- 把握：读代码追到的

### 7. [重要] 纪念卡上没有宠物，翻面、进场也不震
- 位置：chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js:144-157（`card()` 没给 `pet`）；chengyinhub-xcx/pages/playrun/components/run-card/index.js:138、165（`card-in`、`card-flip`、`card-snap` 都不在震动表里）
- 触发：走到纪念卡，选的是哪只宠物都不出现；翻面不震。单测的正则认不出 `_feel(` 这种写法，没报。
- 应该：RULES 第 8 节第 4 条：选中的那只上纪念卡。#552 第二轮有一半（按素材表取图、震动名改对），还没进来；`card()` 另外要给 `pet: { id: run.pet, mood }`。
- 证据：用样例的结局状态跑 `dress`，字段是 `actions,title,dice,serial,date,said,sideSaid,closing`；卡上宠物是空。
- 把握：跑出来的

### 8. [重要] 震动名 `end` 不在表里，单测不过
- 位置：chengyinhub-xcx/pages/playrun/components/q-shell/machine.js:208、chengyinhub-xcx/pages/playrun/components/q-order/model.js:412；表在 pages/playrun/core/haptic.js
- 触发：做完题点「继续」不震；`tests/unit/playrun-feel-names.test.js` 报 `q-order/model.js end`、`q-shell/machine.js end`，跑到它的流水线会红。
- 应该：照结局「收下」那次的改法换成表里的 `press`。
- 把握：跑出来的

### 9. [一般] m7-b 的浏览器测试已经失效
- 位置：chengyinhub-xcx/tests/playrun/m7-b/browser.js:11
- 触发：`skins/index.js` 后来多引了 material、color、die、choice，测试的文件单子没补，14 处全报 `material is not a function`。支线、手写回声这两个组件现在等于没有浏览器测试。
- 应该：把 `skins/` 整个目录放进单子。产品代码没有这个错。
- 把握：跑出来的

### 10. [一般] 新提交把 m7-i 的一条测试弄红了
- 位置：chengyinhub-xcx/tests/playrun/m7-i/page.test.js「别的行不动：index.wxml 行数不变」
- 触发：a0e6c66f4 把总控从文件末尾挪到前面，少了几行，这条测试按死行数比，不过。
- 应该：确认挪动是要的，把测试改成按节点比。画面上没看出错。
- 把握：跑出来的

### 记后补
- 分支路线「接着上次」：dice-cover.js:52 取的是站点列表里这一章最后一个做完的，不是玩家最后走的那一站。换手机、同一章里走的顺序和列表不同时会落错段。用 `run.road.nodeId` 或 `answers` 最后一条就对了。
- 同一个人在另一台手机上往前走过，再回这台：dice-cover.js:53 只要还在同一章，就用本机旧的位置，会落在前面。
- 支线的提示没接：合同有 `side.hints`、`hintLeft`，host.js:87 打开支线题时没带 `hints`、`hintOn`，玩家看不到「提示」。
- 道具、问话：core/contract.js 已经会带 `from`、会发 `ask`，但 run-stage/engine/wire.js:7 的 `item` 没把 `from` 传下去，也没有 `ask` 这一行；背包和问话接上时要补。
- 「更新」按钮（dice-run.js:73）只等系统通知，没有新版本时点了没反应。
- 同屏画布：角落宠物 1 块、得幸运的特效 1 块，手写回声这时临时再开 1 块出图，一瞬间是 3 块。flow 的 `canvas` 只数总控自己的。

### 专门核的几条
| 要核的 | 结果 |
|---|---|
| 没开掷骰的主题 | 没发现变化：不取分包、不发请求、不多字段，`page.test`、`m7-i` 里都有对比，跑过 |
| 新画面起不来能做完 | 不行，见 2、3、4。画布拿不到时骰子、恢复球、结局、纪念卡都有静态样子，能往下走 |
| 普通主题走新题面，旧整屏题面和弹框拿掉 | **这个提交还没做**，在 dice/m7-q；这里主线的题还是旧的 |
| 断网、双击、切后台、重进 | 掷骰、分点、重掷、支线交题都先重读再补，重复点只发一次，没发现多扣；有问题的是 1、5、6 |
| 宠物 | 用玩家选的那只，开局以后以 `run.pet` 为准；故事页接线里没写死名字和图 |
| 离开释放 | `onUnload` 先收总控，钟和监听都停，没发现漏的 |
| 放行名单 | 只有 `skyline-webview-equiv-allow.playrun.json` 删了 38 行，是收紧，没有放宽 |
| 四套主题 × 五种配色 | 外观和配色都往下传了；画面没看 |
| 减弱动态、读屏 | 骰子、支线、下一章、纪念卡都有处理和名字 |

### 上次的问题（0f1b28537 → a0e6c66f4 → 8f19beddc）
- 第 1、3、4、5 条：没改，同样的脚本重跑，结果一样
- 第 2、6、7 条：没改，代码没动
- 第 8、9 条：没改，测试还是红的
新提交里另外看过：队伍轨迹先收再等结尾、定时器清理、按压反馈、列表的 key、普通主题逐步判的请求（step-check，7 条测试过），没有发现会出错的行为。
8f19beddc 只改了 tests/unit/get-auth-matrix-contract.test.js 一份测试（把取结局章的 GET 登记进权限矩阵），产品代码没动，上面的结论不变。
权限矩阵那份测试跑过，55 条全过。
