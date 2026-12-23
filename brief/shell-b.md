# 外壳第三轮 · 规则（shell-b）
先读 `00-共同.md` 和 `origin/dice/m2-contract-3` 的 `contract/dice-run/README.md` 第 9 节。从最新 `dice/questions-integ` 切 `dice/shell-b`。
只动：`q-shell/machine.js`、`contract.js`、`index.wxml`／`index.js` 里反馈那一行、`HOOK.md`，测试写在 `tests/playrun/shell-b/`。画面、进场、收场、宠物由 `shell-a` 在改，不碰。
现在旧面板有、新外壳没有的，都补进来，**一行字加现有按钮，不弹框，不加说明小字**：
1. 限时：剩余时间怎么算、什么时候开始、到点怎么收，照旧组件和故事页现在的做法（`pages/playkit/`、`pages/play/`），字也用旧的。
2. 次数用完：说旧面板现在说的那句，按钮按题目设置给「继续」或「重新来过」；掷骰的局不走题目自己的次数。
3. 重新来过：`payload={"again":true}`，`seq` 接着数，判对的全拿掉从头做。只有这一下受冷却；`DR_WAIT` 的 `data.wait` 是还要等几秒，到点按钮自己能按。`DR_ENDED` 以后不能再重来。
4. 退回整份交只在 HTTP 404、`DR_OFF`、`DR_BAD_REQUEST`；别的错误照提示走。`DR_NOT_YOURS`、`DR_ORDER` 说旧提示并能返回。限流等一下自己再发，不当答错。
5. 剧情选择走到只有一个选项的那一段会卡死（`contract.kindOf` 要求选项多于一个）。有一个选项就接；加测试：走到只有一个选项的段，再走到结尾；关掉重开也打得开。
6. 选字没有题目：`prompt`、`title` 都没有时，用故事页传进来的站点题干 `data.stem`（新字段，写进 `HOOK.md`）。八种题都这样兜底。
交：每条一个测试，一分钟内跑完；故意改坏一处要真的能查出来，再改回。重来、限时、次数用完三种样子 × 四套主题截图，每张看过。
