/* 世界坐标 → 屏幕 → 宠物组的 {x, near}。换算只写在这一处。
   comp 是 <run-ground> 的实例；还没拿到、或者少哪个方法，都当没有，不报错。
   地平线和最近处照 run-pet/space.js 的 duel：.10 和 .96。 */
'use strict';
function petPort(view, comp, say, tall) {
  const hor = view.Y(0.1), foot = view.Y(0.96), call = (m, ...a) => (comp && typeof comp[m] === 'function' ? comp[m](...a) : undefined);
  const here = { d: 0, x: 0 }, toGround = (d, x) => { const s = view.proj(x, 0, -d); return { x: s.x / (view.W / 2) - 1, near: Math.max(0.04, (s.y - hor) / (foot - hor)) }; };
  const o = {
    /* here：现在站在哪（世界坐标，d 是 -z）。谁挪它都走 place，换手的时候才接得上 */
    here, toGround, place: q => { here.d = q.d; here.x = q.x; return call('put', toGround(q.d, q.x)); },
    /* 还没画出来时按站位估一个：身高 530 × near */
    box() {
      const b = call('box'); if (b && b.h > 0) return b;
      const a = o.at(), near = a.near, y = hor + (foot - hor) * near, h = (tall || 530) * near; return { x: view.W / 2 * (1 + a.x), top: y - h, bottom: y, w: h * 0.94, h };
    },
    at: () => call('at') || { x: 0, near: 0.35 },
    say: (t, q) => say(t, q && q.ms), hush: () => say('')
  };
  ['act', 'pose', 'to', 'put', 'shade', 'squash', 'lean', 'enter', 'leave', 'stop', 'glow', 'ripple'].forEach(m => { o[m] = (...a) => call(m, ...a); });
  /* 跳：高矮按世界坐标算，和骰子同一把尺。组件自带的 hop 是按宠物模式那个小个子定的，掷骰这儿会跳到两倍多高，所以自己算好离地多少再交给 raise */
  /* 它这一刻真画出来的样子：哪张图、第几格、压扁和歪了多少。给输赢那段照着补亮，光和身子才对得上。刚换了动作就让它先画，两块画布不差一格 */
  let turned = false; ['act', 'pose'].forEach(m => { const f = o[m]; o[m] = (...a) => { turned = true; return f(...a); }; });
  o.drawn = () => {
    const s = comp && comp._s; if (turned && comp && comp._cv && comp._ctx && comp._frame) { turned = false; comp._frame(); } if (!s || !s.st || !s.st.name) return null;
    return { name: s.st.name, frame: s.st.frame, flip: s.st.flip, im: s.sheets && s.sheets.get(s.st.name), squash: s.body.squash, lean: s.body.lean, tall: s.view ? s.view.tall * Math.max(0.04, Math.min(1.2, o.at().near)) : 0 };
  };
  let y = 0, v = 0, air = false; const lift = h => call('raise', h);
  o.hop = n => { v = 8 + Math.min(n === undefined ? 1 : n, 4) * 1.7; air = true; call('squash', 2.2); };
  o.drop = h => { y = h; v = 0; air = false; const b = o.box(); lift(h * view.f / here.d / Math.max(1, b.h || b.bottom - b.top)); };   // 先挂在半空，step 之前叫 fall 才掉
  o.fall = () => { air = y > 0; };
  o.step = dt => {
    if (!air) return; v -= 34 * dt; y += v * dt; const b = o.box();
    if (y > 0) { lift(y * view.f / here.d / Math.max(1, b.h || b.bottom - b.top)); return; }
    y = 0; air = false; lift(1e-6); lift(0); call('squash', v * 0.22);
  };
  return o;
}
module.exports = { petPort };
