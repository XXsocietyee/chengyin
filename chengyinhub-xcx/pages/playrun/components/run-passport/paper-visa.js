// 纸本前面那六页，和最后升上来的那张票。书怎么翻在 paper-flip.js
const { SEAL, random } = require('./kit.js');
const { pass: PASS, home: HOME } = require('./times.js');
const { seg } = require('./print-gl.js');
const { draw: seal } = require('./stamp.js');
const tone = require('../../skins/passport-paper.js');

// 走过的每一站盖在哪一页、上半还是下半。最后一站不在里面，它留给玩家自己盖。只有数
// 站名要 trip.stops；没有就写「第几站」，不拿别的名字顶上
function visas(trip, n, seed) {
  const R = random(seed + 63), names = trip.stops || [], all = Array.from({ length: Math.max(0, trip.done - 1) }, (_, i) => names[i] || (i ? `第 ${i + 1} 站` : trip.from || '第 1 站'));
  const one = (stop, up, a, i) => { const size = .92 + .2 * R(), x = up ? .70 - .36 * a + (R() - .5) * .08 : .30 + .38 * a + (R() - .5) * .08; return { stop, up, seed: i * 7 + up, size, x, y: .5 + (R() - .5) * .16, turn: (R() - .5) * .62, ink: .62 + .3 * R() }; };
  return Array.from({ length: n }, (_, i) => (all.length ? [one(all[i % all.length], i % 2, i % 3 ? 1 : 0, i), ...(all.length > n && i < all.length - n ? [one(all[n + i], 1 - i % 2, i % 2, i)] : [])] : []));
}
// 纸还是那张空白页，只多了章。翻得快，用六成的分辨率
async function pages(E, { Z: { W, H }, k, S, seed, make, rest, lap }, trip, w, h, n) {
  const q = Math.min(.62, 1.25 * S / k), pw = Math.round(w * q), ph = Math.round(h * q), kx = pw / W, out = [], cut = Math.PI / 4;
  for (const L of visas(trip, n, seed)) {
    const marks = [];
    for (const v of L) {
      const z = SEAL.r * 2 * W * v.size * kx, c = make(z, z), r = z * (Math.abs(Math.cos(v.turn)) + Math.abs(Math.sin(v.turn))) * (Math.abs(v.turn) < cut ? 1 : 1.01), d = make(r, r), x = d.getContext('2d');
      seal(c, { stop: v.stop, date: trip.date, route: trip.route, ink: tone.ink, seed: seed + v.seed }); lap('站的章'); await rest();
      x.translate(d.width / 2, d.height / 2); x.rotate(v.turn); x.globalAlpha = v.ink; x.drawImage(c, -c.width / 2, -c.height / 2); c.width = c.height = 1;
      marks.push([E.tex(d), v.x * W * kx - r / 2, (v.up ? v.y : 1 + v.y) * H * kx - r / 2, r]);
    }
    out.push(E.into(E.blank(pw, ph), pw, ph, (R) => { E.quad(E.clean, R, [0, 0, pw, ph]); E.over(); marks.forEach(([t, x, y, r]) => E.quad(t, R, [x, y, r, r])); }));
    marks.forEach(([t]) => E.drop(t)); lap('盖过章的页'); await rest();
  }
  return out;
}

/* ---------- 票 ----------
   回来的是小程序现在这一页票夹：票的位置、大小、背景照 subpackageMember/signup 的 .deck、.wc、.gbg、.signup-scrim 算，那边改了这里要跟 */
