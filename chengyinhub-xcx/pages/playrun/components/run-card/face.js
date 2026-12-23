/* 卡面颜色：页面色和骰子色都从 playrun/skins 取，这里只加卡片自己的那一层底。 */
const { skin, mix, contrast } = require('../../skins/index.js');

/* 末世的网页卡是毛玻璃盖在天上，分享图里没有天，取盖上去以后的结果色（量自跑起来的原型） */
const SKY = { default: ['#3a4354', '#343b4a'], red: ['#5f7892', '#546e87'], yellow: ['#5079ae', '#5f83b6'], blue: ['#708299', '#60758f'], white: ['#bcc0bd', '#b5bab8'] };
const SKY_INK = '#f2f5f4';
const SHAPE = { stardust: ['radial', 22], paper: ['flat', 6], survival: ['down', 22], cyber: ['slant', 14] };

const dieBase = (look, pal) => skin(look, pal).die;

function ground(c) {
  if (c.look === 'stardust') return c.light ? ['#ffffff', '#e4e7ed'] : ['#1d1f26', '#08080a'];
  if (c.look === 'paper') { const f = mix(c.bg, '#ffffff', 0.1); return [f, f]; }
  if (c.look === 'survival') return SKY[c.pal];
  return [mix(c.bg, c.acc2, 0.2), mix(c.bg, c.bg, 0)];
}
function cardBase(look, pal) {
  const c = skin(look, pal);
  const glass = c.look === 'survival' && !c.light;
  return { look: c.look, bg: c.bg, pageInk: c.ink, kick: contrast(mix(c.bg, c.ink, 0.8), c.bg) >= 4.5 ? 0.8 : 1, ink: glass ? SKY_INK : c.ink, mute: glass ? mix(SKY_INK, SKY.default[1], 0.1) : c.mute, acc: c.acc, face: ground(c), shape: SHAPE[c.look][0], radius: SHAPE[c.look][1] };
}

module.exports = { dieBase, cardBase };
