// 路线卡那张图怎么坐进它的框：每一站整个看得见，不被切、不进淡出的边，也不压在中缝上。
// 图带着 spots（每一站的圆心和半径，都是图宽图高的几成，lib/card.js 给）；没带的不归这里管
const { freeCanvas } = require('./lib/core/canvas.js');

/* seat(图, 框 {x, y, w, h}, 中缝在哪, 边 {side, top, bottom, rim} 这么宽以内站不许进（rim 是图宽图高的几成，另加）, 一站离中缝至少多远)
   → { x, y, w, h, from: {x, y, w, h} }，from 是用图的哪一块。图先铺满框宽，上下多出来的地裁掉；放不下就一点点缩小。 */
function seat(im, room, fold, { side: ex, top: et, bottom: eb, rim = 0 }, gap) {
  const P = im.spots, up = (k) => Math.min(...P.map((p) => p.y * im.height * k - p.r * im.width * k)), low = (k) => Math.max(...P.map((p) => p.y * im.height * k + p.r * im.width * k)), side = Math.min(...P.map((p) => Math.min(p.x, 1 - p.x) - p.r)) * im.width;
  const full = Math.min(room.w / im.width, room.h / im.height * 1.6); let best = null;
  for (let u = 1; u > .3; u -= .02) {
    const k = full * u, all = im.height * k, h = Math.min(room.h, all), w = im.width * k, y0 = up(k), y1 = low(k);
    if (side * k < ex + rim * w) continue;
    // s：图顶离框顶多远，负的是裁掉了上头那么多
    for (let s = Math.min(0, room.h - all), out = Math.max(0, room.h - all); s <= out + .01; s += Math.max(.5, room.w * .002)) {
      const top = Math.max(0, s), end = top + h; if (y0 + s < top + et + rim * h || y1 + s > end - eb - rim * h) continue;
      const near = Math.min(...P.map((p) => Math.abs(room.y + s + p.y * all - fold) - p.r * w)), off = Math.abs(s - (room.h - all) / 2), q = { x: room.x + (room.w - w) / 2, y: room.y + top, w, h, from: { x: 0, y: (top - s) / k, w: im.width, h: h / k }, near, off };
      if (near >= gap ? !best || best.near < gap || off < best.off : !best || (best.near < gap && near > best.near)) best = q;
    }
    if (best && best.near >= gap) break;
  }
  return best || { x: room.x + (room.w - im.width * room.h / im.height) / 2, y: room.y, w: im.width * room.h / im.height, h: room.h, from: { x: 0, y: 0, w: im.width, h: im.height } };
}

/** 只留用得到的那一块。不用裁就是原来那张；回 {im, off()} */
function cut(im, { from }, make) {
  if (!from || from.h > im.height - 1) return { im, off() {} };
  const c = make(Math.max(1, Math.round(from.w)), Math.max(1, Math.round(from.h)));
  c.getContext('2d').drawImage(im, from.x, from.y, from.w, from.h, 0, 0, c.width, c.height);
  return { im: c, off() { freeCanvas(c); } };
}

module.exports = { seat, cut };
