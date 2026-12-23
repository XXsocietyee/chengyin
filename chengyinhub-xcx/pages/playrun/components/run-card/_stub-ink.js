/* 替身：dice/m7-b 的 story-echo/ink.js 合进来以后，把 draw.js 里那一行 require 换成 ../story-echo/ink.js 并删除本文件。
 * 签名相同，只是没有四种材料的笔迹。 */
const LH = 1.42;
const FACE = '"STKaiti","KaiTi","Kaiti SC",serif';
const NOHEAD = '，。、；：！？）」』》】”’…';

function layout(measure, said, o) {
  const fs = o.fs || (said && said.fs) || 26;
  const rows = [];
  String((said && said.text) || '').split('\n').forEach((par) => {
    let row = '';
    Array.from(par.trim()).forEach((c) => {
      if (row && measure(row + c, fs) > o.width && NOHEAD.indexOf(c) < 0) { rows.push(row); row = ''; }
      row += c;
    });
    if (row) rows.push(row);
  });
  const lines = rows.map((text, i) => ({ text, w: measure(text, fs), y: i * fs * LH }));
  return { fs, lh: fs * LH, lines, w: lines.reduce((a, l) => Math.max(a, l.w), 0), h: lines.length * fs * LH };
}
function fit(measure, said, o) {
  for (let fs = o.max; fs > o.min; fs -= 1) {
    const l = layout(measure, said, { fs, width: o.width });
    if (l.h <= o.height && l.w <= o.width + 0.5) return fs;
  }
  return o.min;
}
function paint(ctx, l, o) {
  ctx.save();
  ctx.fillStyle = o.colors.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = l.fs + 'px ' + (o.font ? '"' + o.font + '",' : '') + FACE;
  l.lines.forEach((r) => ctx.fillText(r.text, 0, r.y + l.lh / 2));
  ctx.restore();
}
const measurer = (ctx, font) => (t, fs) => { ctx.font = fs + 'px ' + (font ? '"' + font + '",' : '') + FACE; return ctx.measureText(t).width; };

module.exports = { layout, fit, paint, measurer };
