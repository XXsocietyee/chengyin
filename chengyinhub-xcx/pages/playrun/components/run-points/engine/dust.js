// 骰子碎成的光点：炸开、落下来、拼成心、闪电、星；手拨到哪，那儿的点散开，重新拼成另一样。照网页 open.js 的 points()。
// 只有数和一块二维画布，不碰 wx。点的位置都是屏幕坐标。
const { SHAPE, dots, trace } = require('./glyph.js');
const KS = ['hp', 'sta', 'luck'], BAR = 76, INK = '#1a1008'; /* ds-ok 描边的墨 */
const TINT = { /* ds-ok 三样各自的颜色，照网页 */
  dark: { hp: ['#ff8d7e', '#ffe3dc'], sta: ['#f5c66a', '#fff1cf'], luck: ['#7fdca0', '#e2ffe9'] }, /* ds-ok */
  light: { hp: ['#b23a2e', '#c9503f'], sta: ['#94660a', '#ad7c18'], luck: ['#1d7a45', '#2f9158'] }, /* ds-ok */
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** o：{N, lay, W, top 这一条的上沿, light, still, die:{x, y, r}, rand, land(k) 一个图形拼好了} */
function createDust(o) {
  const { N, lay, light, die } = o, rand = o.rand || Math.random, T = TINT[light ? 'light' : 'dark'], u = lay.u;
  const GS = Math.min(30, u * 1.56), M = GS < 18 ? 26 : N > 14 ? 40 : 46, sr = Math.min(light ? 2.2 : 3.1, GS * 0.13), two = u < 26, full = Math.ceil(M * 0.7);
  const bx = (o.W - lay.w) / 2, by = o.top, need = Array(N).fill(0), seal = Array(N).fill(0), grains = [];
  let v = o.v, hold = null, hx = 0, sway = [0, 0], knobs = lay.knobs(v), t = 0, gone = 0, up = false, spr = null, age = 0, calm = 0;
  const kind = i => (i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck'), lift = i => (two ? (i % 2 ? 1 : -1) * Math.min(13, GS * 0.42) : 0);
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) grains.push({ i, j, k: kind(i), x: 0, y: 0, vx: 0, vy: 0, on: o.still ? 2 : 0, s: 0.75 + rand() * 0.5, f: rand() * 6.28, w: 170 + rand() * 120, lag: 0, at: 0, g: null });
  /* 这一点该待在哪；离把手太近就往两边让 */
  const home = g => {
    const q = dots(g.k, M)[g.j]; let x = lay.mid(g.i, v) + q[0] * GS;
    for (let n = 0; n < 2; n++) { const d = x - (hold === n ? hx : knobs[n]) - sway[n]; if (Math.abs(d) < 17) x += (d < 0 ? -1 : 1) * (17 - Math.abs(d)) * 0.8; }
    return [bx + x, by + BAR / 2 + lift(g.i) + q[1] * GS];
  };
  const smash = () => {
    grains.forEach(g => {
      const a = rand() * 6.283, q = Math.sqrt(rand()), f = Math.round(a / 6.283 * 10) / 10 * 6.283, sp = 90 + 330 * rand();
      g.x = die.x + Math.cos(a) * q * die.r * 0.9; g.y = die.y + Math.sin(a) * q * die.r * 0.9;
      g.vx = Math.cos(f * 0.2 + a * 0.8) * sp; g.vy = Math.sin(f * 0.2 + a * 0.8) * sp * 0.8 - 130;
      g.on = 1; g.at = 0.2 + 0.56 * Math.pow(g.i / N, 0.85) + rand() * 0.12; g.g = null;
    });
    t = 0;
  };
  function step(dt) {
    t += dt; age += dt; calm += dt;
    for (const g of grains) {
      if (g.on === 1) {
        if (t < g.at) { const k = Math.exp(-dt * 4.4); g.vx *= k; g.vy = g.vy * k + 60 * dt; g.x += g.vx * dt; g.y += g.vy * dt; continue; }
        if (!g.g) g.g = [g.x, g.y, 0.34 + rand() * 0.12];
        const q = home(g), m = clamp((t - g.at) / g.g[2], 0, 1), e = m * (2 - m) * 0.55 + m * m * 0.45;
        g.x = g.g[0] + (q[0] - g.g[0]) * e; g.y = g.g[1] + (q[1] - g.g[1]) * m * m;
        if (m >= 1) { g.on = 2; g.vx = g.vy = 0; calm = 0; if (++need[g.i] === full) o.land(kind(g.i)); }
      } else if (g.on === 2) {
        if (g.lag > 0) { g.lag -= dt; g.x += g.vx * dt * 0.5; g.y += g.vy * dt * 0.5; continue; }
        const q = home(g), C = 2 * Math.sqrt(g.w) * 0.72;
        g.vx += ((q[0] - g.x) * g.w - g.vx * C) * dt; g.vy += ((q[1] - g.y) * g.w - g.vy * C) * dt; g.x += g.vx * dt; g.y += g.vy * dt;
      }
    }
    if (up) gone = Math.min(1, gone + dt / 0.26);
    if (light) for (let i = 0; i < N; i++) if (need[i] >= full) seal[i] = Math.min(1, seal[i] + 5.4 * dt);   // 网页一格 .09，按一秒六十格
  }
  /* 亮纸上：每个图形底下垫一个同色的实心，外面一圈深墨 */
  function solid(c) {
    const wd = GS < 18 ? 1.7 : 2.2;
    for (const fill of [0, 1]) for (let i = 0; i < N; i++) {
      const a = (o.still ? 1 : seal[i]) * (1 - gone); if (!a) continue;
      const k = kind(i), S = SHAPE[k], g = GS / S.s; let x = lay.mid(i, v);
      if (hold !== null) { const d = x - hx, far = GS * 0.5 + 9; if (Math.abs(d) < far) x += (d < 0 ? -1 : 1) * (far - Math.abs(d)); }
      c.save(); c.globalAlpha = a; c.translate(bx + x, by + BAR / 2 + lift(i)); c.scale(g, g); c.translate(-S.x, -S.y); trace(c, k);
      if (fill) { c.fillStyle = T[k][0]; c.fill(); } else { c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = wd * 2 / g; c.stroke(); }
      c.restore();
    }
  }
  /* 一粒光先画成小图，再贴很多次 */
  function sprites(make) {
    const n = Math.ceil(sr * 4); spr = {};
    KS.forEach(k => {
      const q = make(n * 2, n * 2), x = q.getContext('2d'), g = x.createRadialGradient(n, n, 0, n, n, n), c = T[k], h = a => c[0] + a;
      g.addColorStop(0, c[1]); g.addColorStop(light ? 0.42 : 0.22, c[light ? 0 : 1]);
      if (light) { g.addColorStop(0.56, c[0]); g.addColorStop(0.72, h('00')); } else { g.addColorStop(0.34, h('d0')); g.addColorStop(0.6, h('30')); g.addColorStop(1, h('00')); }
      x.fillStyle = g; x.fillRect(0, 0, n * 2, n * 2); spr[k] = q;
    });
  }
  return {
    smash, step, tint: T,
    /** 拨过了、手挪了、把手自己晃了：点跟着去 */
    set(q) {
      v = q.v; hold = q.hold; hx = q.hx; sway = q.sway || [0, 0]; knobs = lay.knobs(v);
      grains.forEach(g => {
        const k = kind(g.i); if (g.k === k) return;
        const d = KS.indexOf(k) > KS.indexOf(g.k) ? 1 : -1; g.k = k; calm = 0;
        if (g.on === 2 && !o.still) { g.vx -= d * (60 + rand() * 120); g.vy -= 60 + rand() * 190; g.lag = rand() * 0.11; }
      });
      if (hold !== null || sway[0]) calm = 0;
    },
    /** 出发：点往上飘散，260 毫秒散完 */
    leave() { up = true; calm = 0; if (!o.still) grains.forEach(g => { g.vy -= 260 + rand() * 260; g.lag = 0.4; }); },
    /** 只剩微微闪的时候，隔一格画一次就够 */
    get quiet() { return calm > 1.5; },
    /** c 画布，k 倍数，top 画布上沿在屏幕哪儿，make(w, h) 要一块小画布 */
    draw(c, k, top, w, h, make) {
      if (!spr) sprites(make);
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); c.translate(0, -top); c.globalCompositeOperation = light ? 'source-over' : 'lighter';
      if (light) solid(c);
      for (const g of grains) {
        if (!g.on) continue; if (o.still) { const q = home(g); g.x = q[0]; g.y = q[1]; }
        const a = (o.still ? 1 : 0.8 + 0.2 * Math.sin(age * 2.2 + g.f)) * (1 - gone), z = sr * g.s * (g.on === 1 ? 1.25 : 1); if (a <= 0.01) continue;
        c.globalAlpha = a; c.drawImage(spr[g.k], g.x - z, g.y - z, z * 2, z * 2);
      }
      c.globalAlpha = 1;
    },
    /** 画布收掉时叫：小图还掉，再画会重做 */
    free() { if (spr) KS.forEach(k => { spr[k].width = spr[k].height = 1; }); spr = null; },
    get grains() { return grains; }, get sealed() { return seal.slice(); },
  };
}
module.exports = { createDust, TINT, INK, BAR };
