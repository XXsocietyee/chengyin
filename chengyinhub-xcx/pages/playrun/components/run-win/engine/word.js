/* 输赢大字：写什么、多大、放哪、什么颜色。只照服务器给的那一份写。放在骰子下面那块空地上：宠物、气泡在上半边，按钮等它退了才来。
   先定位置再定字号：骰子停得近、镜头又推近，剩下的地方小，字就跟着小。 */
'use strict';
const { lightOf } = require('./skin.js'), { tierOf, ZOOM } = require('./timeline.js'), { contrast, mix, skin } = require('../../../skins/index.js');
/* 数照网页（docs/delivery/dice-run/guide-numbers.md 第四节）：主字、行高、比分那行、隔多远、离底；矮屏另一组 */
const BIGS = { size: 60, base: 44 }, LOW = { size: 46, base: 26, H: 620 }, SUB = 22, LINE = 1.1, GAP = 8, EDGE = 12;   // EDGE：离骰子至少这么远
/* 掷出 20 写「掷出 20」；落在幸运面上赢的，总数比门槛小，不写，免得看着像输。规则里没有「掷出 1 直接输」 */
const textOf = q => { const w = q.ok ? '你赢了！' : '你输了', s = q.crit ? '掷出 20' : q.ok && q.total < q.need ? '' : `${q.total} 比 ${q.need}`; return { w, s, say: w.replace('！', '') + (s && '，' + s) }; };
/* o: {W, H, safe, die, rival, ok, n, total, need, crit, lucky} → {y, size, sub, h}。放不下才缩 */
function fit(o) {
  const t = tierOf(o), z = ZOOM[t] * (t === 'crit' ? 1.03 : 1) + 0.03, eye = t === 'lucky' || !o.rival ? o.die.y : o.die.y * 0.45 + o.rival.y * 0.55;   // 镜头推得最近的那一刻，骰子底边到哪
  const k = o.H < LOW.H ? LOW : BIGS, low = o.H - (o.safe || 0) - k.base, top = Math.max(o.die.y + o.die.r, eye + (o.die.y + o.die.r - eye) * z) + EDGE;
  const size = Math.floor(Math.max(32, Math.min(k.size, (low - top - GAP - SUB) / LINE))), h = Math.round(size * LINE) + GAP + SUB; return { size, sub: SUB, h, y: Math.round(Math.max(top, low - h)) };
}
const reach = (c, bg, to, n) => { for (let i = 0; i < 60 && bg.some(b => contrast(c, b) < n); i++) c = mix(c, to, 0.1); return c; };
/* 照网页：字是主题自己的墨色；星尘是银白，赢的外面有一圈绿光，输的暗一点、不发光。Skyline 不认文字渐变，只取一色。看不清就往深、往白靠 */
function inkOf(look, pal, q) {
  const l = lightOf(look, pal), base = skin(look, pal), bg = [l.g1, l.sky], most = c => Math.min(...bg.map(b => contrast(c, b))), pale = most('#000000') > most('#ffffff'), at = c => (pale ? reach(c, bg, '#000000', 3) : reach(c, [l.sky], '#ffffff', 4.5));   /* ds-ok 往深、往白靠 */
  const star = look === 'stardust' && !pale, c = at(star ? (q.ok ? '#eef8f2' : '#d3d6de') : base.ink), back = pale ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.5)'; /* ds-ok 网页那两道渐变的正中；字背后垫一层 */
  return { c, s: `0 1px 8px ${back}${q.ok && star ? ',0 0 16px rgba(109,240,168,.45)' : ''}` }; /* ds-ok 照网页 */
}
/* 交给 index.wxml 的那一份 */
function word(o) {
  const f = fit(o), k = inkOf(o.look, o.pal, o), t = textOf(o);
  return Object.assign(t, { cls: o.ok ? 'win' : 'lose', css: `top:${f.y}px;height:${f.h}px;color:${k.c};text-shadow:${k.s}`, a: `font-size:${f.size}px;line-height:${Math.round(f.size * LINE)}px`, b: `margin-top:${GAP}px;font-size:${f.sub}px;line-height:${f.sub}px` });
}
module.exports = { word, fit, textOf, inkOf };
