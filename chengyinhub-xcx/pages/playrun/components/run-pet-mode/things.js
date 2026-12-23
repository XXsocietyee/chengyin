/* 东西的大小，量自原型 props.js（单位同原型：宠物身高约 4.6）。w 就是原型写的那个 w，影子的宽、站多偏、点不点得到都按它算；h 是整个外形，dx 是中心偏了多少；
   k 是摆出来时的缩放；mouth 是口有多高；top 是量玩法时用的高。 */
const { PARTS, RATIO, HELD } = require('./parts.js');
const O = {
  gramo: { w: 8, h: 12.8, dx: .2, k: 1, top: 11 }, telegraph: { w: 9.6, h: 5, dx: 0, k: 1.12, top: 5 },
  clock: { w: 7, h: 17.5, dx: 0, k: .82, top: 17 }, rail: { w: 17, h: 10.8, dx: 0, k: .78, top: 10.5 }, portico: { w: 16, h: 14.7, dx: 0, k: .8, top: 14.6 },
  camera: { w: 6, h: 14, dx: .6, k: 1, top: 13 }, frame: { w: 9.6, h: 11.8, dx: 0, k: 1, top: 11.5 }, mailbox: { w: 5.8, h: 11.6, dx: 0, k: 1, mouth: 8.1, top: 11.6 },
  sign: { w: 8, h: 11.6, dx: 2.9, k: 1, top: 11.6 }, gate: { w: 13.4, h: 12.6, dx: 0, k: .8, top: 15.5 }, tree: { w: 9, h: 14.9, dx: .1, k: .85, top: 15 },
  safe: { w: 9.4, h: 9.7, dx: 0, k: 1, top: 9.8 }, well: { w: 9, h: 11.3, dx: .3, k: 1, top: 11.4 }, meter: { w: 7, h: 12.5, dx: 0, k: 1, top: 12.4 },
  radio: { w: 11, h: 13.5, dx: 0, k: 1, top: 10 }, boat: { w: 15, h: 12.3, dx: .5, k: .72, mouth: 4, top: 11.5 }, seal: { w: 8.4, h: 8.7, dx: 0, k: 1, top: 9 },
  crate: { w: 8.4, h: 5.4, dx: 0, k: 1, mouth: 5, top: 5.4 }, column: { w: 3.4, h: 12, dx: 0, k: 1, top: 12 },
  doll: { w: 6.8, h: 10.4, dx: 0, k: .95, top: 10.4 }, robot: { w: 8.6, h: 13.7, dx: 0, k: .82, top: 13.4 }, projector: { w: 9.6, h: 13.2, dx: 0, k: .82, top: 13 }
};
const UNKNOWN = { w: 8, h: 8, dx: 0, k: 1, top: 8 };
/* 没有东西只有两三个字的站（例如「剪刀」）：字本身就是那样东西 */
function of(leg) {
  if (leg && leg.thing && O[leg.thing]) return O[leg.thing];
  if (leg && leg.word) { const n = String(leg.word).length, u = n > 2 ? 4.6 : 6.4; return { w: u * (n + 32 / 112), h: u * 1.16, dx: 0, k: 1, top: u * 1.16, word: 1 }; }
  return UNKNOWN;
}
/* 图是从远处平着拍的，网页的镜头在 27 外、9.6 高，看到的脚更低、顶更宽。这里是照网页到站那一屏量回来的：[放大多少, 中心偏多少, 底边离地多少]。
   图要是改成用网页那个镜头重拍，这张表就得删掉。 */
const SEAT = { gramo: [1.015, 0.16, -1.44], telegraph: [1.075, -1.45, -1.21], clock: [0.987, -0.2, -1.3], rail: [1.02, 0.37, -1.3], portico: [1.015, 0.05, -1.89], camera: [1.007, 0.39, -1.22], frame: [1.005, 0.04, -0.64], mailbox: [1.012, 0.03, -1.14], sign: [0.997, 0, -0.48], gate: [0.985, 0.11, -1.23], tree: [0.992, 0.15, -0.38], safe: [0.982, -0.33, -1.59], well: [1, 0.02, -1.17], meter: [0.985, -0.21, -0.61], radio: [0.995, -0.14, -0.87], boat: [1.007, 0.43, -1.14], seal: [1.042, 0.05, -1.64], crate: [1.04, -0.3, -0.99], column: [0.97, -0.08, -0.6], doll: [1.01, 0.03, -1.04], robot: [1.01, -0.17, -1.01], projector: [1.01, -0.19, -0.57] };
/* 图占多大、中心偏多少、底边离地多少。没有图的字就是它自己 */
const fit = (o, name) => { const p = PARTS[name], s = SEAT[name] || (p ? [1, p.u[2], p.u[3]] : null); return p ? { w: p.u[0] * s[0], h: p.u[1] * s[0], dx: s[1], y: s[2] } : { w: o.w, h: o.h, dx: o.dx, y: 0 }; };
/* 转的那一处、钟面的中心，跟着图上的转轴走，手指才对得准 */
const SPIN = { gramo: 'arm', sign: 'a', safe: 'dial', well: 'arm', meter: 'knob', radio: 'knob', robot: 'key', projector: 'reel' };
const axis = (k, n) => { const f = fit(null, k), l = PARTS[k].l.find(q => q[0] === n); return [f.dx + (l[1] - .5) * f.w, f.y + (1 - l[2]) * f.h]; };
Object.keys(SPIN).forEach(k => { O[k].spin = axis(k, SPIN[k]); }); O.clock.face = [...axis('clock', 'min'), 3.1];
const PAPER = ['card', 'letter', 'poster', 'sketch', 'notice', 'note', 'ticket'];
/* 图的代号：o: 立着的东西，p: 缺的那块，c: 纸 */
const itemImg = k => (PAPER.indexOf(k) >= 0 ? 'c:' : 'p:') + (k || 'card');
/* 拿在手里、从上面掉下来的那一样真有多大（单位同上）：纸宽 1.95，零件照 HELD 反推，没有图的是 2.4×1.6 的吊牌 */
const itemBox = img => { const k = img.slice(2); if (img[0] === 'c') return [1.95, 1.95]; const h = (HELD[k] || HELD.tag) * 1.6 / HELD.tag; return [h * (RATIO[img] || 1.5), h]; };
module.exports = { O, SPIN, of, fit, itemImg, itemBox };
