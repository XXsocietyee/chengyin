# 回声 · 接线

**放哪里**：故事流里，换掉做完的站那张 `doneStopCard`（当前章和前几章都是），自带左右边距。没开掷骰的主题不要换。

**传**：`look` `pal`（这一章实际用的配色）`reduced` `run`；`font` 同 `story-side/HOOK.md`。
`data = { station, kind: 'image'|'text'|'said', img, answer, said: [{ text, fs, lines, dwell, after }], misses, clean }`。
答案取玩家当时提交的那一份（现成的 `story-continuous.js` `mineMap`），剧情选择取 `q-story` 交回来的那几句。没有就不传，只剩记号和「已完成」。换了手机只有服务器 `echo` 里的 `text`，也能用，只是断行和停顿按默认。

**行首的圆记号**：`misses` 这一站错过几次（数字，缺几个口，最多九个），`clean` 是不是一次答对（真假，外面画一整圈）。
数据由 `story/place.js` 的 `echoOf`、`sideOf` 接：先认 `run.answers[i].misses`、`clean`，支线 `run.side.misses`、`clean`；没有 `misses` 再认合同总表 `run.misses`（键是站号，支线 `"0"`）。都没给就是 `null`，画素圆，别自己数。`clean` 只认服务器给的真假。

**笔迹从哪来**：`story/ink-memory.js`。`question-done` 带来的 `said` 按用户、主题、局号存在本机，`place.js` 把它和服务器的字对上；字不一样或没有，就只有字，按默认断行。

**收**：`done`：字都画好了（或没有字），每份数据报一次。换主题重画不再报。

**手写字**：画一次存成临时图，同一句同一套样子全页只画一次；同一时间最多占一张画布。

# 给结局和结算面板：`ink.js`
```js
const l = ink.layout(ink.measurer(ctx, font, look), said, { fs, width })   // l.w l.h 不含外圈
canvas.width = (l.w + ink.PAD * 2) * dpr; ctx.scale(dpr, dpr); ctx.translate(ink.PAD, ink.PAD)
ink.paint(ctx, l, { look, pal, font, p, cut, own: true, off, scale: dpr })
```
- `own: true` 只在这张画布上只有这句话时传。画在卡面上就不传，改传 `off`。
- `off = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h })`，城市的灯管靠它取字的中线。
- `measurer` 按正文字体量英文的格子，第三个参数 `look` 只有纸本用得上（正文是楷体），都要传。
- 当面写：`ink.time(l)` 是建议时长，每帧先清空再 `paint`，`p` 匀速从 0 到 1，停顿已经算在里面。星尘写到一半有水雾，`p` 到 1 时散完，不用另外收尾。
