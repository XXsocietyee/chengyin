/* 颜色：字和底从 skins/ 来，心红、星绿照原型 feel.js，体力黄和恢复球、分点一样；对底色不到 3:1 才往黑或往白挪一点。
   over：题目自己换了底色和字色时传进来（句号那版选择题，心和星跟着题目的字走） */
const { skin, contrast: con, mix } = require('../../../skins/index.js');
const HP = '#ff453a', LUCK = '#34c759', STA = '#f0b414', NEON = '#5dffb0', FIX = { back: '#a8322a', tube: '#6f7480', core: '#ffffff', hit: '#ff2d20' }, SPARK = '#ffd27a';
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const seen = (c, bg) => { let v = c; const to = con('#000000', bg) > con('#ffffff', bg) ? '#000000' : '#ffffff'; for (let i = 1; i <= 20 && con(v, bg) < 3.05; i++) v = mix(c, to, i * .05); return v; };
function tone(look, pal, over) {
  const s = skin(look, pal), o = over || {}, own = hex(o.tint) ? o.tint : '', bg = hex(o.bg) ? o.bg : s.bg, green = s.look === 'cyber' ? NEON : LUCK;
  const c = v => own && !hex(o.bg) ? own : seen(own || v, bg);
  return Object.assign({ look: s.look, bg, ink: own || seen(s.ink, bg), hp: c(HP), luck: c(green), sta: c(STA), nova: seen(s.luck[4], bg), spark: seen(SPARK, bg) }, FIX);
}
module.exports = { tone, con };
