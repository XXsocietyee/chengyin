# link：写了没接上的（8 条）

先读 `common.md` 全文。你的支：`dice/w100-link`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：pages/play/utils/dice-pet.js、新建 pages/play/utils/dice-mode.js（页面这头的接线写进来，dice-pet.js 里只加一两行引它）、components/run-stage/index.*、engine/{chat,view,wire}.js、components/run-pet-mode/{ai,chat,asks}.js 和它的 index.* 里到终点、聊天那几段。别的文件要动，写进交付单的「要别人接的」，不自己动。

朗读：进宠物模式停朗读，回听故事那一面 300 毫秒后接着读；把朗读状态作为 `voice`（play / pause / 空）给 run-pet-mode，它发 `voice` 事件（detail.do = stop / resume / again），页面照做。先做 L5-452、L5-215、L5-044。

## L5-452 小游戏 · 公共 · 回到故事
- 网页：右边主按钮：关掉宠物模式，故事滚到这一站的卡片，350 毫秒后自动打开这一站的题
- 什么时候：结束后；网页源码：proto/run/site/pet.js:143、proto/run/site/pet.js:169
- 小程序上一遍看到的： 「回到故事」只关掉宠物模式（pet-done 只记饼干数），没有滚到这一站、350 毫秒后自动开题；anchor 传出去没人用
- **定了**：回到故事后滚到这一站的卡，350 毫秒后自动打开这一站的题。锚点已经传出来了，页面没接。滚动和开题复用 dice-next.js 现有的入口，不改它；到站记录不许碰。

## L5-215 宠物模式 · 本章走完
- 网页：没有下一站：前面没有东西、没有零件，只有它；到「终点」时说一句、欢呼 2.8 秒，出「这一章走完了」和「回到故事」，点了滚到最底
- 什么时候：本章做完后进来；网页源码：proto/run/site/pet.js:173、proto/run/site/play3d.js:62
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:90 到终点欢呼 2.8 秒、说一句、出「回到故事」都有；没有「这一章走完了」那行字；点回到故事带了 end 但页面没有接（dice-pet.js page 只存饼干数），不滚到最底
- **定了**：出「这一章走完了」，点回到故事滚到这一章最底。

## L5-044 故事页上的宠物 · 做题时藏起来
- 网页：七种题打开时整个不见、点不到；有结果才回来
- 什么时候：题展开；网页源码：proto/run/src/run.css:25
- 小程序上一遍看到的： 要故事页来接，现在还没有接的代码
- **定了**：七种题打开时宠物要整个不见、点不到，有结果才回来。题打开和收起的消息从 dice-next.js、dice-seat.js 已有的事件或页面数据里接，这两个文件不许改。

## L5-209 宠物模式 · 进来时停住朗读
- 网页：朗读停；回听故事那一面 300 毫秒后接着读
- 什么时候：正在朗读时进来；网页源码：proto/run/site/pet.js:93、proto/run/site/pet.js:157
- 小程序上一遍看到的： 进宠物模式没有任何停朗读、回来续读的代码（清单「先不做」，任务书改动表没列）

## L5-228 宠物说的话 · 聊天里的现成回答 · 让它重讲
- 网页：「好，让它再讲一遍。」
- 什么时候：让它重讲；网页源码：proto/run/site/pet.js:60
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:39 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-229 宠物说的话 · 聊天里的现成回答 · 让它停
- 网页：「好，先不讲。」
- 什么时候：让它停；网页源码：proto/run/site/pet.js:61
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:40 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-230 宠物说的话 · 聊天里的现成回答 · 让它继续
- 网页：「好，接着讲。」
- 什么时候：让它继续；网页源码：proto/run/site/pet.js:62
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:41 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-051 故事页上的宠物 · 顶栏背包数字
- 网页：线索＋照片＋背包里的东西，0 就不显示
- 什么时候：东西变化时；网页源码：proto/run/site/pet.js:181、proto/run/site/pet.js:121
- 小程序上一遍看到的：chengyinhub-xcx/pages/play/index.wxml 顶栏背包 .pbag-n；play/dice-top.wxml 数字=背包物品+线索（圣诞另加 carolBag），0 不显示。网页是线索+照片+背包东西：小程序不数照片；路上捡的零件不进服务器背包也不加（tests/playrun/m7-k/COMPARE.md:26 同结论）。
- **定了**：数字＝线索＋照片＋背包里的东西，路上捡的零件也算，0 不显示。只在掷骰主题里这么算，圣诞颂歌不变。
