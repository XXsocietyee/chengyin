/* 夹具：最简单的笔，只保证接口一样 */
const LH = 1.42;
function layout(measure, said, o) {
  const fs = o.fs || 26, W = o.width || 300, lines = []; let s = '';
  Array.from(String(said.text || '')).forEach((c) => { if (measure(s + c, fs) > W && !/[，。！？」]/.test(c)) { lines.push(s); s = ''; } s += c; }); if (s) lines.push(s);
  return { fs, lines: lines.map((t, i) => ({ text: t, w: measure(t, fs), y: i * fs * LH })), w: Math.max.apply(null, lines.map((t) => measure(t, fs)).concat(0)), h: lines.length * fs * LH };
}
function fit(measure, said, o) { for (let fs = o.max; fs > o.min; fs--) { const l = layout(measure, said, { fs, width: o.width }); if (l.h <= o.height && l.w <= o.width + fs) return fs; } return o.min; }
function paint(ctx, l, o) {
  const all = l.lines.reduce((n, q) => n + q.text.length, 0); let left = Math.ceil(all * (o.p == null ? 1 : o.p) * (o.cut ? 0.74 : 1));
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = o.colors.ink; ctx.font = l.fs + 'px sans-serif';
  l.lines.forEach((q) => { const t = q.text.slice(0, left); left -= t.length; if (t) ctx.fillText(t, 0, q.y + l.fs * LH / 2); });
}
module.exports = { layout, fit, paint, LH };
