// 纸本前面各站的那几页，和最后升上来的那张票。书怎么翻在 paper-flip.js
const { random } = require('./kit.js');
const { pass: PASS, home: HOME } = require('./times.js');
const { seg } = require('./print-gl.js');
const S_ = require('./paper-stop.js');
const { slot } = require('./ticket.js');
const { onto, noted, shown } = require('./tail.js');
const paintTail = onto(require('./paper-sum.js'), require('./skins/passport-paper.js').ink);

// 走过的每一站盖在哪一页、上半还是下半。最后一站不在里面，它留给玩家自己盖。只有数
// 站名要 trip.stops；没有就写「第几站」，不拿别的名字顶上
function visas(trip, n, seed) {
  const R = random(seed + 63), names = trip.stops || [], all = Array.from({ length: Math.max(0, trip.done - 1) }, (_, i) => (names[i] || {}).name || (i ? `第 ${i + 1} 站` : trip.from || '第 1 站'));
  const one = (stop, up, a, i) => { const size = .92 + .2 * R(), x = up ? .70 - .36 * a + (R() - .5) * .08 : .30 + .38 * a + (R() - .5) * .08; return { stop, up, seed: i * 7 + up, size, x, y: .5 + (R() - .5) * .16, turn: (R() - .5) * .62, ink: .62 + .3 * R() }; };
  return Array.from({ length: n }, (_, i) => (all.length ? [one(all[i % all.length], i % 2, i % 3 ? 1 : 0, i), ...(all.length > n && i < all.length - n ? [one(all[n + i], 1 - i % 2, i % 2, i)] : [])] : []));
}
/* ---------- 前面各站的页，和盖章后面得到的、数、路线卡 ----------
   一个跨页一张贴图，上半是上页，下半是下页。开场先有一份四成分辨率的，连翻的时候用；load 换成清楚的，drop 都放掉 */
function leaves(E, B, o) {
  const { g } = E, { Z: { W, H }, k, S, seed, make, rest, lap, trip } = B, list = o.pages || [], n = list.length, tail = o.tail || [], T = {}, of = (i) => (i < n ? list[i] : i === n ? o.here : tail[i - n - 1]), slot_ = (i) => T[i] || (T[i] = {}), low = Math.min(.4, S / k), nth = [], held = new Set(); let gone = false, no = 0;
  list.concat(o.here && o.here.up.stops ? o.here : []).forEach((p) => { const up = no; if (!p.up.wide) no += p.up.stops.length; nth.push([no, up]); no += p.down.stops.length; }); // 每一面头一站是第几站：[下页, 上页]
  const images = (i) => [of(i).up, of(i).down].flatMap(shown);
  async function build(i, q) {
    const w = Math.round(E.w * q), h = Math.round(E.h * q), had = images(i), mine = [], done = [], paper = (a, b) => { const c = make(a, b); mine.push(c); held.add(c); return c; }, free = (c) => { c.width = c.height = 1; held.delete(c); }, wait = async () => { lap('各站的页'); await rest(); if (gone) throw new Error('passport: 书已经放掉了'); };
    try {
      for (const up of [1, 0]) { const c = paper(W * k * q, H * k * q), x = c.getContext('2d'), z = c.width / W; x.scale(z, c.height / H); const f = up ? of(i).up : of(i).down; const o_ = { seed: seed + i * 14 + up, date: trip.date, route: trip.route, make: paper, rest: wait, up, no: (nth[i] || [0, 0])[up], k: z, note: noted(f) }; if (f.kind) await paintTail(x, { W, H }, f, up, o_); else await S_.paintStop(x, { W, H }, f, o_); await wait(); done.push(E.tex(c)); await wait(); }
      const t = E.into(E.blank(w, h), w, h, (R) => { E.quad(E.lined, R, [0, 0, w, h]); E.over(); done.forEach((m, j) => E.quad(m, R, [0, j * h / 2, w, h / 2])); g.disable(g.BLEND); }); return { t, had };
    } finally { if (!gone) done.forEach(E.drop); mine.forEach(free); }
  }
  const swap = async (i, name, q) => { const v = await build(i, q), s = slot_(i); if (s[name]) E.drop(s[name].t); s[name] = v; if (name === 'big' && s.small) { E.drop(s.small.t); s.small = null; } };
  const load = async (i) => { const s = slot_(i); while (!s.big || images(i).some((v, a) => v !== s.big.had[a])) await swap(i, 'big', 1); };
  return {
    async rough() { for (let i = 0; i < n; i += 1) await swap(i, 'small', low); if (o.here) await swap(n, 'big', 1); },
    // 正在备的又叫一次，等同一趟；图没换过就不重画
    load(i) { if (!of(i)) return Promise.resolve(); const s = slot_(i); if (!s.wait) s.wait = load(i).finally(() => { s.wait = null; }); return s.wait; },
    drop(i) { const s = T[i] || {}; ['big', 'small'].forEach((v) => { if (s[v]) { E.drop(s[v].t); s[v] = null; } }); },
    // 第 s 个跨页的贴图：负的是各站，-1 紧挨着盖章那一页；正的是盖章后面的，清点不在里头
    at(s) { const q = T[s + n] || {}, v = q.big || q.small; return v ? v.t : null; },
    // 走了以后那一帧可能再也不来，正画着的当场收
    off() { gone = true; held.forEach((c) => { c.width = c.height = 1; }); held.clear(); },
  };
}

/* ---------- 票 ---------- 位置在 ticket.js */
// 票从底下升上来，把合上的护照收在背后；到 hit 那一下沉一沉。背景在书藏好以后才亮出来，到 hit 正好是票夹那一页。[y 往下多少, 歪几度, 大小, 背景多亮]
function rise(t, sh, k) { const u = 1 - (1 - seg(t, ...HOME.rise)) ** 3, g = t - HOME.hit, j = g > 0 && t < HOME.ms ? Math.exp(-g / 85) : 0; return { y: (sh - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j, bg: seg(t, HOME.gone, HOME.hit) }; }

module.exports = { visas, leaves, slot, rise, N: PASS.flip.length };
