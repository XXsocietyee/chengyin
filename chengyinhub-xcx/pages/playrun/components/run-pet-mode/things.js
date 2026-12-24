/* 东西的大小，量自原型 props.js（单位同原型：宠物身高约 4.6）。w 就是原型写的那个 w，影子的宽、站多偏、点不点得到都按它算；h 是整个外形，dx 是中心偏了多少；
   k 是摆出来时的缩放；mouth 是口有多高；top 是量玩法时用的高。 */
const { PARTS, TURNED, SIDE, ASK, RATIO, HELD } = require('./parts.js');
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
/* 从哪个角度看，同网页 X.place 的第四个数；30、15、12、0 是哪一套图（parts.js） */
const ROAD = 30, FACE = { turn: 15, code: 15, ask: 12, d20: 15, pose: 30 }, faceOf = play => FACE[play] || 0;
/* 这一套的位置：u 整图，l 会动的层；l、r 是躲猫猫左右两根 */
const VIEW = { 30: PARTS }, ALL = { ...TURNED, 12: { ...TURNED[15], ...ASK }, ...SIDE };
Object.keys(ALL).forEach(v => { VIEW[v] = {}; Object.keys(ALL[v]).forEach(k => { const [u, ...l] = ALL[v][k]; VIEW[v][k] = { u, l: l.map((q, i) => [PARTS[k].l[i][0], ...q]) }; }); });
/* 图占多大、中心偏多少、底边离地多少。没有图的字就是它自己 */
const fit = (o, name, v) => { const p = VIEW[v || (v === 0 ? 0 : ROAD)][name]; return p ? { w: p.u[0], h: p.u[1], dx: p.u[2], y: p.u[3] } : { w: o.w, h: o.h, dx: o.dx, y: 0 }; };
/* 转的那一处在东西身上的 [右, 高, 前]，抄自 props.js 的 spin；钟面没有原值，才量图上的转轴 */
const SPIN = { gramo: [2.75, 2.3, .4], sign: [0, 9.6, 0], safe: [-1, 5.4, 3.3], well: [0, 8.4, 0], meter: [0, 2.4, 2.3], radio: [2.9, 2.6, 2.6], robot: [4.1, 5.6, 0], projector: [-2.1, 10.4, .4] };
const axis = (k, n, v) => { const f = fit(null, k, v), l = VIEW[v][k].l.find(q => q[0] === n); return [f.dx + (l[1] - .5) * f.w, f.y + (1 - l[2]) * f.h]; };
/* 自己发光的那一面，在路上那套图里：[正中 x, 正中 y, 半径（都按图宽、图高、图宽的几分之几）]。远处的雾压不下去，见 run-ground/things.js 的 haze */
O.clock.lamp = [.466, .541, .275];
O.clock.face = [...axis('clock', 'min', 0), 3.1];
const PAPER = ['card', 'letter', 'poster', 'sketch', 'notice', 'note', 'ticket'];
/* 图的代号：o: 立着的东西，p: 缺的那块，c: 纸 */
const itemImg = k => (PAPER.indexOf(k) >= 0 ? 'c:' : 'p:') + (k || 'card');
/* 拿在手里、从上面掉下来的那一样真有多大（单位同上）：纸宽 1.95，零件照 HELD 反推，没有图的是 2.4×1.6 的吊牌 */
/* 按钮里那张图占多少、偏右偏下百分之几，量自网页 PROPS.pic */
const FILL = { crank: [.89], knob: [.75, 0, -1], hand: [.83, 3, -3], rope: [.76, 2, 1], wing: [.84], film: [.84, 2, 1], lens: [.8, 0, 1], stamp: [.88], key: [.8, -4, 4], leaf: [.72, 1, 7], bulb: [.8, 0, 1], bucket: [.81, 0, 2], brush: [.81, -3, -3], coin: [.83, 0, 1], windkey: [.88], needle: [.82, -1, -1], tag: [.87] };
const picFit = k => { const [z, x, y] = FILL[k] || [.82]; return 'transform:translate(' + (x || 0) + '%,' + (y || 0) + '%) scale(' + z + ')'; };
const itemBox = img => { const k = img.slice(2); if (img[0] === 'c') return [1.95, 1.95]; const h = (HELD[k] || HELD.tag) * 1.6 / HELD.tag; return [h * (RATIO[img] || 1.5), h]; };
module.exports = { O, SPIN, VIEW, ROAD, faceOf, of, fit, itemImg, itemBox, picFit };
