分支：dice/m7-d　提交：63fc91d4ee81f565b8a04b2e75890cca0725908c　PR：#552
结论：**改完再合**（第一轮已经在 `feat/dice-run` 里了，剩下的第二轮和它冲突）

跑过：`tests/playrun/m7-d/card.test.js` 18 条、`die-mini.test.js` 4 条 → 全过。没跑：browser-check.js、shots.js、真机；四只宠物的图没看到。

### 1. [重要] 第二轮没进主干，纪念卡上现在没有宠物，翻面、进场也不震
- 位置：run-card/ 下 10 个文件和 `feat/dice-run` 冲突（index.js、index.wxml、index.wxss、model.js、sky.js、turn.wxs、tint.js、face.js、die-mini.js、HOOK.md）；另外 chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js:144 的 `card()` 没有给 `pet`
- 触发：在 `feat/dice-run` 或 #623 上走到纪念卡：卡上没有宠物；震动名是 `card-in`、`card-flip`、`card-snap`，表里没有，一下都不震（单测的正则认不出 `_feel(` 这种写法，没报）。
- 应该：RULES 第 8 节第 4 条，选中的那只要上纪念卡。把第二轮按最新 `feat/dice-run` 重做一遍；dice/m7-j 也改过 index.js、model.js、index.wxss 的笔迹部分，别盖掉。光合本 PR 还不够：总控的 `card()` 要给 `pet: { id: run.pet, mood }`，圆满 `cheer`、遗憾 `sad`。
- 证据：用样例里的结局状态跑 #623 的 `dress`，字段是 `actions,title,dice,serial,date,said,sideSaid,closing`，没有 `pet`；卡上宠物是空
- 把握：跑出来的

第二轮自己的代码（跟手机倾斜、按素材表取宠物图、背面排法、骰子颜色）没有发现会出错的行为。
