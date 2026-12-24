// 骰子碎成的光，和它们合成的一排实心图形。光飞到就没了，落定以后画布上只有图形；手拨过线，那一个竖着翻成另一样。
// 只有数和一块二维画布，不碰 wx。位置都是屏幕坐标，时间都是秒。
const { KS, TINT, BOX, LONG, stamp } = require('./solid.js');
const BAR = 76;
/* 节奏都在这儿：碎开以后 first 秒第一个蹦出来，再过 span 秒最后一个；pop 弹多久；fly 光飞多久；flip 翻一面；gap 连着翻隔多久 */
const T = { first: 0.38, span: 0.66, pop: 0.32, fly: 0.34, flip: 0.24, gap: 0.045, away: 0.26 }, EACH = 12;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 蹦出来：先冲过头，再缩回去一点，停住 */
const spring = u => (u >= 1 ? 1 : 1 - Math.pow(1 - u, 2.4) * Math.cos(u * Math.PI * 2.4));

/** 这一排图形多大、上下错开多少（挤的时候一上一下） */
const sizeOf = u => Math.min(29, u * (u < 26 ? 1.5 : 0.98)), liftOf = (i, u) => (u < 26 ? (i % 2 ? 1 : -1) * Math.min(13, sizeOf(u) * 0.42) : 0);

