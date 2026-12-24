// 合着的书、打开的书、三张脸。材质用分点那屏的同一叠（solid.js），这里只给轮廓和颜色
const { svg, layers, block, mix } = require('../../run-points/engine/solid.js');
const { dress } = require('../../run-points/engine/dress.js');
const BOX = 23;
const OPEN = { x: 12, y: 12, fit: 1, fx: 1, spec: [['M', 5.6, 6.6], ['C', 7.6, 6.2, 9.4, 6.6, 10.8, 7.5], ['L', 10.8, 8.7], ['C', 9.4, 7.8, 7.6, 7.4, 5.6, 7.8], ['Z']],
  d: [['M', 3.6, 5.6], ['C', 6.8, 4.6, 9.8, 5.2, 12, 7], ['C', 14.2, 5.2, 17.2, 4.6, 20.4, 5.6], ['L', 20.4, 17.4], ['C', 17.2, 16.6, 14.2, 17.2, 12, 19], ['C', 9.8, 17.2, 6.8, 16.6, 3.6, 17.4], ['Z']] };
const SHUT = block(11, 14, 1.6), HEAD = block(15, 15, 7.4);
const LIT = '#ffc93c', DIM = '#7d818c', FACE = { ally: '#2fcf80', neutral: '#a9afbd', guarded: '#ff6a5c' }; /* ds-ok 亮着、合着、三种态度 */
const INK = '#14181a'; /* ds-ok 五官和书脊 */
// 画在上面的线，坐标是 23 格见方
const over = (d, a) => `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 23 23' fill='none' stroke='${INK.replace('#', '%23')}' stroke-opacity='${a}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='${d}'/%3E%3C/svg%3E")`;
const LINE = {
  open: over('M11.5 7.2V17M6 10.4L9 10.9M6 13.2L9 13.7M17 10.4L14 10.9M17 13.2L14 13.7', 0.62),
  shut: over('M8.6 5.2V17.8M11.4 9H14.6', 0.62),
  ally: over('M7.4 10.2Q8.4 8.6 9.4 10.2M13.6 10.2Q14.6 8.6 15.6 10.2M7.8 13.4Q11.5 17.4 15.2 13.4', 0.9),
  neutral: over('M8.4 9.4V10.4M14.6 9.4V10.4M8.6 14.6H14.4', 0.9),
  guarded: over('M7 8.2L9.8 9.6M16 8.2L13.2 9.6M8.6 11.2V11.3M14.4 11.2V11.3M8.4 15.8Q11.5 13 14.6 15.8', 0.9),
};
const kept = {};
/** 每样两层：b 立体的底，l 上面的线 */
function pics(look, pal) {
  const id = `${look}/${pal}`;
  if (kept[id]) return kept[id];
  const { light } = dress(look, pal), base = (F, c) => svg(F, layers(c, mix(c, '#ffffff', 0.5), look, light), BOX, BOX); /* ds-ok 高光 */
  const out = { light, open: { b: base(OPEN, LIT), l: LINE.open }, shut: { b: base(SHUT, DIM), l: LINE.shut } };
  Object.keys(FACE).forEach((k) => { out[k] = { b: base(HEAD, FACE[k]), l: LINE[k] }; });
  return (kept[id] = out);
}
module.exports = { pics };
