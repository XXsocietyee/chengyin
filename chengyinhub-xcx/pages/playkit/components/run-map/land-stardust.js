'use strict';
/* 星尘的抽象路线：暗处一盏一盏的灯，亮了以后灯和灯之间有一层淡光（走过的线由 film.js 画，一直连到脚下，这里不画）。没有地，也不像地图 */
const { rng, kit } = require('./land.js');
const { mx, css, noise, sheet, wash } = kit, line = (x, p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); };
module.exports = (v) => {
  const { W, H, pts, stops } = v, C = v.tint, deep = C.lt ? mx(C.bg, C.ink, .82) : mx(C.bg, [2, 3, 8], .55), warm = mx([255, 206, 140], C.acc, .35), N = noise(v.seed ^ 0x3c19), f = { w: Math.ceil(W / 6) + 1, h: Math.ceil(H / 6) + 1, g: 6 };
  return (lit) => {
    const [e, x] = sheet(v), r = rng(v.seed + 9); if (!v.clear) { x.fillStyle = css(deep); x.fillRect(0, 0, W, H); wash(x, v, f, (i, X, Y) => [...mx(deep, C.acc2, .5), Math.max(0, N.fbm(X / 120, Y / 120) - .45) * .5]); }
    for (let i = 0; i < 260; i++) { x.fillStyle = css([225, 230, 255], .05 + r() * .13); x.beginPath(); x.arc(r() * W, r() * H, .3 + r() * .5, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'lighter';
    if (lit) { for (const [w, a] of [[34, .025], [22, .04], [12, .07]]) { line(x, pts); x.lineWidth = w; x.strokeStyle = css(warm, a); x.stroke(); }
      for (let i = 3; i < pts.length; i += 3) { const p = pts[i]; x.fillStyle = css([255, 240, 214], .25 + r() * .4); x.beginPath(); x.arc(p.x + (r() - .5) * 9, p.y + (r() - .5) * 9, .4 + r() * .7, 0, 7); x.fill(); } }
    for (const s of stops) { const R = lit ? 46 : 13, g = x.createRadialGradient(s.x, s.y, 0, s.x, s.y, R), k = lit ? 1 : .2; g.addColorStop(0, css([255, 246, 226], .95 * k)); g.addColorStop(.07, css(warm, .75 * k)); g.addColorStop(.3, css(warm, .2 * k)); g.addColorStop(1, css(warm, 0)); x.fillStyle = g; x.beginPath(); x.arc(s.x, s.y, R, 0, 7); x.fill(); }
    return e;
  };
};
