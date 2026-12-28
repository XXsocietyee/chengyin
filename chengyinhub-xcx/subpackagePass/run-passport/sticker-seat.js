'use strict';
// 坐标以中缝为零。印站名的上页让贴纸靠上，旋转后的白边也不能压字。
module.exports = function seat(W, im, printed, track) {
  const ratio = im.height / im.width;
  if (!printed) return { x: Math.min(.85 * W, W - 48.5), y: Math.min(-.19 * W, -97 * .64), w: 97, h: 97 * ratio };
  const size = Math.min(97, W * .235);
  if (track) {
    // 城市的折线有时从右向左。沿右侧找最近的空隙，再缩小。
    const labels = track.nodes.map(q => {
      const picture = track.pic && q.last;
      const half = Math.min(q.w, [...q.name].length * track.f) / 2;
      const rows = half * 2 < q.w ? 1 : 2;
      const depth = picture ? track.f * 1.5 : .028 * W + track.f * 1.2 * rows;
      return { x: q.x, half, top: q.y - (q.above ? depth : 0), bottom: q.y + (q.above ? 0 : depth) };
    });
    for (let w = size; w >= W * .06; w -= 3) {
      const h = ratio * w, pad = h / 2 + w * .06, side = w / 2 + h * .06;
      for (let x = W - side; x >= W * .62; x -= 4) {
        for (let y = -pad; y - pad >= -W / 1.63; y -= 2) {
          if (labels.every(q => Math.abs(q.x - x) > side + q.half ||
            y + pad < q.top || y - pad > q.bottom)) return { x, y, w, h };
        }
      }
    }
  }
  return { x: .85 * W, y: -.424 * W, w: size, h: size * ratio };
};
