/* 颜色替身：底座的 skins/ 到了以后换掉这一处。底色和字色量自原型四套主题 × 五种配色。 */
const T = {
  stardust: { default: ['#0a0a0a', '#f2f2f0'], red: ['#2a0e12', '#fff4f5'], yellow: ['#2a2208', '#fffbef'], blue: ['#0e1914', '#f2f4ef'], white: ['#f5f6f8', '#111318'] },
  paper: { default: ['#1c1a18', '#eee6d2'], red: ['#f2ead8', '#2a2420'], yellow: ['#e4d0a6', '#2e2416'], blue: ['#d2b286', '#1e140a'], white: ['#f4f0e6', '#1f1c18'] },
  survival: { default: ['#0e1012', '#e4e7e9'], red: ['#1c0a0a', '#f3e3e0'], yellow: ['#2a1d0c', '#fff2dc'], blue: ['#111a14', '#eaf0e6'], white: ['#e3e9ee', '#14202b'] },
  cyber: { default: ['#0b0b0f', '#ecebe4'], red: ['#2a2442', '#fff1ec'], yellow: ['#2a1712', '#ffebdd'], blue: ['#1c2128', '#eef2f6'], white: ['#1a2230', '#ffffff'] }
};
const HP = '#ff453a', LUCK = '#34c759', NEON = '#5dffb0', FIX = { back: '#a8322a', tube: '#6f7480', spark: '#ffd27a', core: '#ffffff', hit: '#ff2d20' };
const GOLD = { stardust: '#ffd257', paper: '#f0bd4a', survival: '#ffbe32', cyber: '#ffc926' };
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const lum = c => { const q = rgb(c).map(v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; };
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mix = (a, b, t) => { const q = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
/* 颜色照原型；对底色不到 3:1 才往黑或往白挪一点 */
const seen = (c, bg) => { let v = c; const to = con('#000000', bg) > con('#ffffff', bg) ? '#000000' : '#ffffff'; for (let i = 1; i <= 20 && con(v, bg) < 3.05; i++) v = mix(c, to, i * .05); return v; };
/* over：题目自己换了底色和字色时传进来（句号那版选择题，心和星跟着题目的字走） */
function skin(look, pal, over) {
  const l = T[look] ? look : 'stardust', k = T[l][pal] || T[l].default, o = over || {}, bg = hex(o.bg) ? o.bg : k[0], ink = hex(o.tint) ? o.tint : k[1];
  const own = hex(o.tint) ? o.tint : '', c = v => own && !hex(o.bg) ? own : seen(own || v, bg);
  return Object.assign({ look: l, bg, ink, hp: c(HP), luck: c(l === 'cyber' ? NEON : LUCK), sta: c(l === 'cyber' ? NEON : LUCK), nova: seen(GOLD[l], bg) }, FIX);
}
module.exports = { skin, con, T };