function slot(sw, sh) { const u = sw / 750; return { x: 86.5 * u, y: Math.max(sh / 2 - 414 * u, 290 * u), w: 577 * u, h: 865 * u }; }
// 票从底下升上来，把合上的护照收在背后；到 hit 那一下沉一沉。背景在书藏好以后才亮出来，到 hit 正好是票夹那一页。[y 往下多少, 歪几度, 大小, 背景多亮]
function rise(t, sh, k) { const u = 1 - (1 - seg(t, ...HOME.rise)) ** 3, g = t - HOME.hit, j = g > 0 && t < HOME.ms ? Math.exp(-g / 85) : 0; return { y: (sh - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j, bg: seg(t, HOME.gone, HOME.hit) }; }
// 票夹的背景：封面铺满，糊开 120rpx，颜色浓一点，再压暗。小程序画布不一定有模糊滤镜，在一张小图上自己算
function mist(make, im, sw, sh) {
  const k = 48 / sw, w = 48, h = Math.round(sh * k), c = make(w, h), x = c.getContext('2d'), u = sw / 750, W = (sw + 154 * u) * 1.15 * k, H = (sh + 154 * u) * 1.15 * k, z = Math.max(W / im.width, H / im.height), M = Math.ceil((W - w) / 2), N = Math.ceil((H - h) / 2);
  const d = make(w + 2 * M, h + 2 * N), y = d.getContext('2d'), a = d.width, b = d.height; y.drawImage(im, (a - im.width * z) / 2, (b - im.height * z) / 2, im.width * z, im.height * z);
  let P = Float32Array.from(y.getImageData(0, 0, a, b).data); const s = 120 * u * 1.15 * k, r = Math.ceil(s * 2.6), G = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), sum = G.reduce((q, v) => q + v, 0);
  for (const [st, n, o, m] of [[4, a, a * 4, b], [a * 4, b, 4, a]]) { const Q = new Float32Array(P.length); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (let v = 0; v < 4; v++) { let q = 0; for (let e = Math.max(-r, -i); e <= Math.min(r, n - 1 - i); e++) q += P[j * o + (i + e) * st + v] * G[e + r]; Q[j * o + i * st + v] = q / sum; } P = Q; }
  const out = x.createImageData(w, h), D = out.data;
  for (let j = 0; j < h; j++) { const v = (j + .5) / h, dark = v < .62 ? .3 : .3 + .25 * (v - .62) / .38; for (let i = 0; i < w; i++) { const q = ((j + N) * a + i + M) * 4, p = (j * w + i) * 4, g = P[q] * .213 + P[q + 1] * .715 + P[q + 2] * .072, al = P[q + 3] / 255; for (let n = 0; n < 3; n++) D[p + n] = ((g + (P[q + n] - g) * 1.2) + 5 * (1 - al)) * (1 - dark); D[p + 3] = 255; } }
  x.putImageData(out, 0, 0); d.width = d.height = 1; return c;
}
const VS = 'attribute vec2 a;uniform vec2 uR;uniform vec4 uQ4;uniform vec2 uCS;varying vec2 v;void main(){v=a;vec2 q=(a-.5)*uQ4.zw,p=(uQ4.xy+vec2(uCS.x*q.x-uCS.y*q.y,uCS.y*q.x+uCS.x*q.y))/uR*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}';
const FS = 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform float uAl;void main(){gl_FragColor=texture2D(uT,v)*uAl;}';
// card：票夹那页 glass-deck.js 画好的正面，圆角外面透明；cover：封面原图，拿来做背景，可以没有
function lifter(E, { sw, sh }, make, { card, cover }) {
  const P = E.program(VS, FS, ['a'], 'ticket'), c = E.tex(card, 1), m = cover && E.tex(mist(make, cover, sw, sh)), k = slot(sw, sh);
  const put = (t, x, y, w, h, rz, al) => { const a = rz * Math.PI / 180; E.bind(0, t); E.set(P, { uR: [sw, sh], uQ4: [x, y, w, h], uCS: [Math.cos(a), Math.sin(a)], uAl: al }); E.plain(); };
  return (t, al = 1) => {
    if (t < HOME.rise[0]) return;
    const r = rise(t, sh, k); E.over(); E.g.disable(E.g.CULL_FACE);
    if (m && r.bg > 0) put(m, sw / 2, sh / 2, sw, sh, 0, r.bg * al);
    put(c, k.x + k.w / 2, k.y + k.h / 2 + r.y, k.w * r.s, k.h * r.s, r.rz, al);
  };
}

module.exports = { visas, pages, slot, rise, lifter, N: PASS.flip.length };