/** o：{N, v, lay, look, light, W, top 这一条的上沿, ready 一上来就是摆好的, still 减弱动态, die:{x, y, r}, rand, land(k) 一个蹦出来了, all() 全停稳了} */
function createDust(o) {
  const { N, lay, light, die } = o, rand = o.rand || Math.random, u = lay.u, GS = sizeOf(u), half = GS * BOX / LONG / 2, far = GS * 0.5 + 9;
  const bx = (o.W - lay.w) / 2, mid = o.top + BAR / 2, tint = TINT[light ? 'light' : 'dark'];
  let v = o.v, hold = null, hx = 0, sway = [0, 0], knobs = lay.knobs(v), t = -1, age = 0, slot = 0, gone = 0, up = false, over = !!o.ready, moving = true, spr = null, grains = [];
  const kind = i => (i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck');
  /* 这一个该站在哪；离把手太近就往边上让 */
  const home = i => { let x = lay.mid(i, v); for (let n = 0; n < 2; n++) { const d = x - (hold === n ? hx : knobs[n]) - sway[n]; if (Math.abs(d) < far) x += (d < 0 ? -1 : 1) * (far - Math.abs(d)); } return x; };
  /* k 现在是哪一样，goal 该是哪一样；p 蹦出来多久了；turn 什么时候开始翻 */
  const list = Array.from({ length: N }, (_, i) => ({ k: kind(i), goal: kind(i), x: home(i), vx: 0, at: T.first + T.span * Math.pow(i / Math.max(1, N - 1), 0.9), p: o.ready ? 9 : -1, turn: null }));
  function smash() {
    t = 0; grains = [];
    list.forEach((q, i) => {
      for (let j = 0; j < EACH; j++) {
        const a = rand() * 6.283, r = Math.sqrt(rand()) * die.r * 0.9, sp = 90 + 330 * rand();
        grains.push({ i, k: q.k, x: die.x + Math.cos(a) * r, y: die.y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 130, s: 1 + rand() * 1.6, end: q.at - rand() * 0.05, dx: (rand() - 0.5) * GS * 0.5, dy: (rand() - 0.5) * GS * 0.5, g: null });
      }
    });
  }
  function step(dt) {
    age += dt; if (t >= 0) t += dt; let busy = grains.length > 0 || !over || up;
    grains = grains.filter(g => {
      if (t >= g.end) return false; const u = (t - g.end + T.fly) / T.fly;
      if (u < 0) { const k = Math.exp(-dt * 4.4); g.vx *= k; g.vy = g.vy * k + 60 * dt; g.x += g.vx * dt; g.y += g.vy * dt; return true; }
      if (!g.g) g.g = [g.x, g.y]; const e = u * (2 - u) * 0.55 + u * u * 0.45;
      g.x = g.g[0] + (bx + list[g.i].x + g.dx - g.g[0]) * e; g.y = g.g[1] + (mid + liftOf(g.i, lay.u) + g.dy - g.g[1]) * u * u; return true;
    });
    list.forEach((q, i) => {
      if (q.p >= 0) q.p += dt; else if (t >= q.at) { q.p = t - q.at; o.land(q.k); }
      if (q.p < T.pop * 1.4) busy = true;
      const to = home(i); q.vx += ((to - q.x) * 340 - q.vx * 30) * dt; q.x += q.vx * dt; if (Math.abs(to - q.x) < 0.05 && Math.abs(q.vx) < 2) { q.x = to; q.vx = 0; } else busy = true;
      if (q.turn !== null) { busy = true; const w = age - q.turn; if (w >= T.flip * FLAT) q.k = q.goal; if (w >= T.flip) q.turn = null; }
    });
    if (up) gone = Math.min(1, gone + dt / T.away);
    if (!over && list.every(q => q.p >= T.pop)) { over = true; o.all(); }
    moving = busy;
  }
  const FLAT = 0.32;      // 翻到几成时正好是侧面：这一刻换图
  /* 一个现在的高矮胖瘦：蹦出来是整个变大，翻面只压高度，翻完再弹一下 */
  function size(q) {
    const s = o.still ? 1 : spring(q.p / T.pop); if (q.turn === null || age < q.turn) return [s, s];
    const w = (age - q.turn) / T.flip, e = FLAT * 2; return w < e ? [s, s * Math.max(0.04, Math.abs(Math.cos(Math.PI * w / e)))] : (n => [n, n])(s * (1 + 0.17 * Math.sin(Math.PI * (w - e) / (1 - e))));
  }
  function prints(k, make) {
    const px = Math.ceil(half * 2 * k); spr = { k, dot: {}, lit: {} };
    KS.forEach(n => {
      spr[n] = stamp(make, n, o.look, light, px); spr.lit[n] = stamp(make, n, 'lit', light, px);
      const q = spr.dot[n] = make(24, 24), x = q.getContext('2d'), g = x.createRadialGradient(12, 12, 0, 12, 12, 12), c = tint[n];
      g.addColorStop(0, c[1]); g.addColorStop(0.35, c[0]); g.addColorStop(1, c[0] + '00'); x.fillStyle = g; x.fillRect(0, 0, 24, 24);
    });
  }
  return {
    smash, step, size: GS,
    /** 拨过了、手挪了、把手自己晃了：图形跟着让；换了样的一个接一个翻 */
    set(q) {
      const back = q.v.hp + q.v.sta < v.hp + v.sta || q.v.hp < v.hp; v = q.v; hold = q.hold; hx = q.hx; sway = q.sway || [0, 0]; knobs = lay.knobs(v); moving = true;
      const late = list.map((n, i) => i).filter(i => list[i].goal !== kind(i)); if (back) late.reverse();      // 从手边那个开始，往手走的方向翻
      slot = clamp(slot, age, age + 0.3);
      late.forEach(i => { const n = list[i]; n.goal = kind(i); if (o.still || n.p < 0) n.k = n.goal; else if (n.turn === null || age - n.turn >= T.flip * FLAT) { n.turn = slot; slot += T.gap; } });
      if (o.still) list.forEach((n, i) => { n.x = home(i); });
    },
    /** 出发：往上飘着淡掉 */
    leave() { up = moving = true; grains = []; },
    /** 停稳了就不用再画 */
    get quiet() { return !moving; },
    /** c 画布，k 倍数，top 画布上沿在屏幕哪儿，make(w, h) 要一块小画布 */
    draw(c, k, top, w, h, make) {
      if (!spr || spr.k !== k) prints(k, make); const put = (im, x, y, a, s) => { c.globalAlpha = a; c.drawImage(im, x - half * s[0], y - half * s[1], half * 2 * s[0], half * 2 * s[1]); };
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); c.translate(0, -top);
      list.forEach((q, i) => {
        if (q.p < 0 || gone >= 1) return; const s = size(q), x = bx + q.x, y = mid + liftOf(i, u) - 34 * gone * gone, f = o.still || up ? 0 : Math.sin(Math.PI * clamp((q.p / T.pop - 0.2) / 1.2, 0, 1));
        put(spr[q.k], x, y, 1 - gone, s); if (f > 0.01) put(spr.lit[q.k], x, y, f * 0.75, s);
      });
      c.globalAlpha = 1; grains.forEach(g => c.drawImage(spr.dot[g.k], g.x - g.s * 2, g.y - g.s * 2, g.s * 4, g.s * 4));
    },
    /** 没有画布时：每一个的样式，位置从这一条的左上角算 */
    box: half * 2,
    cells() { return list.map((q, i) => { const s = size(q), n = z => Math.round(z * 100) / 100; return { id: i, k: q.k, css: `opacity:${q.p < 0 ? 0 : n(1 - gone)};transform:translate(${n(q.x - half)}px,${n(BAR / 2 + liftOf(i, u) - half - 34 * gone * gone)}px) scale(${n(s[0])},${n(s[1])})` }; }); },
    get grains() { return grains; },
    /** 每一个现在是什么、在哪、翻着没有 */
    get list() { return list.map((q, i) => { const s = size(q); return { k: q.k, goal: q.goal, x: bx + q.x, y: mid + liftOf(i, u), w: s[0], h: s[1], turn: q.turn !== null && age >= q.turn, on: q.p >= 0 }; }); },
  };
}
module.exports = { createDust, sizeOf, liftOf, BAR, T };
