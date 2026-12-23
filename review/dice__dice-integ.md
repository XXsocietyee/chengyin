分支：dice/dice-integ　提交：7ec831a71d4ea4aa7d4a36c7acb92b8ab8b61067　PR：没单独查
结论：可以合
跑过：run-ball、run-feel、run-open、run-points、run-die 和 run-duel/index → 129 过；对 `feat/dice-run` e0232bf89 试合 → 无冲突；对 r3-c、r3-d 试合 → 无冲突。上一版（600d6622a）和 feat、r3-b/c/d、m1-f/e/c 一起试合后，骰子六个组件 156 过、run-die-film 红 1 条（见下）。没跑：真机、整套检查。

骰子六个组件之间没有发现合并后才出现的错。

### 1. [重要，但要改的不是这里] 合进来以后，m1-e 出图脚本坏、m1-f 对不上
- 位置：这里删了 run-die/stub，run-die/engine/skin.js 改成读 `playrun/skins/`；run-die 的 `hint` 改成 `hint(p)`，新加了 `wait(on)`
- 触发、证据：见 `dice__m1-e.md` 第 1 条、`dice__m1-f.md` 第 2 条
- 应该：m1-e、m1-f 跟着改。它们没有被 run-duel 引用，不挡这条合

### 2. [一般] run-open 的截图脚本坏了（记后补）
见 `dice__r3-b.md` 第 1 条。

### 3. [一般] run-duel 收场时马上又打开会空白（记后补）
见 `dice__r3-d.md` 第 1 条，这一版也能重现。
