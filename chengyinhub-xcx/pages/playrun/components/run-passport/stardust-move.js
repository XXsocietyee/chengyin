// 几本一样的动作：从半空落到桌上、纸翻过去、合上以后退到票的背后。只有数，几点开始几点停只读 times.js。
// 从网页 book.js 的 fall、lift、home，book-bg.js 的 drop，core.js 的 hand 搬来
const { LIFT, clamp, mix, smooth, pose } = require('./kit.js');
const T = require('./times.js');

const FLAT = 180 - LIFT - .6; // 翻过去的纸落平是几度
const u01 = (t, a, b) => clamp((t - a) / (b - a)), out3 = (u) => 1 - (1 - u) ** 3, io = (u) => (u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2);
const lift = (u) => (u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 2.6 / 2); // 慢慢揭起来，中间快，落平前收住
const jolt = (t, a, h) => (t > a ? Math.exp(-(t - a) / h) : 0);

// 影子一直在它要落的地方，越来越小、越来越实；碰到桌面顿一下。[x, y, 弧度, 高]
function drop(t) {
  const { shade, land } = T.pass, u = u01(t, shade, land), v = 1 - u * u, g = t - land;
  return [-250 * v, -500 * v, -.16 * v + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? (g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0) : 600 * v];
}
// 半空那一格的镜头：flat 是桌面自己的，不跟着书动
function falling(t, Z, F) {
  const q = drop(t), P0 = pose(0, 0, Z), c = Math.cos(q[2]), s = Math.sin(q[2]), R = P0.R.map((r) => [r[0] * c + r[1] * s, -r[0] * s + r[1] * c, r[2]]), j = jolt(t, T.pass.land, 55);
  const cam = { R, M: new Float32Array([0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])), s: F.s0, tr: R.map((_, i) => -(P0.R[i][0] * q[0] + P0.R[i][1] * q[1] + P0.R[i][2] * q[3])), c: F.shut };
  return { cam, flat: P0.M, fall: q, mv: { x: 0, y: 5 * j * Math.cos((t - T.pass.land) / 22), k: 1 - .007 * j } };
}
// 票夹正中那张票在哪
function ticket(sw, sh) { const w = Math.min(300, 300 * sw / 390, (sh - 248) / 1.5), h = w * 1.5; return { x: (sw - w) / 2, y: Math.min(Math.max(sh / 2 - h * .478, 148), sh - h - 100), w, h }; }
// 封面越盖越快，碰到底弹起一点点，停住半拍，再退到票的背后。q 翻开几成、v 镜头、a 上片几度、go 退了几成
function closing(t, { sw, sh }, F) {
  const O = T.home, c = u01(t, 0, O.shut), q = 1 - c ** 2.3 * (1.45 - .45 * c), g = t - O.shut, j = jolt(t, O.shut, 75), go = io(u01(t, ...O.go)), k = ticket(sw, sh), s = mix(1, k.w / sw, go);
  return {
    q, v: 1 - io(u01(t, 0, O.shut + 40)), a: mix(180, LIFT, q) - (g > 0 ? 2.2 * Math.sin(u01(g, 0, 150) * Math.PI) : 0), go,
    mv: { x: (k.x + k.w / 2 - sw / 2 - F.shut[0]) * go, y: (k.y + k.h * .40 - sh / 2 - F.shut[1] * s) * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) },
  };
}
// 清点的东西落到哪了：t 从 640 起，照各样自己排的先后。lift 离纸多高，on 看得见几成，还滚着的骰子换图
const lying = (list, t) => list.map((q) => { const u = u01(t, q.at, q.at + 270), v = u01(t, q.at, q.at + 620); return { ...q, t: q.roll && v < 1 ? q.roll[Math.min(q.roll.length - 1, Math.floor((1 - (1 - v) ** 2) * q.roll.length))] : q.t, lift: u >= 1 ? 0 : (1 - u * u) * 170, on: u01(u, 0, .16) }; });

module.exports = { FLAT, u01, out3, io, lift, drop, falling, ticket, closing, lying, smooth };
