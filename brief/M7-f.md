# M7-f 背包、线索、证据面板 · 分支 `dice/m7-f`
网页出处：`proto/run/src/base.html` 里的 `openTools`、`openBag`、`cluesList`、`evidence`、`cast`、`listSheet`，以及 `run.js` 的 `gotClue`、`itemGive` 和掷骰相关的线索。
现有小程序：`pages/playkit/components/proto-sheets/`、`proto-bag/`，`pages/play/components/tools-sheet/`、`list-sheet/`，`pages/play/theme-backpack.*`、`utils/theme-backpack.js`、`utils/evidence-cards.js`。多数面板早就从同一份原型搬过来了，**先比，再补，不重做**。
1. 先交一张差别表 `chengyinhub-xcx/tests/playrun/m7-f/COMPARE.md`：网页面板里的每一个元素（标题、行、格子、数量、图、空状态、按钮、进出场、读屏）对应现有哪个文件，一致／有差别／没有。15 分钟内先推这张表。audit 组发来的条目我会补进这份任务书，下一轮逐条对。
2. 掷骰带来的新东西才写新代码，放 `components/panel-items/`：开局赢来的线索（`run.clue`）、支线的 `gift`、路上和宠物一起做成的事（`run.deeds`），各自要能在线索或背包里找到，和现有的行同一个样子。写成「把 `run` 变成现有面板认得的行」的纯函数，优先喂给现有面板，不另画一个面板。
3. 现有文件要改的地方不自己改，写进 `HOOK.md`：文件、哪一行、改成什么、为什么。没开掷骰的主题结果必须逐字不变，用现有测试和快照证明。
4. 网页里写「示例文字」的地方，用现有面板里已有的文案，不编新的。
5. 体积 ≤ 6 KB。
只能写 `components/panel-items/` 和 `tests/playrun/m7-f/`。
