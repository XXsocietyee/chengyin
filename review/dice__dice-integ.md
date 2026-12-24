分支：dice/dice-integ　提交：d2b5dec8c（审的时候它从 0aac0a240 一路走到这里，收进了 #729、#719、#685 和最新 feat）　PR：没单独查
结论：可以合进 `feat/dice-run`。长句断行卡死那条已经改好
试合并：对 `feat/dice-run` 324d59f53 没有冲突，feat 已经全在里面

跑过（总数是在 c25d09484 上跑的；d2b5dec8c 只改了断行，较量、开局、分点、恢复球、输赢、故事页又跑了一遍，除了第 2 条那三份全过）
- run-duel 128，骰子和落定 34，恢复球、开局、分点、输赢、手感、放图骰子 200，故事页和总控 150 → 全过；**`run-win/test/flat/` 三份红，见第 2 条**。旧版那 4 条红（故事页假环境旧了）也没了
- 静态检查 8 份：没有比 feat 多红的（feat 红 8 条，这里 7 条）
- `duel-first.js`：照总控的挂法，打得开

没跑：开发者工具、真机、后端测试、整套检查

## `dice__wx-keys.md` 记的两处：都不在了
- **按骰子上半截甩不出去**：好了。按着的时候不再拆那个按钮。`drag.js` 从骰子中心往上 60、45、20 三个高度按下往上甩，最新这版（星尘）都掷得出去；前一版星尘、纸本两套也都行
- **列表键会变成 `[object Object]`**：不在。`story-side/model.js` 给的一段是一行字，只在 `index.js` 包一次，画的是 `item.t`；跑出来是 `["甲","乙"]`
- 列表键总数从 feat 的 10 处不过降到 8 处，剩下的都在题目组件里

### 1. [严重，已改] 长句断行会卡死
d2b5dec8c 改好了，重跑 600 字不到 0.1 秒，补了限时测试。以前：从 #719 带进来的。200 字的话卡 3 秒多，写满 600 字气泡排一次要 71 秒。位置、数字、改法见 `dice__r7-jia.md` 第 1 条

### 2. [一般] 放图骰子输赢的三份测试跑不起来（记后补，d2b5dec8c 上还在）
- 位置：run-win/test/flat/ 里的 `flat.test.js`、`shell.test.js`、`time.test.js`，同目录的 `help.js`、`shell.test.js` 引用 `run-die-film/stub/sheets.js`
- 触发：`node --test pages/playrun/components/run-win/test/flat/*.test.js`
- 看到：`Cannot find module '../../../run-die-film/stub/sheets.js'`，三份都没跑起来。这一版把放图骰子的替身挪走了（6bc2d6c0c），这里的路径没跟着改
- 应该：引到新位置 `run-die-film/test/sheets.js`。我在副本里这样改，16 条全过。手机上的代码没有引用它，玩家碰不到；只是这一段现在没有测试看着
- 把握：跑出来的

### 记后补
3. run-duel 用 `show` 收场时马上又打开会空白：上次记的，这次没重跑。总控是整个拆掉再建，碰不到。
