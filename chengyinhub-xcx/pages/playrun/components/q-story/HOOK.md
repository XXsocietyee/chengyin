# 外壳怎么接 `<q-story>`

- 标题、正文、提示、几句话都写在同一张纸上，由它自己画。外壳在 `kind=story` 时和 `choice-dot` 一样走 `bare`：不显示题面、反馈、三个等待点、「再交一次」，`area` 给 `L.whole(f)`。读屏那行照留。
- 写完发 `answer {index}`。之后 `data.stepId` 变了，它自己接着往下写，不要关掉重开；`receipt.all` 为真才收尾，发 `settle {seq, image, at, said}`。
- `said` 是数组，走几步有几项：`{text, fs, lines, dwell, after}`，直接交给 story-echo 的 `ink.js`。`after` 是写完那句以后接的正文。
- 没交上（`receipt.fail` 加一）：写好的字留着，只有最后一个字退回印刷体，补上它或者点一下就原样再交；也可以改写别的一句。外壳自己的 `retry` 也认。
- 手写字体用 `CyMaShan`（马善政，名字同 skins 的 brush）。页面要先 `wx.loadFontFace({ scopes: ['native'] })`，不然画布里会落到系统楷体。字体在它打开以后才到，当前这一段不会重画。
- 拿不到 webgl，或者正文长到最小字号也放不下，会自动换成能滚动的普通文字，点两下选定，`settle` 照发，`image` 是空的，`said` 里 `fs` 是 0。
