# M1-e 预先画好的骰子：出图  分支 `dice/m1-e`
只能写：`tools/run-die-film/`。这是退路：手机跑不动 WebGL 骰子时用。现在就做，不等真机结果。
1. 用原型 `proto/run/src/die.js` 的着色器（可以直接在无头浏览器里跑原型那一颗，按时间一格一格拨），画出四主题 × 五配色的序列图：一段循环滚动，二十个点数各一段落定，加静止图。**每段落定最后朝人的那一面必须就是那个数**，逐张核对。
2. 透明底，边缘没有黑边。光晕也要在图里。
3. 体积：给出每套多大、总共多大、解开后内存；试两三种格子大小和帧率，选一种写明原因。目标每套 ≤ 1.2 MB。二十套太大就想办法：底色和数字分层、染色、共用滚动段，写明选了哪种。
4. 图不进仓库（写 `.gitignore`），只提交脚本、`manifest.json`、一套样例（≤ 400 KB，放 `tools/run-die-film/sample/`）和一张总览图（≤ 300 KB）。先推样例，m1-f 等着用。
5. `README.md`：一条命令怎么出全部，要上传到哪个相对路径。**你不上传。**

## 两边约定的格式（m1-e 出，m1-f 用）
`manifest.json`：
```json
{"cell":256,"fps":30,"sets":{"stardust-default":{
  "loop":{"sheets":["loop-0.webp"],"frames":36,"cols":8},
  "land":{"17":{"sheets":["land-17.webp"],"frames":24,"cols":8}},
  "face":{"17":{"sheet":"face.webp","index":16}}}}}
```
`loop` 首尾相接，能一直滚；每段 `land` 的第一帧接得上 `loop` 的第 0 帧；`face` 是落定后的静止图。单张任何一边不超过 2048，解开后不超过 12 MB。幸运面和变绿变红的样子放在 `face` 的变体里（`face-ok`、`face-no`、`face-luck1`～`face-luck5`），体积太大时写明取舍。要改格式就写进 PR，两边一起改。
