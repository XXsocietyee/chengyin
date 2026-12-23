/* 身子的弹劲：跳、压扁、歪。纯逻辑，数值照原型 play3d 的 flesh() 和 hop()。
   const b = createBody({ clock });  b.hop(n) b.squash(v) b.lean(v)
   手指按着毛（位置和距离都按身高算，脚底正中是 0，x 往右 y 往上）：
     b.press(x, y) 按住，那一块往下陷；b.drag(x, y, dx, dy) 手指挪了，毛跟着歪；b.loose() 松手，弹回来；b.kick(vx, vy) 推一下
   step() 里多一个 soft = {x, y, dx, dy}，没有局部变形时是 null，交给 painter 画
   b.play(frames, ms)  照关键帧来一下（做题答对那两跳）；frames = [{at, up, sx, sy}]，up 按身高算
   paint(ctx, st, sheets, rect, { ...b.step(), shadow: 1 }) */
const PU = 5, G = 34, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 和 css cubic-bezier 一样 */
function bezier(a, b, c, d) {
  const f = (p, q, t) => 3 * p * t * (1 - t) * (1 - t) + 3 * q * t * t * (1 - t) + t * t * t;
  return u => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(a, c, m) < u) lo = m; else hi = m; } return f(b, d, (lo + hi) / 2); };
}
const OUT = bezier(0, 0, .58, 1);
function createBody(o) {
  const clock = (o && o.clock) || Date.now; let reduced = !!(o && o.reduced);
  let y = 0, vy = 0, q = 0, vq = 0, s = 0, vs = 0, lt = clock(), key = null;
  const f = { x: 0, y: .6, tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0 }; let hand = 0;   // hand：1 按着没动，2 在摸
  const soft = () => !!(hand || Math.abs(f.dx) > .0006 || Math.abs(f.dy) > .0006 || Math.abs(f.vx) > .01 || Math.abs(f.vy) > .01);
  const live = () => !!(key || y || vy > 0 || Math.abs(q) > .002 || Math.abs(vq) > .02 || Math.abs(s) > .002 || Math.abs(vs) > .02 || soft());
  const wake = () => { if (!live()) lt = clock(); };
  function tick(h) {
    f.vx += ((f.tx - f.dx) * 260 - f.vx * 13) * h; f.vy += ((f.ty - f.dy) * 260 - f.vy * 13) * h; f.dx += f.vx * h; f.dy += f.vy * h;
    vs += (-s * 150 - vs * 8) * h; s += vs * h; vq += (-q * 210 - vq * 11) * h; q += vq * h;
    if (y || vy > 0) { vy -= G * h; y += vy * h; if (y <= 0 && vy < 0) { y = 0; vq += vy * .22; vy = 0; } }
  }
  return {
    hop(n) { if (reduced) return; wake(); vy = 8 + Math.min(n == null ? 1 : n, 4) * 1.7; vq += 2.2; },
    squash(v) { if (reduced) return; wake(); vq += v; },
    lean(v) { if (reduced) return; wake(); vs += v * 2.4; },
    press(x, y) { wake(); f.x = x; f.y = y; f.tx = 0; f.ty = -.07; hand = 1; },
    drag(x, y, dx, dy) { wake(); hand = 2; f.x += (x - f.x) * .35; f.y += (y - f.y) * .35; f.tx = clamp(dx * 3.2, -.16, .16); f.ty = clamp(dy * 3.2, -.12, .12); },
    loose() { wake(); hand = 0; f.tx = f.ty = 0; },
    kick(vx, vy, x, y) { if (reduced) return; wake(); if (x != null) { f.x = x; f.y = y; } f.vx += vx; f.vy += vy; },
    play(frames, ms) { if (!reduced) key = { frames, ms, t: clock() }; },
    step(at) {
      const now = at == null ? clock() : at; let dt = Math.min(.25, Math.max(0, (now - lt) / 1000)); lt = now;
      if (hand === 2) { f.tx *= Math.exp(-dt * 8); f.ty *= Math.exp(-dt * 8); }
      if (reduced) { f.dx = f.tx; f.dy = f.ty; f.vx = f.vy = 0; }   // 减弱动态：跟手，不晃
      else if (live()) { const n = Math.max(1, Math.ceil(dt / .016)); for (let i = 0; i < n; i++) tick(dt / n); if (!soft()) f.dx = f.dy = f.vx = f.vy = 0; if (!live()) q = vq = s = vs = 0; }
      const g = soft() ? { x: f.x, y: f.y, dx: f.dx, dy: f.dy } : null;
      if (key) {
        const u = (now - key.t) / key.ms; if (u >= 1) key = null; else {
          const e = OUT(u), z = key.frames; let i = 1; while (i < z.length - 1 && z[i].at < e) i++;
          const a = z[i - 1], b = z[i], m = (e - a.at) / (b.at - a.at), mix = (n, z) => { const p = a[n] == null ? z : a[n], r = b[n] == null ? z : b[n]; return p + (r - p) * m; };
          return { hop: mix('up', 0), squash: [mix('sx', 1), mix('sy', 1)], lean: s, soft: g };
        }
      }
      return { hop: y / PU, squash: q, lean: s, soft: g };
    },
    reset() { y = vy = q = vq = s = vs = 0; key = null; hand = 0; f.tx = f.ty = f.dx = f.dy = f.vx = f.vy = 0; },
    setReduced(v) { reduced = !!v; if (reduced) this.reset(); },
    get live() { return live(); }
  };
}
module.exports = { createBody, bezier };
