'use strict';
/* 末世的抽象路线：一片没人走过的雪，每站插一块路牌。雪是细颗粒、浅浅的坑、风吹出来的短痕，光从左上来；脚印由 film.js、route-fly 画，一直踩到脚下 */
const { rng, kit } = require('./land.js');
const { mx, css, noise, sheet, wash } = kit;
module.exports = (v) => {
  const { W, H, stops } = v, snow = v.tint.bg, hi = mx(snow, [255, 255, 255], .85), lo = mx(snow, [96, 122, 158], .6), N = noise(v.seed ^ 0x77e1), f = { w: Math.ceil(W / 3) + 1, h: Math.ceil(H / 3) + 1, g: 3 }, many = W * H / 1000;
  const Z = (X, Y) => N.fbm(X / 88, Y / 80 + 4) * 20 + N.n2(X / 15 + 9, Y / 13) * 2.2;
  return (lit) => {
    const [e, x] = sheet(v), r = rng(v.seed + 41); x.fillStyle = css(snow); x.fillRect(0, 0, W, H);
    /* 雪堆慢慢起伏 */
    wash(x, v, f, (i, X, Y) => { const d = (Z(X + 3, Y + 3) - Z(X - 3, Y - 3)) * .13; return d > 0 ? [...hi, Math.min(.7, d)] : [...lo, Math.min(.5, -d * .8)]; });
    /* 浅坑：左上的边在影子里，右下接着光 */
    const pit = (X, Y, R, a) => { for (const [k, c, q] of [[.34, hi, a], [-.2, lo, a * .9]]) { const g = x.createRadialGradient(X + R * k, Y + R * k, 0, X + R * k, Y + R * k, R); g.addColorStop(0, css(c, q)); g.addColorStop(.55, css(c, q * .6)); g.addColorStop(1, css(c, 0)); x.fillStyle = g; x.beginPath(); x.arc(X + R * k, Y + R * k, R, 0, 7); x.fill(); } };
    for (let i = 0; i < many * .5; i++) pit(r() * W, r() * H, 3 + r() * 6, .3 + r() * .2);
    for (let i = 0; i < many * 2.4; i++) pit(r() * W, r() * H, .6 + r() * 1.3, .4 + r() * .35);
    /* 风：短短的几道，一深一浅挨着 */
    for (let i = 0; i < many * 1.1; i++) { const X = r() * W, Y = r() * H, l = 2.5 + r() * 6, a = -.32 + (r() - .5) * .3, dx = Math.cos(a) * l, dy = Math.sin(a) * l, q = .16 + r() * .2; for (const [o, c] of [[0, lo], [.5, hi]]) { x.strokeStyle = css(c, o ? q * 1.6 : q); x.lineWidth = .3 + r() * .25; x.beginPath(); x.moveTo(X, Y + o); x.quadraticCurveTo(X + dx * .5, Y + dy * .5 + o - l * .06, X + dx, Y + dy + o); x.stroke(); } }
    /* 颗粒：一小块铺满，缩采样时保持雪粒在地图上的间距 */
    const T = 160, k = v.keep(() => { const c = v.make(T, T), y = c.getContext('2d'), m = y.createImageData(T, T), q = rng(v.seed + 5); for (let i = 0; i < T * T; i++) { const n = q(), b = n > .5, a = Math.pow(Math.abs(n - .5) * 2, 3); m.data.set(b ? [255, 255, 255, a * 150] : [84, 108, 142, a * 88], i * 4); } y.putImageData(m, 0, 0); return c; });
    const grain = v.grainScale || 1;
    x.save(); x.setTransform(grain, 0, 0, grain, 0, 0);
    if (grain < 1) x.imageSmoothingQuality = 'high';
    for (let Y = -(v.tile[0] / grain % T); Y < v.tile[1] / grain; Y += T) for (let X = 0; X < W * v.dpr / grain; X += T) x.drawImage(k, X, Y); x.restore();
    if (!lit) return e;   // 还没人走过
    stops.forEach((s, i) => { /* 路牌：杆、一头尖的木板、影子 */ const d = i % 2 ? -1 : 1, X = s.x + 9, Y = s.y; x.strokeStyle = css([60, 80, 112], .45); x.lineWidth = 2.4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 15, Y + 7); x.stroke(); x.strokeStyle = '#3b2b1f'; x.lineWidth = 2; x.beginPath(); x.moveTo(X, Y + 1); x.lineTo(X, Y - 21); x.stroke(); /* ds-ok 路牌的影子和木杆 */
      x.fillStyle = '#8a6440'; x.beginPath(); x.moveTo(X - 8 * d, Y - 21); x.lineTo(X + 8 * d, Y - 21); x.lineTo(X + 12 * d, Y - 17); x.lineTo(X + 8 * d, Y - 13); x.lineTo(X - 8 * d, Y - 13); x.closePath(); x.fill(); x.fillStyle = css([246, 250, 255], .95); x.fillRect(X - 8.5, Y - 22.4, 17, 1.8); }); /* ds-ok 路牌的木板和积雪 */
    return e;
  };
};
