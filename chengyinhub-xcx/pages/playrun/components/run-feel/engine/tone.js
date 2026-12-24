/* 颜色：从 skins/ 来。题目自己换了字色、底色时传进来（句号那版选择题），own、tint 交给 run-hp。二十道光的金色对底不到 3:1 才挪一点 */
const { skin, contrast: con, mix } = require('../../../skins/index.js');
const HIT = '#ff2d20'; /* ds-ok 掉 HP 时屏幕边那一圈红 */
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const seen = (c, bg) => { let v = c; const to = con('#000000', bg) > con('#ffffff', bg) ? '#000000' : '#ffffff'; for (let i = 1; i <= 20 && con(v, bg) < 3.05; i++) v = mix(c, to, i * .05); return v; };
function tone(look, pal, over) {
  const s = skin(look, pal), o = over || {}, own = hex(o.bg) ? o.bg : '', bg = own || s.bg;
  return { look: s.look, own, bg, tint: hex(o.tint) ? o.tint : '', nova: seen(s.luck[4], bg), hit: HIT };
}
module.exports = { tone, con };
