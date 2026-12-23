分支：dice/m4-g　提交：9b8ad672af9a2a36852577d2d797670a7a2c0b2c　PR：#617（已合进 dice/pet-integ）
结论：可以合

在 pet-integ 的代码上审。看了 run-ground/scene.js 的拎、扔、落地，run-pet/mover.js、body.js，run-pet-mode/index.js 的 brain、lift、drop、walk、say。
跑过：run-ground/test/carry、scene，run-pet/test/run-pet，run-pet-mode/test/mode、comp → 全过；tests/playrun/pet/run.js → 过 78 没过 3 未验 1，和 PR 写的一样。没跑：真机。

没有发现会出错的行为。

PR 里说做到的，到代码里核了五条，都在：
- 第二根手指按下来会放下它，不再挂在空中：run-pet-mode/index.js 的 brain() 第一句
- 飞出去六秒没落地就当没扔过，不会卡住：drop() 里的 Promise.race
- 四十秒才睡，手按着还睡，松手才醒：brain()
- 手碰出来的话 700 毫秒内只说第一句：say()；问一句先停 450 毫秒：ask()
- 太空重力 18：scene.js 的 pull()

记后补：连续图只有阿蓬。另外四只我各看了一张站着的，拎和扔的样子没看。整个宠物模式共有的问题写在 dice__pet-integ.md。
