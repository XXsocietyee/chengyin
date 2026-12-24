// 纸本前面那六页，和最后升上来的那张票。书怎么翻在 paper-flip.js
const { SEAL, clamp: cl, random } = require('./kit.js');
const { pass: PASS, home: HOME } = require('./times.js');
const { ticket, seg } = require('./print-gl.js');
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

/* ---------- 票 ---------- */
// 票从底下升上来，章落在票上；碰到的那一下票沉下去再回来，和盖在护照上是同一条曲线。[y 往下多少, 歪几度, 大小]，章同样三个数再加浓淡
function rise(t, sh, k) {
  const u = 1 - (1 - seg(t, ...HOME.rise)) ** 3, g = t - HOME.hit, j = g > 0 ? Math.exp(-g / 85) : 0, d = seg(t, HOME.hit - 330, HOME.hit), f = d * d * d, s = seg(t, HOME.hit - 420, HOME.hit - 180);
  return { y: (sh - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j, seal: { y: -84 * (1 - f), rz: 5 * (1 - f) - 9, s: 1 + .5 * (1 - f), o: cl(d * 5) }, shade: { x: 22 * (1 - f), y: 30 * (1 - f) + 2, s: 1 + .4 * (1 - f), o: s >= 0 && g < 0 ? s * (.35 + .5 * f) : 0 } };
}
const VS = 'attribute vec2 a;uniform vec2 uR;uniform vec4 uQ4;uniform vec2 uCS;varying vec2 v;void main(){v=a;vec2 q=(a-.5)*uQ4.zw,p=(uQ4.xy+vec2(uCS.x*q.x-uCS.y*q.y,uCS.y*q.x+uCS.x*q.y))/uR*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}';
const FS = 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform float uAl;uniform float uSh;void main(){gl_FragColor=uSh>0.?vec4(0.,0.,0.,uAl*(1.-smoothstep(.4,1.,length(v-.5)*2.))):texture2D(uT,v)*uAl;}';
// 票是票夹画好的：{card, seal, at: [章的中心 x、y, 宽]，都是票宽的倍数}，card 和 seal 是画布
function lifter(E, Z, { card, seal: mark, at }) {
  const P = E.program(VS, FS, ['a'], 'ticket'), c = E.tex(card, 1), m = mark && E.tex(mark, 1), k = ticket(Z.sw, Z.sh);
  return (t) => {
    if (t < HOME.rise[0]) return;
    const { g } = E, r = rise(t, Z.sh, k), X = k.x + k.w / 2, Y = k.y + k.h / 2 + r.y, put = (tx, x, y, w, h, rz, al, sh = 0) => { const a = rz * Math.PI / 180; E.bind(0, tx); E.set(P, { uR: [Z.sw, Z.sh], uQ4: [x, y, w, h], uCS: [Math.cos(a), Math.sin(a)], uAl: al, uSh: sh }); E.plain(); };
    E.over(); g.disable(g.CULL_FACE); put(c, X, Y, k.w * r.s, k.h * r.s, r.rz, 1);
    if (!m) return;
    const x = X + (at[0] - .5) * k.w * r.s, y = Y + (at[1] * k.w - k.h / 2) * r.s, z = at[2] * k.w * r.s;
    if (r.shade.o > 0) put(c, x + r.shade.x, y + r.shade.y, z * r.shade.s, z * r.shade.s, 0, r.shade.o, 1);
    if (r.seal.o > 0) put(m, x, y + r.seal.y, z * r.seal.s, z * r.seal.s, r.seal.rz, r.seal.o);
  };
}

module.exports = { visas, pages, rise, lifter, N: PASS.flip.length };
