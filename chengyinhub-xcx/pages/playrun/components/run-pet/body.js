/* 身子的弹劲：跳、压扁、歪。纯逻辑，数值照原型 play3d 的 flesh() 和 hop()。
   const b = createBody({ clock });  b.hop(n) b.squash(v) b.lean(v)
   手指按着毛（位置和距离都按身高算，脚底正中是 0，x 往右 y 往上）：
     b.press(x, y) 按住，那一块往下陷；b.drag(x, y, dx, dy, still) 手指挪了，毛跟着歪，still 是才挪了一点点、还算按着；b.slip() 手指滑到身子外面了，不再陷着；b.loose() 松手，弹回来；b.kick(vx, vy, x, y) 推一下
   b.world(pu, g) 一个身高有多长、往下掉多快（原型的单位），跳多高、多久落地由它定；不调就是 5 和 34
   step() 里多一个 soft = {x, y, dx, dy}，没有局部变形时是 null，交给 painter 画
   b.play(frames, ms)  照关键帧来一下（做题答对那两跳）；frames = [{at, up, sx, sy}]，up 按身高算
                       哪一段写了 e（'linear' 'in' 'out'）就各走各的快慢；都不写就整段一起先快后慢
   b.low(on)   蔫了：缩到 .94、坐低，慢慢喘；step() 里多一个 tall = 现在是原来的几成高。减弱动态不动
   paint(ctx, st, sheets, rect, { ...b.step(), shadow: 1 }) */
