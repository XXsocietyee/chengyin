'use strict';
/* 末世的抽象路线：一片没人走过的雪，踩出来一串脚印，每站插一块路牌。没有路、没有等高线 */
const { rng, kit } = require('./land.js');
const { mx, css, noise, sheet, wash, nrm } = kit;
module.exports = (v) => {
  const { W, H, pts, stops } = v, C = v.tint, N = noise(v.seed ^ 0x77e1), f = { w: Math.ceil(W / 2) + 1, h: Math.ceil(H / 2) + 1, g: 2 }, snow = mx([150, 164, 178], C.bg, .16), hi = mx(snow, [255, 255, 255], .5), lo = mx(snow, [40, 56, 78], .5);
  const Z = (X, Y) => N.fbm((X + Y * .4) / 95, (Y - X * .25) / 34 + 4) * 26 + N.n2(X / 9, Y / 4) * 1.6;
  return (lit) => {
    const [e, x] = sheet(v), r = rng(v.seed + 41); x.fillStyle = css(snow); x.fillRect(0, 0, W, H);
    /* 风吹出来的雪纹：左上受光 */
    wash(x, v, f, (i, X, Y) => { const d = (Z(X + 2, Y + 2) - Z(X - 2, Y - 2)) * .16; return d > 0 ? [...hi, Math.min(.8, d)] : [...lo, Math.min(.75, -d)]; });
    for (let i = 0; i < 700; i++) { x.fillStyle = css([255, 255, 255], .15 + r() * .4); x.fillRect(r() * W, r() * H, .5, .5); }
    if (!lit) return e;   // 还没人走过
    let far = 0, side = 1; for (let i = 1; i < pts.length; i++) { const p = pts[i], a = pts[i - 1]; far += Math.hypot(p.x - a.x, p.y - a.y); if (far < 7.5) continue; far = 0; side = -side; const [nx, ny] = nrm(pts, i), an = Math.atan2(-nx, ny);
      x.save(); x.translate(p.x + nx * side * 2.7, p.y + ny * side * 2.7); x.rotate(an + side * .12); x.fillStyle = css(hi, .8); x.beginPath(); x.ellipse(.5, .6, 3.5, 1.75, 0, 0, 7); x.fill(); x.fillStyle = css([34, 46, 64], .85); x.beginPath(); x.ellipse(1.1, 0, 2, 1.45, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(-2.2, 0, 1.05, 1.1, 0, 0, 7); x.fill(); x.restore(); }
    stops.forEach((s, i) => { /* 路牌：杆、一头尖的木板、影子 */ const d = i % 2 ? -1 : 1, X = s.x + 9, Y = s.y; x.strokeStyle = css([24, 34, 50], .4); x.lineWidth = 2.4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 15, Y + 7); x.stroke(); x.strokeStyle = '#3b2b1f'; x.lineWidth = 2; x.beginPath(); x.moveTo(X, Y + 1); x.lineTo(X, Y - 21); x.stroke();
      x.fillStyle = '#8a6440'; x.beginPath(); x.moveTo(X - 8 * d, Y - 21); x.lineTo(X + 8 * d, Y - 21); x.lineTo(X + 12 * d, Y - 17); x.lineTo(X + 8 * d, Y - 13); x.lineTo(X - 8 * d, Y - 13); x.closePath(); x.fill(); x.fillStyle = css([246, 250, 255], .95); x.fillRect(X - 8.5, Y - 22.4, 17, 1.8); });
    return e;
  };
};
