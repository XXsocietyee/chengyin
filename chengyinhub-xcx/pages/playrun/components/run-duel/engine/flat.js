/* 手机画不了 WebGL、或者画不出数字时的两颗骰子：没有立体，只算位置、转角和写着什么，由普通视图画出来。
   方法和 run-die 的一样，所以步骤一步不少。 */
'use strict';
const { sink } = require('../../run-die/engine/body.js'), { hand } = require('../../run-die/engine/die.js');
const RAD = 2.05, LOW = RAD * 0.795;
const ease = t => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function base(S, layerStep, R, p) {
  const V = S.view, b = { p, rot: 0, num: '20', tone: '', lit: false, luck: 0, heat: 0, visible: true, near: 0, small: () => 1, get size() { return 1 - (1 - b.small()) * b.near; } };
  b.at = () => { const k = b.size, c = V.proj(p.x, p.y - sink(R, k, p.y), p.z); return { x: c.x, y: c.y, r: R * k * V.f / Math.max(1, -p.z - V.dz) }; };
  b.layer = S.add({ z: 0, step: layerStep, draw() {}, free() {} });
  return b;
}
function flatDie(S, o) {
  o = o || {}; const V = S.view, D = V.dist(V.Y(0.93)), home = { x: 0, y: LOW, z: -D }, fns = new Set(), still = !!S.reduced;
  let mode = '', t = 0, vx = 0, hot = 0, n = null, res = null, prom = null, from = null, bounced = 0, slowed = false, off = false, back = null, nud = false, fast = false;
  const B = base(S, step, RAD, Object.assign({}, home)), p = B.p, near = hand(S, B, () => (nud ? home.z : p.z)), emit = (k, d) => [...fns].forEach(f => f(k, d));
  B.luck = o.luck || 0; B.num = String(B.luck || 20); B.visible = !o.hidden;
  const put = q => { p.x = q.x; p.y = q.y; p.z = q.z; };
  function stop() { mode = 'rest'; near(0, true, true); B.lit = true; put({ x: vx, y: LOW, z: -19 }); B.rot = 0; B.num = String(n); const r = res, k = n; res = null; emit('settle', { n: k }); r && r({ n: k, face: k }); }
  function step(dt) {
    if (off) return; near(dt, mode === 'roll' && !still || mode === 'stop' || mode === 'rest');
    if (back) { back.t = Math.min(1, back.t + dt / 0.4); const u = ease(back.t); put({ x: back.a.x + (home.x - back.a.x) * u, y: back.a.y + (LOW - back.a.y) * u + Math.sin(Math.PI * u) * 2, z: back.a.z + (home.z - back.a.z) * u }); B.rot *= 1 - u; if (back.t === 1) { const r = back.res; back = null; mode = ''; r(); } }
    if (still || mode !== 'roll' && mode !== 'stop') return;   // 减弱动态：停在手里等
    t += dt; B.rot += dt * 620; const u = Math.min(1, t / 0.8), w = ease(clamp((t - 0.9) / 1.5, 0, 1)),   /* w：点数还没来，慢慢往四处滚 */ h = Math.abs(Math.sin(t * 7)) * (mode === 'stop' ? 1 : 2.4 - 0.6 * w * (1 + Math.sin(t * 1.7)));
    if (Math.floor(t * 7 / Math.PI) > bounced) { bounced++; emit('bounce', { i: bounced - 1, v: 0.6 / bounced }); }
    if (mode === 'roll') { put({ x: home.x + (vx - home.x) * u + Math.sin(t * 2.2) * 1.2 * u - w * Math.sin(t * 0.83) * 0.9, y: LOW + h, z: home.z + (-19 - home.z) * u + w * Math.sin(t * 0.61) * 2.5 }); if (n !== null && (t > 0.9 || fast)) { mode = 'stop'; from = { x: p.x, z: p.z }; t = 0; bounced = 9; if (fast) return stop(); } } else {
      const k = Math.min(1, t / 0.6); if (!slowed) { slowed = true; emit('slow', { near: [n, (n + 7) % 20 + 1, (n + 13) % 20 + 1] }); } put({ x: from.x + (vx - from.x) * ease(k), y: LOW + h * (1 - k), z: from.z + (-19 - from.z) * ease(k) }); B.num = String(n); B.rot = (1 - k) * 300; if (k === 1) stop();
    }
  }
  return {
    flat: B, home, r: LOW, get size() { return B.size; }, body: { R: RAD }, get pos() { return p; }, at: B.at,
    on(f) { fns.add(f); return () => fns.delete(f); },
    show() { B.visible = true; }, hint(u) { if (mode) return false; if (!(u > 0)) { if (nud) put(home); nud = false; return true; } if (!nud && u > 0.15) return false; nud = true; const a = Math.sin(Math.PI * u); p.y = LOW + 1.5 * a; p.z = home.z - 2.4 * a; return true; }, wait() {},
    grab() { nud = false; mode = 'held'; B.lit = false; B.tone = ''; B.num = String(B.luck || 20); }, spin(dx) { B.rot += dx * 0.5; },
    carry(q) { const s = (q.x - V.W / 2) * D / V.f; p.x = clamp(s, -6, 6); p.y = clamp(9.6 - (q.y - V.hz) * D / V.f, LOW, 9); },
    throw(v) { nud = false; back = null; mode = 'roll'; t = 0; n = null; prom = null; fast = false; bounced = 0; slowed = false; B.lit = false; B.tone = ''; if (!still) B.num = ''; vx = clamp((v && v[0] || 0) * 2, -2.6, 1.2); },
    land(k) { if (prom) return prom; n = k; return prom = new Promise(r => { res = r; if (still) stop(); }); },
    abort() { if (n !== null) return prom; if (still) { put(home); B.num = String(B.luck || 20); mode = ''; return Promise.resolve(); } mode = 'back'; B.num = String(B.luck || 20); return new Promise(r => { back = { t: 0, a: Object.assign({}, p), res: r }; }); },
    skip() { fast = true; if (n !== null && (mode === 'roll' || mode === 'stop')) stop(); },
    luck(k) { B.luck = k; }, turn(k) { if (mode === '' || mode === 'rest') { if (mode === 'rest') B.tone = ''; B.lit = false; mode = ''; B.num = String(k || 20); } return Promise.resolve(k); },
    face(s) { if (s !== null && s !== undefined) B.num = String(s); }, glow(k) { B.tone = k === true ? 'ok' : k === false ? 'no' : k === 'crit' || k === 'luck' ? 'luck' : ''; }, heat(v) { hot = v || 0; B.heat = hot; }, breathe() {},
    reset() { B.lit = false; B.tone = ''; prom = null; n = null; mode = ''; if (!still) { mode = 'back'; back = { t: 0, a: Object.assign({}, p), res() {} }; } else put(home); },
    free() { off = true; fns.clear(); S.remove(B.layer); }
  };
}
function flatRest(S, o) {
  const R = RAD * (o.scale || 1), low = R * 0.795; let vy = 0; const g = S.view.ground(o.d, o.x), B = base(S, dt => { if (vy || B.p.y > low) { vy -= 62 * dt; B.p.y += vy * dt; if (B.p.y <= low) { B.p.y = low; vy = 0; } } }, R, { x: g[0], y: low, z: g[2] }); B.num = String(o.n); B.lit = true;   // 它那颗一直亮着
  return { flat: B, get n() { return o.n; }, body: { R }, at: B.at, place(q) { B.p.x = q.x; B.p.z = -q.d; }, dark(v) { if (v) B.tone = 'off'; }, glow(k) { B.tone = k === 'off' ? 'off' : k === true ? 'ok' : k === false ? 'no' : ''; }, heat(v) { B.heat = v; }, hop(v) { if (!S.reduced) vy = v || 9; }, roll(n) { B.num = String(n); return Promise.resolve(n); }, free() { S.remove(B.layer); } };
}
module.exports = { flatDie, flatRest };
