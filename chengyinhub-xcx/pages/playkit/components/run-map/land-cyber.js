'use strict';
/* 城市的抽象路线：黑里一条霓虹管，走到哪通电到哪。没有街、没有楼 */
const { rng, kit } = require('./land.js');
const { mx, css, noise, sheet, wash, nrm } = kit, line = (x, p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); };
module.exports = (v) => {
  const { W, H, pts, stops } = v, C = v.tint, N = noise(v.seed ^ 0x2b8d), f = { w: Math.ceil(W / 3) + 1, h: Math.ceil(H / 3) + 1, g: 3 }, wall = C.lt ? mx(C.bg, [10, 10, 16], .9) : mx(C.bg, [6, 6, 10], .6), neon = C.lt ? mx(C.acc, [255, 255, 255], .3) : C.acc;
  return (lit) => {
    const [e, x] = sheet(v), r = rng(v.seed + 21); if (!v.clear) { x.fillStyle = css(wall); x.fillRect(0, 0, W, H); wash(x, v, f, (i, X, Y) => [...mx(wall, [120, 124, 140], .5), Math.max(0, N.fbm(X / 40, Y / 40) - .42) * .3]);
      for (let i = 0; i < 240; i++) { x.fillStyle = css([150, 155, 175], .04 + r() * .06); x.fillRect(r() * W, r() * H, .5 + r(), .5 + r()); } }
    if (lit) { x.globalCompositeOperation = 'lighter'; for (const [w, a] of [[70, .018], [44, .03], [26, .05], [14, .1]]) { line(x, pts); x.lineWidth = w; x.strokeStyle = css(neon, a); x.stroke(); } x.globalCompositeOperation = 'source-over'; }
    /* 管子：玻璃边、里面、一道高光；每隔一截一个卡子 */
    line(x, pts); x.lineWidth = 5.6; x.strokeStyle = css(lit ? mx(neon, [0, 0, 0], .35) : [58, 61, 74]); x.stroke(); line(x, pts); x.lineWidth = 4.2; x.strokeStyle = css(lit ? neon : [30, 32, 42]); x.stroke(); line(x, pts); x.lineWidth = lit ? 1.9 : .8; x.strokeStyle = css(lit ? [255, 255, 250] : [130, 136, 156], lit ? .95 : .55); x.stroke();
    let far = 20; for (let i = 1; i < pts.length; i++) { const p = pts[i], a = pts[i - 1]; far += Math.hypot(p.x - a.x, p.y - a.y); if (far < 34) continue; far = 0; const [nx, ny] = nrm(pts, i); x.lineWidth = 1.8; x.strokeStyle = '#23252f'; x.beginPath(); x.moveTo(p.x + nx * 5, p.y + ny * 5); x.lineTo(p.x - nx * 5, p.y - ny * 5); x.stroke(); }
    if (lit) stops.forEach((s) => { /* 每站一个圈，管子从里面穿过 */ { const g = x.createRadialGradient(s.x, s.y, 4, s.x, s.y, 34); g.addColorStop(0, css(neon, .34)); g.addColorStop(1, css(neon, 0)); x.fillStyle = g; x.beginPath(); x.arc(s.x, s.y, 34, 0, 7); x.fill(); } x.fillStyle = css(wall); x.beginPath(); x.arc(s.x, s.y, 9, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = css(neon); x.stroke(); { x.lineWidth = 1.1; x.strokeStyle = css([255, 255, 250], .95); x.stroke(); } });
    return e;
  };
};
