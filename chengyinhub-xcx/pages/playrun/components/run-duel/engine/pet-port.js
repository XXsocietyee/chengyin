/* 世界坐标 → 屏幕 → 宠物组的 {x, near}。换算只写在这一处。
   comp 是 <run-ground> 的实例；还没拿到、或者少哪个方法，都当没有，不报错。
   地平线和最近处照 run-pet/space.js 的 duel：.10 和 .96。 */
'use strict';
const { paint } = require('../../run-pet/painter.js'), { dent } = require('../../run-pet/body.js'), { stroll, HAND } = require('./ease.js'), { reach, inside, EDGE, LEAST } = require('./reach.js');
/* who：哪一只；lens()：镜头现在放大到哪；top：这一只到头顶是几个身高（run-pet/pets.js）；tall：站在最近处有几个像素高（run-duel/index.js 的 TALL） */
function petPort(view, comp, say, top, tall, who, lens, still) {
  const hor = view.Y(0.1), foot = view.Y(0.96), call = (m, ...a) => (comp && typeof comp[m] === 'function' ? comp[m](...a) : undefined);
  const here = { d: 0, x: 0 }, toGround = (d, x) => { const s = view.proj(x, 0, -d); return { x: s.x / (view.W / 2) - 1, near: Math.max(0.04, (s.y - hor) / (foot - hor)) }; };
  /* 要站的地方按现在这个动作有多宽收进屏里。换动作那一格手就张开了，位置跟着图同一格换；收手以后慢慢还回去 */
  let raw = null, r = reach(who, 'idle'), from = r, to = r, k = 1, was = '', fat = 1.02, tip = 0;
  const wide = n => { const q = reach(who, n); if (q.join() === to.join()) return; from = r; to = q; k = still || q[0] > r[0] || q[1] > r[1] ? 1 : 0; if (k) r = to; };
  /* 身子压扁会变宽、歪了会往外探：马上让，让出去的慢慢收，不跟着一颤一颤 */
  const sway = dt => { const b = comp && comp._s && comp._s.body; if (!b) return; const q = b.squash, e = Math.exp(-dt / 500), w = Array.isArray(q) ? q[0] : 1 - Math.max(-0.4, q || 0) * 0.7; fat = Math.max(w, 1.02, 1 + (fat - 1) * e); tip = Math.max(Math.abs(b.lean || 0) * 0.5, tip * e); };
  /* 张着手、个头又大，屏里没多少余地：往下一缩就轻一点，不然一缩就宽出去 */
  const soft = v => (v < 0 ? v * Math.max(0.2, Math.min(1, ((view.W - 20) / ((r[0] + r[1]) * (tall || 530) * o.at().near) - 1) / 0.25)) : v);
  /* 推下去的那一刻就按最宽的时候让好（还没弹回来的那点也算上）：身子两三格就压到底，等看见它宽了再让就晚一格 */
  const push = v => { const a = soft(v), b = comp && comp._s && comp._s.body; if (a < 0 && !still) fat = Math.max(fat, 1 + Math.min(0.4, -dent(a) - Math.min(0, (b && +b.squash) || 0)) * 0.7); return a; };
  const stand = () => { const q = inside(raw, tall || 530, r, view.W, lens && lens(), fat, tip), s = `${q.x.toFixed(4)}/${q.near.toFixed(4)}`; if (s === was) return undefined; was = s; return call('put', q); };
  const o = {
    /* 每帧画以前叫一次：动作换了、镜头动了，跟着收 */
    fit(dt) { if (!raw) return; if (k < 1) { k = Math.min(1, k + dt / 320); const e = k * k * (3 - 2 * k); r = [0, 1].map(i => from[i] + (to[i] - from[i]) * e); } sway(dt); stand(); },
    /* 走到 d 那么近，从屏边到 to 放不放得下：放不下就小一点（站远一点），返回小到几成 */
    slim: (d, to) => { const q = reach(who, 'walkf'); return Math.max(LEAST, Math.min(1, (to - EDGE - 6) / ((q[0] + q[1]) * (tall || 530) * toGround(d, 0).near))); },
    /* here：现在站在哪（世界坐标，d 是 -z）。谁挪它都走 place，换手的时候才接得上 */
    gain: true,   // shade 认 gain：灯照得比原图还亮的那一份它自己叠
    here, toGround, place: q => { here.d = q.d; here.x = q.x; raw = toGround(q.d, q.x); return stand(); },
    /* 还没画出来时按站位估一个：身高 530 × near */
    box() {
      const b = call('box'); if (b && b.h > 0) return b;
      const a = o.at(), near = a.near, y = hor + (foot - hor) * near, h = (tall || 530) * near; return { x: view.W / 2 * (1 + a.x), top: y - h, bottom: y, w: h * 0.94, h };
    },
    at: () => call('at') || { x: 0, near: 0.35 },
    say: (t, q) => say(t, q && q.ms), hush: () => say('')
  };
  ['act', 'pose', 'to', 'put', 'shade', 'squash', 'lean', 'enter', 'leave', 'stop', 'glow', 'ripple', 'cover', 'far', 'focus', 'damp', 'dip'].forEach(m => { o[m] = (...a) => { if (m === 'act' || m === 'pose') wide(a[0]); if (m === 'put' || m === 'to') { raw = null; was = ''; } if (m === 'squash') a[0] = push(a[0]); return call(m, ...a); }; });
  /* 抬头：把头那一块往上提，up 0～1，x 往左右偏一点。和摸它用的是同一套，不换图、不挪脚，影子不动；给 null 就松开 */
  o.nod = (up, x) => { const b = comp && comp._s && comp._s.body; if (!b || typeof b.drag !== 'function') return; if (up === null) b.loose(); else b.drag(0, 0.74, (x || 0) / 3.2, 0.085 * up / 3.2, false); };
  /* 跳：高矮按世界坐标算，和骰子同一把尺。组件自带的 hop 是按宠物模式那个小个子定的，掷骰这儿会跳到两倍多高，所以自己算好离地多少再交给 raise */
  /* 输赢那段两块画布要同一格出：地面自己的循环先歇着，由这边每帧叫它画一次，光照着它刚画好的那一格补。lead 一次，直到整场收掉 */
  let leading = false, fresh = false; const can = () => comp && comp._s && comp._cv && comp._ctx && typeof comp._frame === 'function' && typeof comp.rest === 'function';
  o.lead = on => { if (on && !can()) return; if (leading !== !!on) { leading = !!on; fresh = false; call('rest', leading); } };
  o.sync = () => { if (!leading || fresh || !can() || comp._hid) return; fresh = true; comp._s.resume(); comp._frame(); };
  o.next = () => { fresh = false; };
  /* 它这一刻真画出来的样子：哪张图、第几格、压扁和歪了多少 */
  o.drawn = () => {
    o.sync(); const s = comp && comp._s; if (!s || !s.st || !s.st.name) return null;
    return { name: s.st.name, frame: s.st.frame, flip: s.st.flip, prev: s.st.prev || null, mix: s.st.mix, im: s.sheets && s.sheets.get(s.st.name), squash: s.body.squash, lean: s.body.lean, tall: s.view ? s.view.tall * Math.max(0.04, Math.min(1.2, o.at().near)) : 0 };
  };
  /* 收场：台上这只走到右下角、变小，和那一只对上。地面的循环歇着，由这边画：地面照旧画、越来越淡，宠物用它自己的图和动作，只是站在哪、多大由这边说。
     from(t) 还没开始走时地面已经淡了多久；end() 给终点 {x, bottom, h}，和 run-pet 的 box() 一样；每格重问，镜头还在收 */
  let go = null;
  o.walk = (end, faded) => {
    const s = comp && comp._s; if (go || !can() || !comp._f || !s.st || !s.st.name || !s.sheets || !s.sheets.get(s.st.name)) return false; const b = o.box(), e = end(); if (!(b.h > 0 && e.h > 0)) return false;
    leading = false; call('rest', true); go = { t: 0, x: b.x, y: b.bottom, h: b.h, end, faded: faded || 0 }; y = 0; air = false; lift(0); s.shade(null); s.act('walkr', HAND - 60, { flip: e.x < b.x }); s.put({ x: 40, near: o.at().near }); return true;
  };
  /* 返回真：走到了 */
  o.stride = ms => {
    if (!go || !can()) return false; go.t += ms; const s = comp._s, c = comp._ctx, f = comp._f, W = comp._w, u = Math.min(1, go.t / HAND), k = stroll(u), e = go.end(), at = go.now = { x: go.x + (e.x - go.x) * k, bottom: go.y + (e.bottom - go.y) * k, h: go.h + (e.h - go.h) * k };
    s.resume(); s.frame(); c.setTransform(f.k, 0, 0, f.k, 0, -f.top * f.k); c.globalAlpha = 1; c.clearRect(0, f.top, W, f.h); const left = 1 - Math.min(1, (go.faded + go.t) / HAND);
    if (left > 0.01) { s.paint(c); c.save(); c.globalCompositeOperation = 'destination-in'; c.globalAlpha = left; c.fillRect(0, f.top, W, f.h); c.restore(); }
    c.globalAlpha = 1; paint(c, s.st, s.sheets, { x: at.x, y: at.bottom, tall: at.h / (top || 0.98) }, { shadow: 0.9 }); if (u < 1 || go.done) return false; go.done = true; return true;
  };
  Object.defineProperty(o, 'walking', { get: () => go && (go.now || { x: go.x, bottom: go.y, h: go.h }) });
  let y = 0, v = 0, air = false; const lift = h => call('raise', h);
  o.hop = n => { v = 8 + Math.min(n === undefined ? 1 : n, 4) * 1.7; air = true; call('squash', 2.2); };
  o.drop = h => { y = h; v = 0; air = false; const b = o.box(); lift(h * view.f / here.d / Math.max(1, (b.bottom - b.top) / (top || 0.98))); };   // 先挂在半空，step 之前叫 fall 才掉
  o.fall = () => { air = y > 0; };
  o.step = dt => {
    if (!air) return; v -= 34 * dt; y += v * dt; const b = o.box();
    if (y > 0) { lift(y * view.f / here.d / Math.max(1, (b.bottom - b.top) / (top || 0.98))); return; }
    y = 0; air = false; lift(1e-6); lift(0); call('squash', push(v * 0.22));
  };
  return o;
}
module.exports = { petPort };
