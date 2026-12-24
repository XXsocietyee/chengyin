'use strict';
/* 纸本的抽象路线：一张空白的旧纸，一支笔画过去，每站盖一枚小图戳。没有海岸、没有岛 */
const { rng, kit } = require('./land.js');
const { mx, css, noise, sheet, wash } = kit;
/* 图戳里的小图，照先后轮着用：灯、钥匙、门、伞、信、铃 */
const ART = [(x) => { x.moveTo(-3, 5); x.lineTo(-4, -1); x.lineTo(0, -5); x.lineTo(4, -1); x.lineTo(3, 5); x.closePath(); x.moveTo(0, -5); x.lineTo(0, -7); }, (x) => { x.arc(-2, -3, 3, 0, 7); x.moveTo(0, -1); x.lineTo(5, 5); x.moveTo(3, 3); x.lineTo(5, 1.5); },
  (x) => { x.moveTo(-4, 6); x.lineTo(-4, -2); x.arc(0, -2, 4, Math.PI, 0); x.lineTo(4, 6); x.closePath(); x.moveTo(1.6, 2); x.lineTo(1.6, 2.6); }, (x) => { x.arc(0, 0, 6, Math.PI, 0); x.closePath(); x.moveTo(0, 0); x.lineTo(0, 5); x.arc(1.6, 5, 1.6, Math.PI, 0, true); },
  (x) => { x.rect(-6, -4, 12, 8); x.moveTo(-6, -4); x.lineTo(0, 1.5); x.lineTo(6, -4); }, (x) => { x.moveTo(-5, 3); x.quadraticCurveTo(-3, 2, -3, -2); x.arc(0, -2, 3, Math.PI, 0); x.quadraticCurveTo(3, 2, 5, 3); x.closePath(); x.moveTo(1, 5); x.arc(0, 5, 1, 0, 7); }];
module.exports = (v) => {
  const { W, H, pts, stops } = v, C = v.tint, N = noise(v.seed ^ 0x51a7), f = { w: Math.ceil(W / 4) + 1, h: Math.ceil(H / 4) + 1, g: 4 }, pa = C.lt ? C.bg : [214, 194, 156], ink = C.lt ? C.ink : [44, 34, 26], red = [158, 44, 30], old = mx(pa, [96, 58, 20], .6);
  return (lit) => {
    const [e, x] = sheet(v), r = rng(v.seed + 11); x.fillStyle = css(pa); x.fillRect(0, 0, W, H);
    wash(x, v, f, (i, X, Y) => [...old, Math.max(0, (N.fbm(X / 120 + 70, Y / 120) - .42) * .75 + (N.fbm(X / 18, Y / 18) - .5) * .14)]);
    for (let i = 0; i < 520; i++) { const X = r() * W, Y = r() * H, a = r() * 6.3, l = 4 + r() * 12; x.strokeStyle = css(r() < .5 ? old : [255, 250, 236], .1 + r() * .14); x.lineWidth = .3 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l * .5 + r() * 3, Y + Math.sin(a) * l * .5, X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); }
    if (lit) { /* 笔：走得慢的地方粗，拐弯积一点墨 */ x.strokeStyle = css(ink, .9); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], j = N.n2(i / 9, 3) - .5, k = N.n2(i / 6, 9); x.lineWidth = 1.3 + k * 1.7; x.beginPath(); x.moveTo(a.x + j, a.y - j); x.lineTo(b.x + N.n2((i + 1) / 9, 3) - .5, b.y - N.n2((i + 1) / 9, 3) + .5); x.stroke(); } }
    else { x.setLineDash([1.6, 5]); x.lineWidth = .7; x.strokeStyle = css(ink, .3); x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.stroke(); x.setLineDash([]); }
    stops.forEach((s, i) => { if (!lit) return; /* 戳：框、小图，印得不匀 */ x.save(); x.translate(s.x, s.y); x.rotate((N.n2(i * 3.7, 1) - .5) * .5); x.fillStyle = css(pa, .85); x.fillRect(-12, -12, 24, 24); x.strokeStyle = css(red, .85); x.lineWidth = 1.7; x.strokeRect(-11, -11, 22, 22); x.lineWidth = 1.3; x.beginPath(); ART[i % ART.length](x); x.stroke(); for (let k = 0; k < 26; k++) { x.fillStyle = css(pa, .75); x.fillRect(-12 + r() * 24, -12 + r() * 24, .5 + r() * 1.3, .5 + r() * .8); } x.restore(); });
    return e;
  };
};
