/* 替身：和 M7-b 的 story-echo/ink.js 同签名，只写出字，没有四种材料。换掉以后删除本文件。 */
const { wrap } = require('./model.js');
const PAD = 18, LH = 1.42;
const UI = '-apple-system,"PingFang SC","Noto Sans SC",sans-serif';

function layout(measure, said, o) {
  const text = String((said && said.text) || '').trim(), fs = o.fs || said.fs || 26;
  const kept = said && said.lines && said.lines.length && fs === said.fs && said.lines.every((t) => measure(t, fs) <= o.width) ? said.lines : null;
  const rows = kept || [].concat.apply([], text.split('\n').map((t) => wrap(t.trim(), fs, o.width || 1e4)));
  const lines = rows.map((t, i) => ({ text: t, w: measure(t, fs), y: i * fs * LH }));
  return { fs, lh: fs * LH, lines, w: Math.max.apply(null, [0].concat(lines.map((l) => l.w))), h: lines.length * fs * LH, text, cut: !!o.cut };
}
function fit(measure, said, o) {
  for (let fs = o.max; fs > o.min; fs--) { const l = layout(measure, { text: said.text }, { fs, width: o.width }); if (l.h <= o.height && l.w <= o.width + 0.5) return fs; }
  return o.min;
}
function paint(ctx, l, o) {
  const n = l.lines.reduce((s, q) => s + Array.from(q.text).length, 0), end = o.cut ? Math.round(n * (n < 5 ? 0.62 : 0.74)) : n, at = Math.min(end, Math.round(n * (o.p == null ? 1 : o.p)));
  let i = 0;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  l.lines.forEach((q) => {
    const cs = Array.from(q.text), k = Math.max(0, Math.min(cs.length, at - i)), on = cs.slice(0, k).join(''), y = q.y + l.lh / 2;
    ctx.fillStyle = (o.colors && o.colors.ink) || '#f2f2f0';
    ctx.font = l.fs + 'px ' + (o.font ? '"' + o.font + '",' : '') + '"STKaiti","KaiTi",serif';
    ctx.fillText(on, 0, y);
    if (o.cut && k < cs.length) { const x = ctx.measureText(on).width; ctx.globalAlpha = 0.56; ctx.font = l.fs + 'px ' + UI; ctx.fillText(cs.slice(k).join(''), x, y); ctx.globalAlpha = 1; }
    i += cs.length;
  });
}

module.exports = { PAD, layout, fit, paint };
