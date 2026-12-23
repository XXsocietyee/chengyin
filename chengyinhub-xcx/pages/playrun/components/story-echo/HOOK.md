# 回声 · 接线

**放哪里**：故事流里，换掉做完的站那张 `doneStopCard`（当前章和前几章都是），自带左右边距。没开掷骰的主题不要换。

**传**：`look` `pal`（这一章实际用的配色）`reduced` `run`；`font` 同 `story-side/HOOK.md`。
`data = { station, kind: 'image'|'text'|'said', img, answer, said: [{ text, fs, lines, dwell, after }] }`。
答案取玩家当时提交的那一份（现成的 `story-continuous.js` `mineMap`），剧情选择取 `q-story` 交回来的那几句。没有就不传，只剩记号和「已完成」。换了手机只有服务器 `echo` 里的 `text`，也能用，只是断行和停顿按默认。

**收**：`done`：字都画好了（或没有字），每份数据报一次。换主题重画不再报。

**手写字**：画一次存成临时图，同一句同一套样子全页只画一次；同一时间最多占一张画布。

# 给结局和纪念卡：`ink.js`
```js
const l = ink.layout(ink.measurer(ctx, font), said, { fs, width })   // l.w l.h 不含外圈
canvas.width = (l.w + ink.PAD * 2) * dpr; ctx.scale(dpr, dpr); ctx.translate(ink.PAD, ink.PAD)
ink.paint(ctx, l, { look, pal, font, p, cut, own: true, off, scale: dpr })
```
- `own: true` 只在这张画布上只有这句话时传。画在卡面上就不传，改传 `off`。
- `off = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h })`，城市的灯管靠它取字的中线。
- 当面写：`ink.time(l)` 是建议时长，每帧先清空再 `paint`，`p` 匀速从 0 到 1，停顿已经算在里面。
