# M7-f 背包、线索、证据面板 · 分支 `dice/m7-f`
网页出处：`proto/run/src/base.html` 里的 `openTools`、`openBag`、`cluesList`、`evidence`、`cast`、`listSheet`，以及 `run.js` 的 `gotClue`、`itemGive` 和掷骰相关的线索。
现有小程序：`pages/playkit/components/proto-sheets/`、`proto-bag/`，`pages/play/components/tools-sheet/`、`list-sheet/`，`pages/play/theme-backpack.*`、`utils/theme-backpack.js`、`utils/evidence-cards.js`。多数面板早就从同一份原型搬过来了，**先比，再补，不重做**。
1. 先交一张差别表 `chengyinhub-xcx/tests/playrun/m7-f/COMPARE.md`：网页面板里的每一个元素（标题、行、格子、数量、图、空状态、按钮、进出场、读屏）对应现有哪个文件，一致／有差别／没有。15 分钟内先推这张表。audit 组发来的条目我会补进这份任务书，下一轮逐条对。
2. 掷骰带来的新东西才写新代码，放 `components/panel-items/`：开局赢来的线索（`run.clue`）、支线的 `gift`、路上和宠物一起做成的事（`run.deeds`），各自要能在线索或背包里找到，和现有的行同一个样子。写成「把 `run` 变成现有面板认得的行」的纯函数，优先喂给现有面板，不另画一个面板。
3. 现有文件要改的地方不自己改，写进 `HOOK.md`：文件、哪一行、改成什么、为什么。没开掷骰的主题结果必须逐字不变，用现有测试和快照证明。
4. 网页里写「示例文字」的地方，用现有面板里已有的文案，不编新的。
5. 体积 ≤ 6 KB。
只能写 `components/panel-items/` 和 `tests/playrun/m7-f/`。

## 改现有文件的规矩（前面写的「不自己改现有文件」作废，以这里为准）
- 可以直接改下面点名的现有文件，别的现有文件不碰。`pages/play/index.*`、`app.json`、`app.js`、各种登记文件只有 base 组改：要改什么写进 `HOOK.md`（文件、行、改成什么）。
- **只有 `run.enabled` 为真时才走新的显示**。没开掷骰的主题，画面、文字、顺序、请求逐字不变：每个改到的函数都要有一条「没有 run」的检查，结果和改之前的快照相等。
- 新代码尽量放 `pages/playrun/`，现有文件里只留最少的接线。改现有文件前先跑它的现有测试，改完再跑，贴真实输出；测试不许删、不许放宽。
- 差别表已经由 audit 组做好，不用再做：`git show origin/dice/story-brief:brief/panels.md`（网页和小程序两边的文件行号都在里面）。你的 `COMPARE.md` 只写自己这些编号：编号、做没做、现在怎样、截图文件名。每条先回原型和现有代码核一遍，audit 只读过代码，写错的地方指出来。
- **这五件后端已经定了要做，界面现在就写**：字段等 `dice/m2-contract` 更新，先用假数据。假字段名只出现在一个文件 `adapt.js` 里，合同到了只改它；PR 里写清「还在用假字段」。数由服务器给，手机不自己算、不拿本机数顶上，服务器没给就不显示。
- 不把分包撑大：`playkit` 已约 1352 KB，和 `playrun` 合计不能过 2 MB；图片不进包。

## 你的条目
可改：`pages/playkit/components/proto-bag/`、`pages/play/theme-backpack.*`、`pages/play/utils/theme-backpack.js`、`pages/play/utils/evidence-cards.js`、`pages/play/components/list-sheet/`。
按这个顺序：
1. PN-002 背包三格读数改读 `run.stat`；PN-040「我的状态」同样要改读，它在 `play-hud-overlays.js`，由 M7-g 改，你只导出一个共用的取数函数放 `components/panel-items/stat.js`。
2. PN-015 生命归零那一行：掷骰局不再出现挑战／微信运动／等待，换成恢复球的入口。球由 dice 组 M6-a 做，你发 `act`，接口写进 `HOOK.md`。
3. PN-019、PN-020 证据卡：拍过的照片，三列方格；0 张也有入口和空状态。入口那行在 `index.wxml:422`，写进 `HOOK.md`。
4. PN-013 背包线索页放照片；PN-014 任务页列这一章每一站：已完成（带玩家的答案）／正在前往／还没到。
5. PN-017、PN-018 本局线索：做完的站大字是玩家的答案；线索大字是内容，小字是谁给的和时间；`run.clue` 要进这张表，宠物名字用变量。
6. PN-007 待领取那行写效果；满了给那句提示。PN-031 一次来两件，一件件提示。
7. PN-011、PN-012 站上送的道具，和用道具加生命、体力、幸运：一次答对的站送一件，进「待领取」，用了以后三项数值跟着服务器回应变；已经满了提示「已经是满的」。用的动作发 `act`，不在手机上加数。
还没到的站只写「还没到」，不提前露站名以外的任何剧情和答案。
开工提示里写的「1 到 6 条」是旧数，以这里的 7 条为准。
