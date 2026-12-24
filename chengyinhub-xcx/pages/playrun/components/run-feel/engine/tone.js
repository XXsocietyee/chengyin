/* 颜色：字和底从 skins/ 来，心红、星绿、碎屑照原型 feel.js 原色，体力黄和分点一样。
   over：题目自己换了字色时传进来（句号那版选择题），心和星跟着题目的字走，也和原型一样。二十道光的金色对底不到 3:1 才挪一点 */
const { skin, contrast: con, mix } = require('../../../skins/index.js');
const HP = '#ff453a', LUCK = '#34c759', STA = '#f0b414', NEON = '#5dffb0', FIX = { tube: '#6f7480', core: '#ffffff', hit: '#ff2d20' }, SPARK = '#ffd27a';
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const seen = (c, bg) => { let v = c; const to = con('#000000', bg) > con('#ffffff', bg) ? '#000000' : '#ffffff'; for (let i = 1; i <= 20 && con(v, bg) < 3.05; i++) v = mix(c, to, i * .05); return v; };
/* 纸片翻过来的背面：本色加 34% 黑，星和闪电不再翻出红的（和 App 说好一起改的，网页写死了红色） */
const back = c => mix(c, '#000000', .34);
function tone(look, pal, over) {
  const s = skin(look, pal), o = over || {}, own = hex(o.tint) ? o.tint : '', bg = hex(o.bg) ? o.bg : s.bg, green = s.look === 'cyber' ? NEON : LUCK;
  const c = v => own || v;
  return Object.assign({ look: s.look, own: hex(o.bg) ? o.bg : '', tint: own, bg, ink: s.ink, hp: c(HP), luck: c(green), sta: c(STA), nova: seen(s.luck[4], bg), spark: SPARK }, FIX);
}
module.exports = { tone, con, back };
