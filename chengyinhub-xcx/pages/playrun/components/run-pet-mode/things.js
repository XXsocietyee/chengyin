/* 东西的大小，量自原型 props.js（单位同原型：宠物身高约 4.6）。w h 是整个外形，dx 是中心偏了多少；
   k 是摆出来时的缩放；spin 是会转的那一处；face 是钟面的中心和半径；mouth 是口有多高；top 是量玩法时用的高。 */
const O = {
  gramo: { w: 9.8, h: 12.8, dx: .2, k: 1, spin: [4.4, 2.2], top: 11 }, telegraph: { w: 9.4, h: 5, dx: 0, k: 1.12, top: 5 },
  clock: { w: 9.4, h: 17.5, dx: 0, k: .82, top: 17, face: [-.85, 7.8, 3.1] }, rail: { w: 17.2, h: 10.8, dx: 0, k: .78, top: 10.5 }, portico: { w: 16, h: 14.7, dx: 0, k: .8, top: 14.6 },
  camera: { w: 6.3, h: 14, dx: .6, k: 1, top: 13 }, frame: { w: 9.6, h: 11.8, dx: 0, k: 1, top: 11.5 }, mailbox: { w: 5.8, h: 11.6, dx: 0, k: 1, mouth: 8.1, top: 11.6 },
  sign: { w: 8.5, h: 11.6, dx: 2.9, k: 1, spin: [0, 9.6], top: 11.6 }, gate: { w: 14, h: 12.6, dx: 0, k: .8, top: 15.5 }, tree: { w: 10, h: 14.9, dx: .1, k: .85, top: 15 },
  safe: { w: 9.6, h: 9.7, dx: 0, k: 1, spin: [-1, 5.4], top: 9.8 }, well: { w: 9.3, h: 11.3, dx: .3, k: 1, spin: [0, 8.4], top: 11.4 }, meter: { w: 6.6, h: 12.5, dx: 0, k: 1, spin: [0, 2.4], top: 12.4 },
  radio: { w: 11, h: 13.5, dx: 0, k: 1, spin: [2.9, 2.6], top: 10 }, boat: { w: 16.4, h: 12.3, dx: .5, k: .72, mouth: 4, top: 11.5 }, seal: { w: 8.4, h: 8.7, dx: 0, k: 1, top: 9 },
  crate: { w: 8.4, h: 5.4, dx: 0, k: 1, mouth: 5, top: 5.4 }, column: { w: 3.4, h: 12, dx: 0, k: 1, top: 12 }
};
const UNKNOWN = { w: 8, h: 8, dx: 0, k: 1, top: 8 };
/* 没有东西只有两三个字的站（例如「剪刀」）：字本身就是那样东西 */
function of(leg) {
  if (leg && leg.thing && O[leg.thing]) return O[leg.thing];
  if (leg && leg.word) { const n = String(leg.word).length, u = n > 2 ? 4.6 : 6.4; return { w: u * n, h: u * 1.16, dx: 0, k: 1, top: u * 1.16, word: 1 }; }
  return UNKNOWN;
}
/* 图的宽高比（M4-b 导出的那一批，斜着看所以和外形不完全一样）。按它画，底边才贴着地 */
const RATIO = { boat: 1.29, camera: 0.46, clock: 0.43, column: 0.34, crate: 1.62, frame: 0.79, gate: 1.04, gramo: 0.76, mailbox: 0.46, meter: 0.59, portico: 1.02, radio: 0.84, rail: 1.46, safe: 0.99, seal: 0.87, sign: 0.71, telegraph: 2.79, tree: 0.66, well: 0.82 };
function size(o, name) { const q = RATIO[name]; if (!q) return [o.w, o.h]; const w = Math.min(o.w, o.h * q); return [w, w / q]; }
const PAPER = ['card', 'letter', 'poster', 'sketch', 'notice', 'note', 'ticket'];
/* 图的代号：o: 立着的东西，p: 缺的那块，c: 纸 */
const itemImg = k => (PAPER.indexOf(k) >= 0 ? 'c:' : 'p:') + (k || 'card');
module.exports = { O, of, size, itemImg };
