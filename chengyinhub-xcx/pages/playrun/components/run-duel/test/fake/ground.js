/* 地面加宠物的替身：方法和 ../run-ground 一样（run-pet/API.md），位置换算照 run-pet/space.js 的 duel。
   在 node 里只记指令；给了 el（浏览器里的一块 div）就画一个同样大小的色块加动作名，不画新形象。 */
'use strict';
function ground(W, H, el) {
  const Y = r => 200 + (H - 350) * r, hor = Y(0.1), foot = Y(0.96), tall = 530 * Math.max(0.62, Math.min(1.05, H / 844)), log = [], s = { x: -0.2, near: 0.35, act: 'idle', dark: 0, rim: 0, color: '' };
  const put = (n, ...a) => { log.push([n, ...a]); if (log.length > 4000) log.splice(0, 2000); draw(); }, box = () => { const y = hor + (foot - hor) * s.near, h = tall * s.near; return { x: W / 2 * (1 + s.x), top: y - h, bottom: y, w: h * 0.94, h }; };
  const draw = () => { if (!el) return; const b = box(); el.style.cssText = `position:absolute;left:${b.x - b.w / 2}px;top:${b.top}px;width:${b.w}px;height:${b.h}px;border-radius:24px;background:#e8762c;color:#fff;font:14px sans-serif;display:flex;align-items:center;justify-content:center;filter:brightness(${1 - s.dark * 0.8});box-shadow:inset 0 0 0 ${Math.round(s.rim * 4)}px ${s.color || '#fff'}`; el.textContent = s.act; }; /* ds-ok 替身色块 */
  const me = { log, s, box, at: () => ({ x: s.x, near: s.near }), put(q) { s.x = q.x; s.near = q.near; draw(); }, shade(q) { s.dark = q.dark; s.rim = q.rim; s.color = q.color; draw(); }, act(n, ms) { s.act = n; put('act', n, ms); }, pose(n, f, q) { s.act = n; put('pose', n, f, q); }, to(q) { me.put(q); return Promise.resolve(true); } };
  ['hop', 'raise', 'squash', 'lean', 'glow', 'ripple', 'puff', 'say', 'hush', 'stop'].forEach(k => { me[k] = (...a) => put(k, ...a); }); return me;
}
module.exports = { ground };
