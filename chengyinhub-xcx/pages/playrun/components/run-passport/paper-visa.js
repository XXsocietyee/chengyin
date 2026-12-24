// 纸本前面各站的那几张纸，和最后升上来的那张票。书怎么翻在 paper-flip.js
const { random } = require('./kit.js');
const { pass: PASS, home: HOME } = require('./times.js');
const { seg } = require('./print-gl.js');
const S_ = require('./paper-stop.js');
const { slot } = require('./ticket.js');

// 走过的每一站盖在哪一页、上半还是下半。最后一站不在里面，它留给玩家自己盖。只有数
// 站名要 trip.stops；没有就写「第几站」，不拿别的名字顶上
function visas(trip, n, seed) {
  const R = random(seed + 63), names = trip.stops || [], all = Array.from({ length: Math.max(0, trip.done - 1) }, (_, i) => (names[i] || {}).name || (i ? `第 ${i + 1} 站` : trip.from || '第 1 站'));
  const one = (stop, up, a, i) => { const size = .92 + .2 * R(), x = up ? .70 - .36 * a + (R() - .5) * .08 : .30 + .38 * a + (R() - .5) * .08; return { stop, up, seed: i * 7 + up, size, x, y: .5 + (R() - .5) * .16, turn: (R() - .5) * .62, ink: .62 + .3 * R() }; };
  return Array.from({ length: n }, (_, i) => (all.length ? [one(all[i % all.length], i % 2, i % 3 ? 1 : 0, i), ...(all.length > n && i < all.length - n ? [one(all[n + i], 1 - i % 2, i % 2, i)] : [])] : []));
}
/* ---------- 前面各站的纸 ----------
   第 i 张纸一张贴图：下半是正面（跨页 i 的下页），上半是背面（跨页 i+1 的上页）。第一个跨页的上页在封面里头，单独半张。
   每张先有一份四成分辨率的，开场连翻和还没备好的时候用；load 换成清楚的，drop 退回去 */
function leaves(E, B, o) {
  const { g } = E, { Z: { W, H }, k, S, seed, make, rest, lap, trip } = B, list = o.pages || [], n = list.length, T = [], low = Math.min(.4, S / k); let gone = false;
  const image = (f) => (f ? f.stops.map((s) => s.image) : []), sides = (i) => [i + 1 < n && list[i + 1].up, i >= 0 && list[i].down], key = (i) => sides(i).flatMap(image);
  const first = (f) => { let n_ = 0; for (const p of list) for (const v of [p.up, p.down]) { if (v === f) return n_; if (!(v.wide && v === p.up)) n_ += v.stops.length; } return 0; }; // 这一面头一站是第几站
  const face = async (f, i, up, q) => {
    const c = make(W * k * q, H * k * q), x = c.getContext('2d'), z = c.width / W; x.scale(z, c.height / H);
    await S_.paintStop(x, { W, H }, f, { seed: seed + i * 14 + up, date: trip.date, route: trip.route, make, no: first(f), rest: async () => { lap('各站的页'); await rest(); if (gone) throw new Error('passport: 书已经放掉了'); }, up, k: z }); lap('各站的页'); await rest(); if (gone) throw new Error('passport: 书已经放掉了');
    const t = E.tex(c); lap('各站的页'); await rest(); return t;
  };
  // 第 -1 张只有背面：封面里头那半页
  async function build(i, q) {
    const half = i < 0, w = Math.round(E.w * q), h = Math.round(E.h * q * (half ? .5 : 1)), marks = [], put = async (f, up) => { if (f) marks.push([await face(f, i + up, up, q), up]); };
    try { const [back, front] = sides(i); await put(back, 1); await put(front, 0); } catch (e) { marks.forEach(([t]) => E.drop(t)); throw e; }
    const t = E.into(E.blank(w, h), w, h, (R) => { E.quad(E.lined, R, [0, 0, w, half ? h * 2 : h]); E.over(); marks.forEach(([m, up]) => E.quad(m, R, [0, up ? 0 : h / 2, w, half ? h : h / 2])); }); g.disable(g.BLEND); marks.forEach(([m]) => E.drop(m)); return { t, key: key(i) };
  }
  const slot = (i) => T[i + 1] || (T[i + 1] = {}), swap = async (i, name, q) => { const s = slot(i), v = await build(i, q); if (s[name]) E.drop(s[name].t); s[name] = v; };
  const load = async (i) => { for (const j of i ? [i] : [-1, 0]) { const s = slot(j), want = key(j); if (!s.big || want.some((v, a) => v !== s.big.key[a])) await swap(j, 'big', 1); } };
  return {
    n,
    // 开场用的那一份，全备
    async rough() { for (let i = -1; i < n; i += 1) if (n) await swap(i, 'small', low); },
    // 正在备的又叫一次，等同一趟
    load(i) { if (!(i >= 0 && i < n)) return Promise.resolve(); const s = slot(i); if (!s.wait) s.wait = load(i).finally(() => { s.wait = null; }); return s.wait; },
    drop(i) { (i ? [i] : [-1, 0]).forEach((j) => { const s = slot(j); if (s.big) { E.drop(s.big.t); s.big = null; } }); },
    // 第 s 个跨页（负的，-1 紧挨着盖章那一页）上页或下页的贴图；half 是只有半张
    at(s, up) { const i = s + n - (up ? 1 : 0), q = T[i + 1] || {}, v = q.big || q.small; return v ? { t: v.t, half: i < 0 } : null; },
    off() { gone = true; },
  };
}

/* ---------- 票 ---------- 位置在 ticket.js */
// 票从底下升上来，把合上的护照收在背后；到 hit 那一下沉一沉。背景在书藏好以后才亮出来，到 hit 正好是票夹那一页。[y 往下多少, 歪几度, 大小, 背景多亮]
function rise(t, sh, k) { const u = 1 - (1 - seg(t, ...HOME.rise)) ** 3, g = t - HOME.hit, j = g > 0 && t < HOME.ms ? Math.exp(-g / 85) : 0; return { y: (sh - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j, bg: seg(t, HOME.gone, HOME.hit) }; }

module.exports = { visas, leaves, slot, rise, N: PASS.flip.length };
