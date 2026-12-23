/* 世界坐标 → 屏幕 → 宠物组的 {x, near}。换算只写在这一处。
   comp 是 <run-ground> 的实例；还没拿到、或者少哪个方法，都当没有，不报错。
   地平线和最近处照 run-pet/space.js 的 duel：.10 和 .96。 */
'use strict';
function petPort(view, comp, say) {
  const hor = view.Y(0.1), foot = view.Y(0.96), call = (m, ...a) => (comp && typeof comp[m] === 'function' ? comp[m](...a) : undefined);
  const here = { d: 0, x: 0 }, toGround = (d, x) => { const s = view.proj(x, 0, -d); return { x: s.x / (view.W / 2) - 1, near: Math.max(0.04, (s.y - hor) / (foot - hor)) }; };
  const o = {
    /* here：现在站在哪（世界坐标，d 是 -z）。谁挪它都走 place，换手的时候才接得上 */
    here, toGround, place: q => { here.d = q.d; here.x = q.x; return call('put', toGround(q.d, q.x)); },
    /* 还没画出来时按站位估一个：身高 530 × near */
    box() {
      const b = call('box'); if (b && b.h > 0) return b;
      const a = o.at(), near = a.near, y = hor + (foot - hor) * near, h = 530 * near; return { x: view.W / 2 * (1 + a.x), top: y - h, bottom: y, w: h * 0.94, h };
    },
    at: () => call('at') || { x: 0, near: 0.35 },
    say: (t, q) => say(t, q && q.ms), hush: () => say('')
  };
  ['act', 'pose', 'to', 'put', 'shade', 'hop', 'squash', 'lean', 'enter', 'leave', 'stop', 'glow', 'ripple'].forEach(m => { o[m] = (...a) => call(m, ...a); });
  return o;
}
module.exports = { petPort };
