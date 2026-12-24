// 玩家拍的照片在页上的哪儿：点到了就放大看。框和各套画那一面的摆法一致（<套>-stop.js），改了那边这里要跟。只有数，不碰 wx
const { LIFT, RAD, pose, fold } = require('./kit.js');

// 一面里每张图的框 [左, 上, 宽, 高]，都是这一面的几成
function boxes(look, face, up) {
  if (face.wide) return up ? [[0, 0, 1, 1]] : [];
  const n = face.stops.length, city = look === 'cyber', w = n > 1 ? (look === 'stardust' ? .485 : city || look === 'survival' ? .43 : .44) : city ? .632 : look === 'survival' ? .54 : .58;
  const left = (i) => (n > 1 ? (city || look === 'stardust' ? !i : look === 'paper' ? !!(i ^ (up ? 1 : 0)) : !!i !== up) : city ? !up : up);
  return face.stops.map((s, i) => [left(i) ? 0 : 1 - w, i / n, w, 1 / n]);
}
/* 屏上一点 → 那张照片的地址，没点到是空。at 摊开的是第几个跨页，book.sheets 是盖章那一页；content 是 model.js 的 contents，trip 里有地址 */
function hit({ look, book, content, trip, at, x, y, sw, sh }) {
  const { Z, F } = book, P = pose(1, 0, Z), A = LIFT * RAD, n = book.sheets || 0;
  const inside = (up, pts) => { const q = pts.map(([a, b]) => P.go(up ? fold(a, b, 0, A) : [a, b, 0], F.s)), X = q.map((p) => p[0] + F.open[0] + sw / 2), Y = q.map((p) => p[1] + F.open[1] + sh / 2); return x >= Math.min(...X) && x <= Math.max(...X) && y >= Math.min(...Y) && y <= Math.max(...Y); };
  if (at === n && !content.here) { const q = book.things.find((t) => /^photo-?\d/.test(t.id) && inside(true, [[t.x - t.w / 2, t.y - t.h / 2], [t.x + t.w / 2, t.y + t.h / 2]])); return q ? (trip.photos[Number(/\d+/.exec(q.id)[0])] || {}).url || '' : ''; }
  const p = at < n ? content.pages[at] : at === n ? content.here : content.tail[at - n - 1]; if (!p || !p.up.stops) return '';
  for (const up of [true, false]) {
    const face = up ? p.up : p.down, i = boxes(look, face, up).findIndex(([l, t, w, h]) => { const a = (l - .5) * Z.W, b = (l + w - .5) * Z.W, far = (v) => (up ? 1 - v : v) * Z.H; return inside(up, [[a, far(t)], [b, far(t)], [a, far(t + h)], [b, far(t + h)]]); });
    if (i >= 0) return face.stops[i].mine ? face.stops[i].url || '' : '';
  }
  return '';
}

module.exports = { boxes, hit };
