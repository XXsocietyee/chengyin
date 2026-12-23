// 题里用的颜色。底、字、强调色从 playrun/skins 取，其余按原型 kit/core.js 的 theme() 算出来。
const { skin } = require('../../skins/index.js');
const { lum, mixHex } = require('./_stub-u.js');

const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Noto Sans SC", sans-serif';
const KAI = '"CY WenKai", "Kaiti SC", STKaiti, "Songti SC", "Noto Serif SC", serif';
// 城市主题灯管的颜色，跟配色走
const NEON = { default: '#ff4a63', white: '#ff5a4a', blue: '#ff4f8b', red: '#ffb03a', yellow: '#ff6a3d' };

// → { mat, pal, bg, ink, k, acc, gold, lt, face, neon, veil }
// k 比 ink 更重一点，画实物上的字；lt 浅底；veil 盖在故事背景上的那层，'transparent' 就是不盖
function colors(look, pal) {
  const s = skin(look, pal);
  const bg = s.bg.toLowerCase();
  const ink = s.ink.toLowerCase();
  const lt = lum(bg) > 0.5;
  let veil = 'transparent';
  if (s.look === 'cyber') veil = `${bg}e0`;
  if (s.look === 'survival') veil = bg + (lt ? 'a6' : '99');
  return {
    mat: s.look,
    pal: s.pal,
    bg,
    ink,
    k: lt ? mixHex(ink, '#0c0a08', 0.55) : mixHex(ink, '#ffffff', 0.25),
    acc: s.acc.toLowerCase(),
    gold: lt ? '#B8842B' : '#EDBB5C',
    lt,
    face: s.look === 'paper' ? KAI : SANS,
    neon: NEON[s.pal],
    veil,
  };
}

module.exports = { colors, NEON };
