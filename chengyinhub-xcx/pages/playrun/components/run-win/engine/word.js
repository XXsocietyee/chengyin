/* 输赢大字：写什么、多大、放哪、什么颜色。只照服务器给的那一份写。放在骰子下面那块空地上：宠物、气泡在上半边，按钮等它退了才来。
   先定位置再定字号：骰子停得近、镜头又推近，剩下的地方小，字就跟着小。 */
'use strict';
const { lightOf } = require('./skin.js'), { tierOf, ZOOM } = require('./timeline.js'), { contrast, mix } = require('../../../skins/index.js');
const SIZE = { win: 68, lose: 50 }, SUB = 0.36, LINE = 1.16, GAP = 4, EDGE = 12;   // 主字多大、比分是它的几成、行高、两行隔多远、离别的东西多远
const textOf = q => ({ w: q.ok ? '你赢了！' : '你输了', s: `${q.total} 比 ${q.need}`, say: `${q.ok ? '你赢了' : '你输了'}，${q.total} 比 ${q.need}` });
/* o: {W, H, safe, die, rival, ok, n, total, need, crit, lucky} → {y, size, sub, h} */
function fit(o) {
  const t = tierOf(o), z = ZOOM[t] * (t === 'crit' ? 1.03 : 1) + 0.03, eye = t === 'lucky' || !o.rival ? o.die.y : o.die.y * 0.45 + o.rival.y * 0.55;   // 镜头推得最近的那一刻，骰子底边到哪
  const top = Math.max(o.die.y + o.die.r, eye + (o.die.y + o.die.r - eye) * z) + EDGE, low = o.H - (o.safe || 0) - EDGE, k = LINE * (1 + SUB);
  const size = Math.floor(Math.max(24, Math.min(o.ok ? SIZE.win : SIZE.lose, o.W * 0.2, (low - top - GAP) / k))), sub = Math.max(14, Math.round(size * SUB)), h = Math.round(size * LINE) + GAP + Math.round(sub * LINE);
  return { size, sub, h, y: Math.round(Math.max(top, Math.min(low - h, o.H - (o.safe || 0) - 88 - h / 2))) };   // 88：按钮那一排的中线
}
const reach = (c, bg, to, n) => { for (let i = 0; i < 60 && bg.some(b => contrast(c, b) < n); i++) c = mix(c, to, 0.1); return c; };
/* 赢是你那颗放出来的光，幸运和二十是金的；输是差的那几格的颜色。看不清就往深、往白靠 */
function inkOf(look, pal, q) {
  const l = lightOf(look, pal), gold = q.ok && (q.lucky || q.crit), bg = [l.g1, l.sky], most = c => Math.min(...bg.map(b => contrast(c, b))), pale = most('#000000') > most('#ffffff'), at = c => (pale ? reach(c, bg, '#000000', 3) : reach(c, [l.sky], '#ffffff', 4.5));   /* ds-ok 往深、往白靠。浅底：地亮地暗都要过 3；深底：字下面那块地没受光，和天一样黑 */
  const c = at(q.ok ? (gold ? l.gold[pale ? 1 : 0] : pale ? l.f : l.a) : l.miss), glow = gold ? l.gold[1] : l.f, back = pale ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.6)'; /* ds-ok 字背后垫一层，地亮地暗都看得清 */
  return { c, s: `0 1px 8px ${back}${q.ok && !pale ? `,0 0 26px ${glow}` : ''}` };
}
/* 交给 index.wxml 的那一份 */
function word(o) {
  const f = fit(o), k = inkOf(o.look, o.pal, o), t = textOf(o);
  return Object.assign(t, { cls: o.ok ? 'win' : 'lose', css: `top:${f.y}px;height:${f.h}px;color:${k.c};text-shadow:${k.s}`, a: `font-size:${f.size}px;line-height:${Math.round(f.size * LINE)}px`, b: `margin-top:${GAP}px;font-size:${f.sub}px;line-height:${Math.round(f.sub * LINE)}px` });
}
module.exports = { word, fit, textOf, inkOf };
