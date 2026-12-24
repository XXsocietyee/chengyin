'use strict';
/* 照 land-stardust.js 的 bake。改动只有：颜色和画布由外面给，切成几条画；没有站名那一行，所以底下不压暗 */
const { clamp, rng, kit } = require('./land.js');
const {mx, css, noise, field, sheet, wash} = kit;
const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, sat = (c, k) => { const l = lum(c); return c.map(q => clamp(l + (q - l) * k, 0, 255)); }, sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
function bake(v) { const T = v;
    const C = v.tint; const ST = v.stops; const {W, H} = v, N = noise(T.seed ^ 0x3c19), g = 2, f = field(v, 4, 40), lt = C.lt, sky = lt ? [255, 255, 255] : C.ink;
    const F = (x, y) => { x = clamp(x / 4, 0, f.w - 1.01); y = clamp(y / 4, 0, f.h - 1.01); const X = x | 0, Y = y | 0, u = x - X, w = y - Y, i = Y * f.w + X; return (f.F[i] * (1 - u) + f.F[i + 1] * u) * (1 - w) + (f.F[i + f.w] * (1 - u) + f.F[i + f.w + 1] * u) * w; };
    /* 星河：先把坐标揉皱再去问离路线多远，边就不是一条平行线；中间有几道挡光的暗尘 */
    const gw = Math.ceil(W / g) + 1, gh = Math.ceil(H / g) + 1, R = new Float32Array(gw * gh), K = new Float32Array(gw * gh), Q = new Float32Array(gw * gh), M = new Float32Array(gw * gh);
    for (let j = 0, i = 0; j < gh; j++) for (let q = 0; q < gw; q++, i++) { const x = q * g, y = j * g, a = N.fbm(x / 74, y / 74) - .5, b = N.fbm(x / 74 + 31, y / 74 + 12) - .5, X = x + a * 92, Y = y + b * 92, t = N.fbm(X / 34 + 7, Y / 34 + 3), e = 1 - Math.abs(2 * N.fbm(X / 58 + 40, Y / 58 + 22) - 1); R[i] = clamp(F(X, Y) * (.45 + t * 1.15), 0, 1.25); K[i] = sm(.83, .985, e) * sm(.15, .55, R[i]); Q[i] = t; M[i] = N.fbm(X / 150 + 60, Y / 150 + 9); }
    const G = {F: R, w: gw, h: gh, g}, at = (A, x, y) => A[clamp(Math.round(y / g), 0, gh - 1) * gw + clamp(Math.round(x / g), 0, gw - 1)], quiet = () => 1;
    const warm = sat(C.acc, lt ? 1 : 2.3), cool = sat(C.acc2, lt ? 2.6 : 2.7), core = mx(warm, [255, 255, 255], .45);
    /* 一批星：dust 是星河里的细沙，star 是看得出一颗一颗的 */
    const r = rng(T.seed + 91), S = []; const add = (n, pw, bg, size) => { for (let k = 0, c = 0; k < n * 14 && c < n; k++) { const x = r() * W, y = r() * H, d = at(R, x, y) * (1 - at(K, x, y) * .8); if (r() > bg + Math.pow(d, pw)) continue; c++; const m = r(); S.push({x, y, d, m, z: size(m), t: r()}); } };
    add(9000, 1.7, .012, m => .28 + m * .3); add(1100, 1.25, .07, m => .42 + m * m * .55); add(150, 1, .16, m => .8 + m * m * .7);
    const big = []; for (let k = 0; k < 900 && big.length < 24; k++) { const x = 12 + r() * (W - 24), y = 20 + r() * (H - 40), d = at(R, x, y); if (r() > .06 + d * .8) continue; if (big.some(b => Math.hypot(b.x - x, b.y - y) < 44) || ST.some(s => Math.hypot(s.x - x, s.y - y) < 24)) continue; const m = Math.pow(1 - big.length / 24, 1.6); big.push({x, y, z: 1.15 + m * 1.5, h: 6 + m * 17, t: r(), m}); }
    const tint = t => lt ? mx(C.ink, cool, t * .5) : mx(mx(warm, [255, 255, 255], .5), mx(cool, [255, 255, 255], .5), sm(.35, .75, t));
    const pole = {x: W * .16, y: -H * .2};
    const one = lit => {
      const [e, x] = sheet(v); x.fillStyle = css(C.bg); x.fillRect(0, 0, W, H);
      wash(x, v, G, (i, X, Y) => {
        const d = R[i], k = K[i], q = quiet(Y), n = sm(.42, .8, M[i]), t = Q[i];
        if (lt) { /* 白天的底：星河是一层层晕开的淡墨，一层叠一层有台阶 */ let a = 0; for (const s of [.14, .3, .48, .68]) a += sm(s - .035, s + .035, d) * .25; a = a * (.35 + t * .9) * (1 - k * .62); return [...mx(cool, C.ink, d * .25), clamp((n * .07 + a * (lit ? .52 : .15)) * q, 0, .8)]; }
        const a = (n * .1 + Math.pow(d, 1.35) * (lit ? .74 : .15) * (.4 + t * 1.05)) * (1 - k * .74) * q, hot = sm(.45, 1.05, d + t * .3 - .15);
        return [...mx(mx(cool, warm, sm(.3, .7, M[i] * .5 + d * .45)), core, hot * (lit ? .55 : .2)), clamp(a, 0, .86)];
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
    return one;
}
module.exports = bake;
