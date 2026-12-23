/* 地图的底和线：星尘。【land-a】一张印出来的星图：没走过的地方星很稀，离路线近的地方密成一条淡淡的星河，走过以后那一段亮起来。
   所有的星都在 bake 里一次画好，base 和 lit 用同一批星，只是亮度不同，所以刷过去像是原来那些星自己亮了 */
{
  const {mx, css, col, noise, field, sheet, wash} = LAND.kit;
  const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, sat = (c, k) => { const l = lum(c); return c.map(q => clamp(l + (q - l) * k, 0, 255)); }, sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  let C = null, ST = [], VX = null;
  /* 星座的折点：站点都是，中间隔 24～50 像素再放几颗小星，折点之间拉直线 */
  const verts = p => { if (VX && VX.p === p) return VX.v; const r = rng(p.length * 31 + 7), v = [], at = ST.map(s => s.at); let i = 0; at.forEach((a, k) => { v.push({i: a, big: 1}); const b = at[k + 1]; if (b == null) return; const n = Math.max(1, Math.round((b - a) * 2 / 37)); for (let j = 1; j < n; j++) v.push({i: Math.round(a + (b - a) * (j + (r() - .5) * .5) / n), r: .9 + r() * r() * 1.5}); }); VX = {p, v}; return v; };
  LAND.of.stardust = {
    async bake(T, v) {
      C = col(); ST = v.stops; VX = null; const {W, H} = v, N = noise(T.seed ^ 0x3c19), g = 2, f = field(v, 4, 40), lt = C.lt, sky = lt ? [255, 255, 255] : C.ink;
      const F = (x, y) => { x = clamp(x / 4, 0, f.w - 1.01); y = clamp(y / 4, 0, f.h - 1.01); const X = x | 0, Y = y | 0, u = x - X, w = y - Y, i = Y * f.w + X; return (f.F[i] * (1 - u) + f.F[i + 1] * u) * (1 - w) + (f.F[i + f.w] * (1 - u) + f.F[i + f.w + 1] * u) * w; };
      /* 星河：先把坐标揉皱再去问离路线多远，边就不是一条平行线；中间有几道挡光的暗尘 */
      const gw = Math.ceil(W / g) + 1, gh = Math.ceil(H / g) + 1, R = new Float32Array(gw * gh), K = new Float32Array(gw * gh), Q = new Float32Array(gw * gh), M = new Float32Array(gw * gh);
      for (let j = 0, i = 0; j < gh; j++) for (let q = 0; q < gw; q++, i++) { const x = q * g, y = j * g, a = N.fbm(x / 74, y / 74) - .5, b = N.fbm(x / 74 + 31, y / 74 + 12) - .5, X = x + a * 92, Y = y + b * 92, t = N.fbm(X / 34 + 7, Y / 34 + 3), e = 1 - Math.abs(2 * N.fbm(X / 58 + 40, Y / 58 + 22) - 1); R[i] = clamp(F(X, Y) * (.45 + t * 1.15), 0, 1.25); K[i] = sm(.83, .985, e) * sm(.15, .55, R[i]); Q[i] = t; M[i] = N.fbm(X / 150 + 60, Y / 150 + 9); }
      const G = {F: R, w: gw, h: gh, g}, at = (A, x, y) => A[clamp(Math.round(y / g), 0, gh - 1) * gw + clamp(Math.round(x / g), 0, gw - 1)], quiet = y => 1 - sm(H - 215, H - 150, y) * .85;
      const vivid = (c, to) => sat(c, Math.min(3.4, to / Math.max(1, Math.max(...c) - Math.min(...c)))), warm = lt ? C.acc : vivid(C.acc, 82), cool = vivid(C.acc2, lt ? 60 : 66), core = mx(warm, [255, 255, 255], .5);
      /* 一批星：dust 是星河里的细沙，star 是看得出一颗一颗的 */
      const r = rng(T.seed + 91), S = []; const add = (n, pw, bg, size) => { for (let k = 0, c = 0; k < n * 14 && c < n; k++) { const x = r() * W, y = r() * H, d = at(R, x, y) * (1 - at(K, x, y) * .8); if (r() > bg + Math.pow(d, pw)) continue; c++; const m = r(); S.push({x, y, d, m, z: size(m), t: r()}); } };
      add(12000, 1.8, .01, m => .28 + m * .3); add(1100, 1.25, .07, m => .42 + m * m * .55); add(150, 1, .16, m => .8 + m * m * .7);
      const big = []; for (let k = 0; k < 900 && big.length < 24; k++) { const x = 12 + r() * (W - 24), y = 20 + r() * (H - 230), d = at(R, x, y); if (r() > .06 + d * .8) continue; if (big.some(b => Math.hypot(b.x - x, b.y - y) < 44) || ST.some(s => Math.hypot(s.x - x, s.y - y) < 24)) continue; const m = Math.pow(1 - big.length / 24, 1.6); big.push({x, y, z: 1.15 + m * 1.5, h: 6 + m * 17, t: r(), m}); }
      const tint = t => lt ? mx(C.ink, cool, t * .5) : mx(mx(warm, [255, 255, 255], .5), mx(cool, [255, 255, 255], .5), sm(.35, .75, t));
      const pole = {x: W * .16, y: -H * .2};
      const one = lit => {
        const [e, x] = sheet(v); x.fillStyle = css(C.bg); x.fillRect(0, 0, W + 2, H + 2);
        wash(x, v, G, (i, X, Y) => {
          const d = R[i], k = K[i], q = quiet(Y), n = sm(.42, .8, M[i]), t = Q[i];
          if (lt) { /* 白天的底：星河是一层层晕开的淡墨，一层叠一层有台阶 */ let a = 0; for (const s of [.14, .3, .48, .68]) a += sm(s - .035, s + .035, d) * .25; a = a * (.35 + t * .9) * (1 - k * .62); return [...mx(cool, C.ink, d * .25), clamp((n * .07 + a * (lit ? .52 : .15)) * q, 0, .8)]; }
          const fi = N.fbm(X / 13 + 5, Y / 13 + 70), a = (n * .11 + Math.pow(d, 1.5) * (lit ? .56 : .14) * (.12 + t * 1.1 + fi * .5)) * (1 - k * .8) * q, hot = sm(.55, 1.2, d + (t - .5) * .8 + (fi - .5) * .5);
          return [...mx(mx(cool, warm, sm(.36, .74, Q[i] * .5 + d * .5)), core, hot * (lit ? .6 : .2)), clamp(a, 0, .72)];
        });
        /* 星图上的经纬圈，很轻 */
        x.lineWidth = .5; x.strokeStyle = css(C.ink, lt ? .13 : .085); for (let k = 2; k < 14; k++) { x.beginPath(); x.arc(pole.x, pole.y, k * 88, 0, Math.PI); x.stroke(); } for (let a = 4; a < 180; a += 13) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); x.beginPath(); x.moveTo(pole.x + c * 176, pole.y + s * 176); x.lineTo(pole.x + c * 1300, pole.y + s * 1300); x.stroke(); }
        for (const s of S) { const q = quiet(s.y), a = clamp((.3 + s.m * .7) * (lit ? .75 + s.d * .5 : .2 + (s.z > .7 ? .4 : 0) + s.m * .14), 0, 1) * q; if (!lit && s.z < .4 && s.t > .5) continue; x.fillStyle = css(tint(s.t), a); const z = s.z * (lit ? 1.12 : .92); z < .6 ? x.fillRect(s.x - z, s.y - z, z * 2, z * 2) : (x.beginPath(), x.arc(s.x, s.y, z, 0, 7), x.fill()); }
        /* 亮星：一圈光晕，最亮的几颗有很细的芒 */
        for (const b of big) { const c = tint(b.t), hz = b.h * (lit ? 1 : .55), a = lit ? 1 : .5, G2 = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, hz); G2.addColorStop(0, css(c, (lt ? .3 : .6) * a)); G2.addColorStop(.25, css(c, (lt ? .13 : .22) * a)); G2.addColorStop(1, css(c, 0)); x.fillStyle = G2; x.fillRect(b.x - hz, b.y - hz, hz * 2, hz * 2);
          if (lt) { x.fillStyle = css(C.bg); x.beginPath(); x.arc(b.x, b.y, b.z + 1.3, 0, 7); x.fill(); } else if (b.m > .5) { const l = b.h * (lit ? .95 : .5); for (const [p, w] of [[l, .45], [.45, l]]) { const g3 = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, l); g3.addColorStop(0, css(c, .8 * a)); g3.addColorStop(1, css(c, 0)); x.fillStyle = g3; x.beginPath(); x.ellipse(b.x, b.y, p, w, .12, 0, 7); x.fill(); } }
          x.fillStyle = css(lt ? C.ink : [255, 255, 255], lit ? 1 : .72); x.beginPath(); x.arc(b.x, b.y, b.z * (lit ? 1 : .85), 0, 7); x.fill(); }
        return e;
      };
      return {base: one(false), lit: one(true)};
    },
    /* 星座线：折点之间一段直线，两头离星空一点；折点上是小星 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; const v = verts(p), L = []; for (let k = 0; k < v.length - 1; k++) { const a = p[v[k].i]; if (v[k].i >= n - 1) break; const e = Math.min(n - 1, v[k + 1].i), b = p[e], d = Math.hypot(b.x - a.x, b.y - a.y), g0 = v[k].big ? 9 : 3.4, g1 = e === v[k + 1].i ? (v[k + 1].big ? 9 : 3.4) : 0; if (d <= g0 + g1) continue; const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; L.push([a.x + ux * g0, a.y + uy * g0, b.x - ux * g1, b.y - uy * g1]); }
      x.lineCap = 'round'; const go = (w, c) => { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); L.forEach(q => { x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); }); x.stroke(); };
      if (!C.lt) { go(7, css(C.bg, .3)); go(3.4, css(C.acc, .22)); } else go(4, css(C.bg, .7)); go(1.25, css(C.lt ? C.ink : mx(C.acc, [255, 255, 255], .45), .95));
      x.fillStyle = css(C.lt ? C.ink : [255, 255, 255]); x.beginPath(); v.forEach(q => { if (q.big || q.i >= n) return; const a = p[q.i]; x.moveTo(a.x + q.r, a.y); x.arc(a.x, a.y, q.r, 0, 7); }); x.fill();
    },
    /* 还没走的：同一串折点，用很细的虚线连着 */
    dash(x, look, p) { const v = verts(p), o = b => b ? 9 : 4; x.lineCap = 'round'; x.strokeStyle = css(C.ink, C.lt ? .6 : .62); x.lineWidth = .95; x.beginPath(); for (let k = 0; k < v.length - 1; k++) { const a = p[v[k].i], b = p[v[k + 1].i], d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, e = d - o(v[k + 1].big); for (let q = o(v[k].big); q < e; q += 6.4) { const z = Math.min(e, q + 2.8); x.moveTo(a.x + ux * q, a.y + uy * q); x.lineTo(a.x + ux * z, a.y + uy * z); } } x.stroke(); x.fillStyle = css(C.ink, .9); v.forEach(q => { if (q.big) return; x.beginPath(); x.arc(p[q.i].x, p[q.i].y, q.r * .8, 0, 7); x.fill(); }); },
    /* 站点：没到是一颗暗星外面一圈细环；到了是亮星，带晕和芒 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), w = C.lt ? C.ink : [255, 255, 255], c = C.lt ? C.ink : sat(C.acc, 1.5); x.scale(3, 3); x.translate(18, 18); const halo = (R, a) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, css(c, a)); g.addColorStop(.3, css(c, a * .42)); g.addColorStop(.6, css(c, a * .12)); g.addColorStop(1, css(c, 0)); x.fillStyle = g; x.fillRect(-18, -18, 36, 36); };
      if (!on) { x.fillStyle = css(C.bg, .8); x.beginPath(); x.arc(0, 0, 5.6, 0, 7); x.fill(); x.strokeStyle = css(C.ink, .6); x.lineWidth = .8; x.stroke(); x.fillStyle = css(C.ink, .9); x.beginPath(); x.arc(0, 0, 2, 0, 7); x.fill(); return e; }
      if (C.lt) { x.fillStyle = css(C.bg); x.beginPath(); x.arc(0, 0, 6, 0, 7); x.fill(); halo(17, .5); } else halo(18, .95);
      x.rotate(.12 + (i % 3 - 1) * .08); x.fillStyle = css(w); const ray = (l, k, n, o) => { x.beginPath(); for (let q = 0; q < n * 2; q++) { const a = o + q * Math.PI / n, R = q % 2 ? k : l; q ? x.lineTo(Math.cos(a) * R, Math.sin(a) * R) : x.moveTo(Math.cos(a) * R, Math.sin(a) * R); } x.closePath(); x.fill(); };
      x.globalAlpha = .85; ray(C.lt ? 12 : 15, C.lt ? 1.2 : 1.5, 4, 0); x.globalAlpha = .55; ray(C.lt ? 6 : 7.5, 1.6, 4, Math.PI / 4); x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, C.lt ? 3.9 : 3.6, 0, 7); x.fill(); return e;
    },
    glow(x, p, a, b) { const M = 12, c = C.lt ? C.ink : [255, 255, 255]; x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.strokeStyle = css(sat(C.acc, 1.5), u * .2); x.lineWidth = 9 * u; x.stroke(); x.strokeStyle = css(c, u * .95); x.lineWidth = .8 + 1.6 * u; x.stroke(); } }
  };
}
