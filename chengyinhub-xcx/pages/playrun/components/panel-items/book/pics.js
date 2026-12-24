// 合着的书、打开的书。材质用分点那屏的同一叠（solid.js），这里只给轮廓和颜色
const { svg, layers, block, mix } = require('../../run-points/engine/solid.js');
const { dress } = require('../../run-points/engine/dress.js');
const BOX = 23;
const OPEN = { x: 12, y: 12, fit: 1, fx: 1, spec: [['M', 5.6, 6.6], ['C', 7.6, 6.2, 9.4, 6.6, 10.8, 7.5], ['L', 10.8, 8.7], ['C', 9.4, 7.8, 7.6, 7.4, 5.6, 7.8], ['Z']],
  d: [['M', 3.6, 5.6], ['C', 6.8, 4.6, 9.8, 5.2, 12, 7], ['C', 14.2, 5.2, 17.2, 4.6, 20.4, 5.6], ['L', 20.4, 17.4], ['C', 17.2, 16.6, 14.2, 17.2, 12, 19], ['C', 9.8, 17.2, 6.8, 16.6, 3.6, 17.4], ['Z']] };
const SHUT = block(11, 14, 1.6);
const LIT = '#ffc93c', DIM = '#7d818c'; /* ds-ok 亮着、合着 */
const INK = '#14181a'; /* ds-ok 书脊 */
// 画在上面的线，坐标是 23 格见方
const over = (d, a) => `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 23 23' fill='none' stroke='${INK.replace('#', '%23')}' stroke-opacity='${a}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='${d}'/%3E%3C/svg%3E")`;
const LINE = {
  open: over('M11.5 7.2V17M6 10.4L9 10.9M6 13.2L9 13.7M17 10.4L14 10.9M17 13.2L14 13.7', 0.62),
  shut: over('M8.6 5.2V17.8M11.4 9H14.6', 0.62),
};
const kept = {};
/** 每样两层：b 立体的底，l 上面的线 */
function pics(look, pal) {
  const id = `${look}/${pal}`;
  if (kept[id]) return kept[id];
  const { light } = dress(look, pal), base = (F, c) => svg(F, layers(c, mix(c, '#ffffff', 0.5), look, light), BOX, BOX); /* ds-ok 高光 */
  const out = { light, open: { b: base(OPEN, LIT), l: LINE.open }, shut: { b: base(SHUT, DIM), l: LINE.shut } };
  return (kept[id] = out);
}
module.exports = { pics };