const PRESS = -.07 /* 按住时往下陷多少 */, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 和 css cubic-bezier 一样 */
function bezier(a, b, c, d) {
  const f = (p, q, t) => 3 * p * t * (1 - t) * (1 - t) + 3 * q * t * t * (1 - t) + t * t * t;
  return u => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(a, c, m) < u) lo = m; else hi = m; } return f(b, d, (lo + hi) / 2); };
}
/* 收住：阻尼比 1，一次到位，不来回摆，0.35 秒内停死。x 在哪、v 多快、过 h 秒、停在 to → [x, v]。直接算出准数，不看帧率 */
const W = 28, calm = (x, v, h, to) => { const z = to || 0, d = x - z, c = v + W * d, e = Math.exp(-W * h); return [z + (d + c * h) * e, (v - W * c * h) * e]; };
/* 推一下多给几倍力：这样收得快，歪到、压到最深的地方还和原来一样 */
const PUSH = { soft: 2.85, lean: 4.05, squash: 3.23 };
/* 推 v 这一下，最深会压到多少 */
const dent = v => v * PUSH.squash / W / Math.E;
const OUT = bezier(0, 0, .58, 1), SEG = { linear: u => u, out: OUT, in: bezier(.42, 0, 1, 1) };
function createBody(o) {
  const clock = (o && o.clock) || Date.now; let reduced = !!(o && o.reduced);
  let PU = 5, G = 34, y = 0, vy = 0, q = 0, vq = 0, s = 0, vs = 0, lt = clock(), key = null, sag = 0, vsag = 0, sink = 0;
  const f = { x: 0, y: .6, tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0 }; let hand = 0;   // hand：1 按着没动，2 在摸
  const soft = () => !!(hand || Math.abs(f.dx) > .0006 || Math.abs(f.dy) > .0006 || Math.abs(f.vx) > .01 || Math.abs(f.vy) > .01);
  const live = () => !!(key || y || vy > 0 || Math.abs(q) > .002 || Math.abs(vq) > .02 || Math.abs(s) > .002 || Math.abs(vs) > .02 || soft());
  const kick = n => 8 + Math.min(n == null ? 1 : n, 4) * 1.7;
  const wake = () => { if (!live()) lt = clock(); };
  /* 先跳再弹，跳一帧算一次：和原型一个顺序、一样的步子，不然落地会差一帧 */
  function leap(h) { if (!h || !y && vy <= 0) return; /* 刚起跳又在同一刻被问了一次位置，不能当成落地 */ vy -= G * h; y += vy * h; if (y <= 0) { y = 0; vq += vy * .22 * PUSH.squash; vy = 0; } }
  function tick(h) {
    [f.dx, f.vx] = calm(f.dx, f.vx, h, f.tx); [f.dy, f.vy] = calm(f.dy, f.vy, h, f.ty); [s, vs] = calm(s, vs, h); [q, vq] = calm(q, vq, h);
  }
  function droop(b, now) {
    if (!sag || reduced) return b; const k = Array.isArray(b.squash) ? b.squash : [1 - b.squash * .7, 1 + b.squash], tall = 1 - sag * (.107 + .008 * Math.sin(now / 420));
    return { ...b, squash: [k[0] * (1 - .032 * sag), k[1] * tall], tall };
  }
  return {
    low(on) { sink = on ? 1 : 0; },
    hop(n) { if (reduced) return; wake(); vy = kick(n); vq += 2.2 * PUSH.squash; },
    /* 跳 n 下能到多高（几个身高）、多少毫秒落地 */
    rise(n) { const v = reduced ? 0 : kick(n); return { up: v * v / 2 / G / PU, ms: v / G * 2000 }; },
    squash(v) { if (reduced) return; wake(); vq += v * PUSH.squash; },
    lean(v) { if (reduced) return; wake(); vs += v * 2.4 * PUSH.lean; },
    press(x, y) { wake(); f.x = x; f.y = y; f.tx = 0; f.ty = PRESS; hand = 1; },
    drag(x, y, dx, dy, still) { wake(); hand = still ? 1 : 2; f.x += (x - f.x) * .35; f.y += (y - f.y) * .35; f.tx = clamp(dx * 3.2, -.16, .16); f.ty = still ? PRESS : clamp(dy * 3.2, -.12, .12); },
    slip() { if (hand) hand = 2; },
    loose() { wake(); hand = 0; f.tx = f.ty = 0; },
    kick(vx, vy, x, y) { if (reduced) return; wake(); if (x != null) { f.x = x; f.y = y; } f.vx += vx * PUSH.soft; f.vy += vy * PUSH.soft; },
    world(pu, g) { PU = pu; G = g; },
    play(frames, ms) { if (!reduced) key = { frames, ms, t: clock() }; },
    step(at) { const now = at == null ? clock() : at, h = clamp((now - lt) / 1000, 0, .09); if (sag !== sink) { [sag, vsag] = calm(sag, vsag, h, sink); if (Math.abs(sag - sink) < .002) { sag = sink; vsag = 0; } } return droop(this.pure(now), now); },
    pure(at) {
      const now = at == null ? clock() : at; let dt = clamp((now - lt) / 1000, 0, .09); lt = now;
      if (hand) { const e = Math.exp(-dt * 8); f.tx *= e; if (hand === 2) f.ty *= e; }
      if (reduced) { f.dx = f.tx; f.dy = f.ty; f.vx = f.vy = 0; }   // 减弱动态：跟手，不晃
      else if (live()) { leap(dt); const n = Math.max(1, Math.ceil(dt / .016)); for (let i = 0; i < n; i++) tick(dt / n); if (!soft()) f.dx = f.dy = f.vx = f.vy = 0; if (Math.abs(q) < .002 && Math.abs(vq) < .02) q = vq = 0; if (Math.abs(s) < .002 && Math.abs(vs) < .02) s = vs = 0; }
      const g = soft() ? { x: f.x, y: f.y, dx: f.dx, dy: f.dy } : null;
      if (key) {
        const u = (now - key.t) / key.ms; if (u >= 1) key = null; else {
          const z = key.frames, own = z.some(f => f.e), e = own ? u : OUT(u); let i = 1; while (i < z.length - 1 && z[i].at < e) i++;
          const a = z[i - 1], b = z[i], m = SEG[(own && b.e) || 'linear']((e - a.at) / (b.at - a.at)), mix = (n, z) => { const p = a[n] == null ? z : a[n], r = b[n] == null ? z : b[n]; return p + (r - p) * m; };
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
module.exports = { createBody, bezier, calm, dent };
