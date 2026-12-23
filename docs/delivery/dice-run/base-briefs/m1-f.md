# M1-f 预先画好的骰子：播放  分支 `dice/m1-f`
只能写：`chengyinhub-xcx/pages/playrun/components/run-die-film/`。这是退路：手机跑不动 WebGL 骰子时用。现在就做，不等真机结果。
1. 接口和骰子组的 `makeDie` 一样（`git fetch` 后读分支 `dice/dice-integ` 的 `docs/delivery/dice-run/dice-iface.md` 第 4 节）：`show grab spin carry throw land abort on skip luck turn face glow heat reset free at`，骰子组换一行就能用。用一块二维画布贴图。
2. 松手就开始循环滚，点数到了才接落定那一段；接缝看不出来；等多久都不露馅。`land(n)` 返回的 `face` 必须等于 `n`，二十个数各试 50 次。
3. 位置、大小、旋转、压扁、影子、弹跳由代码算，图只管骰子自己的样子。
4. 图没下来时：先用一个静止骰子站着，还能继续玩；下载失败直接出结果，不卡住。同时在用的图不超过两张。减弱动态直接到结果。
5. `engine/pick.js`：决定用 WebGL 还是用这一颗。没有 WebGL、建上下文失败、上下文丢了、前几十帧平均太慢（阈值写成常量，等真机数字定）就换过来，并记住这台手机的选择；正在滚的时候换也不能改点数。
6. 图没好之前用代码现画的色块格子当替身，格式照下面。
完成：`demo.js` 能用 `scripts/dice-shot` 截图；测试覆盖上面每一条。

## 两边约定的格式（m1-e 出，m1-f 用）
`manifest.json`：
```json
{"cell":256,"fps":30,"sets":{"stardust-default":{
  "loop":{"sheets":["loop-0.webp"],"frames":36,"cols":8},
  "land":{"17":{"sheets":["land-17.webp"],"frames":24,"cols":8}},
  "face":{"17":{"sheet":"face.webp","index":16}}}}}
```
`loop` 首尾相接，能一直滚；每段 `land` 的第一帧接得上 `loop` 的第 0 帧；`face` 是落定后的静止图。单张任何一边不超过 2048，解开后不超过 12 MB。幸运面和变绿变红的样子放在 `face` 的变体里（`face-ok`、`face-no`、`face-luck1`～`face-luck5`），体积太大时写明取舍。要改格式就写进 PR，两边一起改。
