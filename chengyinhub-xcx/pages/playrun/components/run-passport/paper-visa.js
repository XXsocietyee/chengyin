// 纸本前面那六页，和最后升上来的那张票。书怎么翻在 paper-flip.js
const { SEAL, random } = require('./kit.js');
const { pass: PASS, home: HOME } = require('./times.js');
const { seg } = require('./print-gl.js');
const { draw: seal } = require('./stamp.js');
const { slot } = require('./ticket.js');
const tone = require('../../skins/passport-paper.js');

// 走过的每一站盖在哪一页、上半还是下半。最后一站不在里面，它留给玩家自己盖。只有数
// 站名要 trip.stops；没有就写「第几站」，不拿别的名字顶上
function visas(trip, n, seed) {
  const R = random(seed + 63), names = trip.stops || [], all = Array.from({ length: Math.max(0, trip.done - 1) }, (_, i) => (names[i] || {}).name || (i ? `第 ${i + 1} 站` : trip.from || '第 1 站'));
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
      await seal(c, { stop: v.stop, date: trip.date, route: trip.route, ink: tone.ink, seed: seed + v.seed }, rest); lap('站的章'); await rest();
      x.translate(d.width / 2, d.height / 2); x.rotate(v.turn); x.globalAlpha = v.ink; x.drawImage(c, -c.width / 2, -c.height / 2); c.width = c.height = 1;
      marks.push([E.tex(d), v.x * W * kx - r / 2, (v.up ? v.y : 1 + v.y) * H * kx - r / 2, r]);
    }
    out.push(E.into(E.blank(pw, ph), pw, ph, (R) => { E.quad(E.clean, R, [0, 0, pw, ph]); E.over(); marks.forEach(([t, x, y, r]) => E.quad(t, R, [x, y, r, r])); }));
    marks.forEach(([t]) => E.drop(t)); lap('盖过章的页'); await rest();
  }
  return out;
}

/* ---------- 票 ---------- 位置在 ticket.js */
// 票从底下升上来，把合上的护照收在背后；到 hit 那一下沉一沉。背景在书藏好以后才亮出来，到 hit 正好是票夹那一页。[y 往下多少, 歪几度, 大小, 背景多亮]
function rise(t, sh, k) { const u = 1 - (1 - seg(t, ...HOME.rise)) ** 3, g = t - HOME.hit, j = g > 0 && t < HOME.ms ? Math.exp(-g / 85) : 0; return { y: (sh - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j, bg: seg(t, HOME.gone, HOME.hit) }; }

module.exports = { visas, pages, slot, rise, N: PASS.flip.length };
