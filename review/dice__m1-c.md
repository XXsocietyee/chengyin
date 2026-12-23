分支：dice/m1-c　提交：524167950091168da57c682eee090dddf4b66f96　PR：#598
结论：可以合
跑过：`node --test test/*.test.js` → 4 过；`test/test_sheets.py` → 7 过；和主干试合以后 `manifest-check.js`，不带参数和用 pet-integ 的 clips.js 各一次 → 5 个宠物 × 13 个动作 × 2 档，对得上；试合 `feat/dice-run` → 无冲突。没跑：`fonts.py` 三种用法（没装 fontTools，也没去下原字体）。

没有发现会出错的行为。只加 `tools/run-assets/`，不进包。取原字体有 sha256 核对，许可文件都在。

### 提醒
- PR 正文说 `manifest-check.js` 不带参数会退出 2；主干现在已有 clips.js，和主干合起来直接就过。
- 建议先于 #628 合：#628 带着这个目录的旧版（上限 12 MB）。
