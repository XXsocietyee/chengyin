// 这一屏的颜色：三样的字色、亮纸不亮纸、把手上的箭头。亮纸是哪几张照网页量到的（stage.js 的 data-tone）
const tone = require('../../run-open/engine/tone.js');
const { TINT, mix, layers, block, svg } = require('./solid.js'), { pics, G, HAND } = require('./dust.js');
const LIGHT = { stardust: ['white'], paper: ['red', 'yellow', 'blue', 'white'], survival: ['white'], cyber: [] };
const kept = {};
/** 同一套只算一次 */
function dress(look, pal) { const id = look + pal; return kept[id] || (kept[id] = make(look, pal)); }
function make(look, pal) {
  const s = tone.skin(look, pal), light = LIGHT[s.look].includes(s.pal), T = TINT[light ? 'light' : 'dark'], hex = c => c.replace('#', '%23');
  /* 亮纸上的数字用深两成的同色，不描边也有 3 倍对比 */
  const own = Object.keys(T).map(k => `--rp-${k}:${light ? mix(T[k][0], '#000000', 0.2) : T[k][1]}`).join(';'); /* ds-ok 压深 */
  /* 把手：同一叠材质，颜色用这一套的字色；里面左右各一个箭头，哪边动不了哪边淡。外面只留影子（城市那套留光），边上不留圈 */
  const neon = s.look === 'cyber', skin = layers(s.ink, light ? mix(s.ink, '#ffffff', 0.25) : '#ffffff', s.look, light).filter(l => neon || (l.w ? l.c === '#000000' : l.c !== '#ffffff' && !l.d && (l.z || l.x || l.y))).map(l => (l.to && !neon ? { ...l, to: Array.isArray(l.to) && l.to, z: 1, x: 0, y: 0 } : l)); /* ds-ok 把手的亮处 */
  const hand = svg(block(...HAND), skin, 44 / G, 76 / G), grip = { id: look + pal, skin, bg: s.bg };      // grip：画布上那两根用
  const arrow = d => `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 16' fill='none' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='${d}' stroke='${hex(s.bg)}' stroke-width='2.8'/%3E%3C/svg%3E")`;
  return { light, grip, hand, arrows: [arrow('M8 3.5L3.5 8 8 12.5'), arrow('M4 3.5L8.5 8 4 12.5')], pics: pics(s.look, light), vars: tone.vars(look, pal) + ';' + own };
}
module.exports = { dress, LIGHT };
