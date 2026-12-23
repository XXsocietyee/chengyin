# M7-g 提示、奖励、记录面板 · 分支 `dice/m7-g`
网页出处：`proto/run/src/base.html` 里的 `openTools`、`hintsList`、`rewards`、`record`、`recapSheet`，`run.js` 里包住 `recapSheet` 的那段（三颗骰子），以及生命、体力、幸运的显示（`paintStats`、`ST`、`statAdd`）在哪些面板里出现。
现有小程序：`pages/playkit/components/proto-sheets/`，`pages/play/components/tools-sheet/`、`list-sheet/`、`cy/theme-records/`，`pages/play/utils/theme-rewards.js`、`puzzle-hint-label.js`，`pages/play/recap.js`、`utils/theme-records.js`。**先比，再补，不重做。**
1. 先交差别表 `chengyinhub-xcx/tests/playrun/m7-g/COMPARE.md`，写法同 M7-f，15 分钟内先推。
2. 掷骰带来的新东西放 `components/panel-run/`：宠物小游戏送的提示和幸运（合同的 `run.gifts`，`n=0` 是满了没加上）、这一趟记录里的三颗骰子（用 M7-d 的 `run-card/trio/`，没推之前用替身）、三项数值的变化。写成「把 `run` 变成现有面板认得的行」的纯函数，优先喂给现有面板。
3. 现有文件要改的写进 `HOOK.md`，不自己改；没开掷骰的主题结果逐字不变，用现有测试证明。
4. 分数、奖励、提示次数只显示服务器给的，手机不算。网页里写「示例文字」的地方用现有文案。
5. 体积 ≤ 6 KB。
只能写 `components/panel-run/` 和 `tests/playrun/m7-g/`。

## 改现有文件的规矩（前面写的「不自己改现有文件」作废，以这里为准）
- 可以直接改下面点名的现有文件，别的现有文件不碰。`pages/play/index.*`、`app.json`、`app.js`、各种登记文件只有 base 组改：要改什么写进 `HOOK.md`（文件、行、改成什么）。
- **只有 `run.enabled` 为真时才走新的显示**。没开掷骰的主题，画面、文字、顺序、请求逐字不变：每个改到的函数都要有一条「没有 run」的检查，结果和改之前的快照相等。
- 新代码尽量放 `pages/playrun/`，现有文件里只留最少的接线。改现有文件前先跑它的现有测试，改完再跑，贴真实输出；测试不许删、不许放宽。
- 差别表已经由 audit 组做好，不用再做：`git show origin/dice/story-brief:brief/panels.md`（网页和小程序两边的文件行号都在里面）。你的 `COMPARE.md` 只写自己这些编号：编号、做没做、现在怎样、截图文件名。每条先回原型和现有代码核一遍，audit 只读过代码，写错的地方指出来。
- **这五件后端已经定了要做，界面现在就写**：字段等 `dice/m2-contract` 更新，先用假数据。假字段名只出现在一个文件 `adapt.js` 里，合同到了只改它；PR 里写清「还在用假字段」。数由服务器给，手机不自己算、不拿本机数顶上，服务器没给就不显示。
- 不把分包撑大：`playkit` 已约 1352 KB，和 `playrun` 合计不能过 2 MB；图片不进包。

## 你的条目
可改：`pages/playkit/components/proto-sheets/`、`pages/playkit/components/chapter-flip/`（只动结算单那一段）、`pages/play/play-help.*`、`pages/play/utils/play-help-panel.js`、`pages/play/utils/play-hud-overlays.js`。
按这个顺序：
1. PN-034 至 PN-036、PN-038、PN-039 这一趟结算：掷骰局的通关页改开 `proto-sheets` 里已经写好的 `recapView`，**不做第三张**。补三颗骰子（用 M7-d 的 `run-card/trio/`，没推之前用替身）、本局结局、四格数字、成就小标签、收藏标题带数量。缺数据的格子不编：服务器没给的不显示，列进 PR。
2. PN-024 提示弹窗加「{pet}换来的，免费」按钮：来自 `run.gifts` 里 `k:'hint'` 的那条，点了不扣分；同一条只能用一次，由服务器定。
3. PN-026「这一站现在能拿 N 分」直接看得见，N 用服务器给的。
4. PN-040「我的状态」在掷骰局改读 `run.stat`，用 M7-f 的 `components/panel-items/stat.js`；没推之前自己放一个同名替身，写明等它。
5. PN-030 获得道具的小卡左边用这件东西的图（`pages/play/utils/item-art.js`），取不到图才用第一个字。
6. PN-023 提示弹窗里「用 1 点幸运值」和扣分并排两个按钮，幸运不够时那个按钮不能点。
7. PN-041「我的状态」最近四次变化。
8. PN-028 我的游玩记录：一次答对几题、答错几次读服务器，退出重进不变 0。
