/* 原型用的是三维单位（离镜头 d、左右 x、高 y），这里换成 run-pet/space.js 的 {x, near}。
   高和离地的高都用「几个宠物身高」表示：scale=1 就和站在同一处的宠物一样高。这样换画布、换机型都不用改。 */
const space = require('../run-pet/space.js');
const EYE = 9.6, NEAREST = 1.15;   // space.toScreen 只认到 1.2
const PLAY = 'play', playOf = pu => PLAY + ':' + Math.round(pu * 1000) / 1000;   // 小游戏用的镜头；每个玩法里宠物多大由 pu 定
const END = playOf(4.1);   // 玩完那一屏
function make(w, h, name) {
  const v = space.view(name || PLAY, w, h), f = 603 * Math.max(.72, h / 844), foot = v.foot - v.hor;
  return { mode: name || PLAY, w, h, f, hor: v.hor, foot: v.foot, tall: v.tall, d1: EYE * f / foot, pu: v.tall * EYE / foot, row: (h - 350), wide: d => w * d / f };
}
const nearOf = (c, d) => c.d1 / d;
const distY = (c, y) => EYE * c.f / Math.max(8, y - c.hor);
const distRow = (c, r) => distY(c, 200 + c.row * r);     // 原型里的 X.dist(X.Y(r))
const at = (c, d, x) => ({ x: x * c.f / d / (c.w / 2), near: nearOf(c, d) });
const px = (c, d, x, y) => ({ x: c.w / 2 + x * c.f / d, y: c.hor + (EYE - (y || 0)) * c.f / d });
const toX = (c, sx, d) => (sx - c.w / 2) * d / c.f;
/* 一样东西：离镜头 d、左右 x、离地 y、宽 w 高 h（原型单位）→ {x, near, scale, wide, lift} */
function put(c, d, x, y, w, h) {
  const k = c.f / d, n = nearOf(c, d), nn = Math.min(NEAREST, n), t = c.tall * nn, foot = c.hor + (c.foot - c.hor) * nn, bottom = c.hor + (EYE - y) * k;
  return { x: x * k / (c.w / 2), near: nn, scale: h * k / t, wide: w * k / t, lift: (foot - bottom) / t };
}
/* put() 的结果 → 屏幕上的方框，css px */
function box(c, o) { const t = c.tall * o.near, w = (o.wide || 0) * t, h = (o.scale || 0) * t, y = c.hor + (c.foot - c.hor) * o.near - (o.lift || 0) * t; return { x: c.w / 2 * (1 + o.x), y, w, h, left: c.w / 2 * (1 + o.x) - w / 2, top: y - h }; }
/* 矮屏上宠物占得宽：东西往右让，让不开再缩一点。left 是宠物右边缘的 px，w 是东西多宽，dx 是它的中心偏右多少 → [x, 缩多少] */
function room(c, left, d, x, w, dx) { if (c.h >= 700) return [x, 1]; const L = toX(c, left, d), R = c.w * d / c.f / 2 - .3, k = Math.max(.72, Math.min(1, (R - L) / w)); return [Math.min(R - w * k / 2, Math.max(x + dx, L + w * k / 2)) - dx * k, k]; }
module.exports = { PLAY, END, playOf, room, box, EYE, make, nearOf, distY, distRow, at, px, toX, put };
