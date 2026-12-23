# M7-g 提示、奖励、记录面板 · 分支 `dice/m7-g`
网页出处：`proto/run/src/base.html` 里的 `openTools`、`hintsList`、`rewards`、`record`、`recapSheet`，`run.js` 里包住 `recapSheet` 的那段（三颗骰子），以及生命、体力、幸运的显示（`paintStats`、`ST`、`statAdd`）在哪些面板里出现。
现有小程序：`pages/playkit/components/proto-sheets/`，`pages/play/components/tools-sheet/`、`list-sheet/`、`cy/theme-records/`，`pages/play/utils/theme-rewards.js`、`puzzle-hint-label.js`，`pages/play/recap.js`、`utils/theme-records.js`。**先比，再补，不重做。**
1. 先交差别表 `chengyinhub-xcx/tests/playrun/m7-g/COMPARE.md`，写法同 M7-f，15 分钟内先推。
2. 掷骰带来的新东西放 `components/panel-run/`：宠物小游戏送的提示和幸运（合同的 `run.gifts`，`n=0` 是满了没加上）、这一趟记录里的三颗骰子（用 M7-d 的 `run-card/trio/`，没推之前用替身）、三项数值的变化。写成「把 `run` 变成现有面板认得的行」的纯函数，优先喂给现有面板。
3. 现有文件要改的写进 `HOOK.md`，不自己改；没开掷骰的主题结果逐字不变，用现有测试证明。
4. 分数、奖励、提示次数只显示服务器给的，手机不算。网页里写「示例文字」的地方用现有文案。
5. 体积 ≤ 6 KB。
只能写 `components/panel-run/` 和 `tests/playrun/m7-g/`。
