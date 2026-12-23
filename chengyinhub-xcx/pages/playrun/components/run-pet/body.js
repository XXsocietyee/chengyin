/* 身子的弹劲：跳、压扁、歪。纯逻辑，数值照原型 play3d 的 flesh() 和 hop()。
   const b = createBody({ clock });  b.hop(n) b.squash(v) b.lean(v)
   b.play(frames, ms)  照关键帧来一下（做题答对那两跳）；frames = [{at, up, sx, sy}]，up 按身高算
   paint(ctx, st, sheets, rect, { ...b.step(), shadow: 1 }) */
const PU = 5, G = 34;
/* 和 css cubic-bezier 一样 */
function bezier(a, b, c, d) {
  const f = (p, q, t) => 3 * p * t * (1 - t) * (1 - t) + 3 * q * t * t * (1 - t) + t * t * t;
  return u => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(a, c, m) < u) lo = m; else hi = m; } return f(b, d, (lo + hi) / 2); };
}
const OUT = bezier(0, 0, .58, 1);
function createBody(o) {
  const clock = (o && o.clock) || Date.now; let reduced = !!(o && o.reduced);
  let y = 0, vy = 0, q = 0, vq = 0, s = 0, vs = 0, lt = clock(), key = null;
  const live = () => !!(key || y || vy > 0 || Math.abs(q) > .002 || Math.abs(vq) > .02 || Math.abs(s) > .002 || Math.abs(vs) > .02);
  const wake = () => { if (!live()) lt = clock(); };
  function tick(h) {
    vs += (-s * 150 - vs * 8) * h; s += vs * h; vq += (-q * 210 - vq * 11) * h; q += vq * h;
    if (y || vy > 0) { vy -= G * h; y += vy * h; if (y <= 0) { y = 0; vq += vy * .22; vy = 0; } }
  }
  return {
    hop(n) { if (reduced) return; wake(); vy = 8 + Math.min(n == null ? 1 : n, 4) * 1.7; vq += 2.2; },
    squash(v) { if (reduced) return; wake(); vq += v; },
    lean(v) { if (reduced) return; wake(); vs += v * 2.4; },
    play(frames, ms) { if (!reduced) key = { frames, ms, t: clock() }; },
    step(at) {
      const now = at == null ? clock() : at; let dt = Math.min(.25, Math.max(0, (now - lt) / 1000)); lt = now;
      if (live()) { const n = Math.max(1, Math.ceil(dt / .016)); for (let i = 0; i < n; i++) tick(dt / n); if (!live()) q = vq = s = vs = 0; }
      if (key) {
        const u = (now - key.t) / key.ms; if (u >= 1) key = null; else {
          const e = OUT(u), f = key.frames; let i = 1; while (i < f.length - 1 && f[i].at < e) i++;
          const a = f[i - 1], b = f[i], m = (e - a.at) / (b.at - a.at), mix = (n, z) => { const p = a[n] == null ? z : a[n], r = b[n] == null ? z : b[n]; return p + (r - p) * m; };
          return { hop: mix('up', 0), squash: [mix('sx', 1), mix('sy', 1)], lean: s };
        }
      }
      return { hop: y / PU, squash: q, lean: s };
    },
    reset() { y = vy = q = vq = s = vs = 0; key = null; },
    setReduced(v) { reduced = !!v; if (reduced) this.reset(); },
    get live() { return live(); }
  };
}
module.exports = { createBody, bezier };
