// 骰子碎成的光，飞进心、闪电、星三颗图形；下面一根分三段的实心条，一点一格。光飞到就没了，落定以后画布上只有图形和条。
// 只有数和一块二维画布，不碰 wx。位置都是屏幕坐标，时间都是秒。落定一次到位：不来回摆，停了一个像素都不动，只有三颗图形自己轻轻地动。
const { KS, TINT, BOX, LONG, stamp, css, stack, block, print, svg } = require('./solid.js');
const { home: ease } = require('../../run-duel/engine/ease.js');      // 和样式里 .rp__col 那条是同一条，图形和它旁边的数字才走在一起
const BAR = 76, TOP = 94, TALL = 30, G = 1.9, SEAM = 2, HAND = [13.6, 29, 5];      // 把手那一条多高；数字那一排在它上面多少；条多粗；条和把手的一格材质几像素；两格中间的细缝；把手几格宽、几格高、圆角
/* 节奏都在这儿：碎开以后 first 秒第一颗蹦出来，隔 next 秒下一颗，pop 弹多久，它的点数 tally 秒里数完；bar 秒条开始长，grow 秒长完，每格 cell 秒；fly 光飞多久 */
const T = { first: 0.27, next: 0.12, pop: 0.2, tally: 0.12, bar: 0.54, grow: 0.22, cell: 0.12, fly: 0.24, slide: 0.16, beat: 0.22, away: 0.26 }, EACH = 48;
/* 三颗自己怎么动：心跳一下（原地变大），闪电亮一下，星转一点再回来。every 隔多久，last 动多久，much 多少 */
const LIVE = { hp: { every: 1.1, last: 0.34, much: 0.07 }, sta: { every: 2.7, last: 0.3, much: 0.5 }, luck: { every: 3.4, last: 2.2, much: 0.24 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), out = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3), hump = u => (u <= 0 || u >= 1 ? 0 : Math.pow(Math.sin(Math.PI * u), 2)), n2 = z => Math.round(z * 100) / 100;

/* 条里的一格：只要填的那几层，外面的光和影子不要，不然细缝会糊上；星尘、城市里面的亮压淡，不然看着像镶了边 */
const cell = (k, w, look, light) => [block(w / G, TALL / G, Math.min(1.8, w / G * 0.3)), stack(k, look, light).filter(l => !l.w && l.d !== 'dot').map(l => (/cyber|stardust/.test(look) && l.z && l.a ? { ...l, a: l.a * 0.22 } : l))];
/** 普通视图用的六张：三颗图形，三种格 */
const pics = (look, light) => KS.reduce((a, k) => { a[k] = css(k, look, light); const [F, q] = cell(k, 24, look, light); a['b-' + k] = svg(F, q, 24 / G, TALL / G); return a; }, {});

/** o：{N, v, lay, look, light, grip 把手的材质, can(j, d) 第 j 个往 d 那边动不动得了, art 小图留在这儿、换一份也接着用, W, top 把手那一条的上沿, ready 一上来就是摆好的, still 减弱动态, die:{x, y, r}, rand, pop(k) 一颗蹦出来了, count(k) 它的数加一, all() 全停稳了} */
function createDust(o) {
  const { N, lay, light, die } = o, rand = o.rand || Math.random, half = lay.icon * BOX / LONG / 2, cw = lay.u - SEAM, bx = (o.W - lay.w) / 2, mid = o.top + BAR / 2, iy = o.top - TOP + 26, tint = TINT[light ? 'light' : 'dark'];
  let v = o.v, t = o.ready ? 99 : -1, age = 0, gone = 0, up = false, over = !!o.ready, moving = true, spr = null, grains = [];
  const kind = i => (i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck'), spot = j => { const h = lay.heads(v)[j]; return h.c - h.w / 2 + lay.icon / 2; };
  /* 图形：x 从 a 走到 b，s 什么时候开始走；at 什么时候蹦；n 数到几；beat 胀（1）还是缩（-1），从 b0 开始 */
  const heads = KS.map((k, j) => ({ k, a: spot(j), b: spot(j), s: -9, at: T.first + T.next * j, n: 0, beat: 0, b0: -9 })), at = q => q.a + (q.b - q.a) * ease((age - q.s) / T.slide);
  /* 格：was 换之前是哪一样，s 什么时候开始挪、换色 */
  const bars = Array.from({ length: N }, (_, i) => ({ k: kind(i), was: '', a: lay.mid(i, v), b: lay.mid(i, v), s: -9, at: T.bar + T.grow * i / N })), nudge = { k: '', s: -9 };
  /* 把手：手里拿着就在 hx，一格不差；松手才滑到格上。p 按下多深 */
  const grips = lay.knobs(v).map(x => ({ a: x, b: x, s: -9, p: 0 })), can = o.can || (() => true); let held = -1, hx = 0, sway = 0, dots = true;
  const gx = j => (held === j ? hx : at(grips[j]) + sway);
  const grown = (at, long) => (o.still || o.ready ? 1 : out((t - at) / long));
  function smash() {
    t = 0; grains = [];
    heads.forEach((q, j) => {
      if (!v[q.k]) return;      // 一点都没有的那颗没有光飞过去
      for (let n = 0; n < EACH; n++) {
        const a = rand() * 6.283, r = Math.sqrt(rand()) * die.r * 0.9, sp = 90 + 330 * rand();
        grains.push({ j, k: q.k, x: die.x + Math.cos(a) * r, y: die.y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 130, s: 1 + rand() * 1.6, end: q.at + (rand() - 0.6) * 0.1, g: null });
      }
    });
  }
  function step(dt) {
    age += dt; if (t >= 0) t += dt;
    grains = grains.filter(g => {
      if (t >= g.end) return false; const u = (t - g.end + T.fly) / T.fly;
      if (u < 0) { const k = Math.exp(-dt * 4.4); g.vx *= k; g.vy = g.vy * k + 60 * dt; g.x += g.vx * dt; g.y += g.vy * dt; return true; }
      if (!g.g) g.g = [g.x, g.y]; g.x = g.g[0] + (bx + at(heads[g.j]) - g.g[0]) * (u * (2 - u) * 0.55 + u * u * 0.45); g.y = g.g[1] + (iy - g.g[1]) * u * u; return true;
    });
    if (!over && t >= 0) {
      heads.forEach(q => {
        if (t >= q.at && !q.on) { q.on = true; o.pop(q.k); }
        while (q.on && q.n < v[q.k] && t >= q.at + T.tally * (q.n + 1) / v[q.k]) { q.n++; o.count(q.k); }
      });
      if (t >= T.bar + T.grow + T.cell && !grains.length && heads.every(q => t >= q.at + T.pop && q.n >= v[q.k])) { over = true; age = 0; heads.concat(bars, grips).forEach(q => { q.s = -9; }); o.all(); }
    }
    if (!o.still) grips.forEach((q, j) => { q.p = clamp(q.p + (held === j ? dt : -dt) / 0.08, 0, 1); });
    if (up) gone = Math.min(1, gone + dt / T.away);
    moving = !over || up || held >= 0 || age < 0.25 || grips.some(q => q.p > 0 || age - q.s < T.slide) || heads.some(q => age - q.s < T.slide || age - q.b0 < T.beat) || bars.some(q => age - q.s < T.slide) || age - nudge.s < T.beat;
  }
  const go = (q, to) => { if (q.b === to) return; q.a = o.still ? to : at(q); q.b = to; q.s = age; };
  /* 一颗图形现在的大小、转多少、亮多少 */
  function pose(q) {
    if (o.still) return { s: 1, r: 0, f: 0 };
    const L = LIVE[q.k], w = over && !up && v[q.k] ? hump(((age + L.every - 0.3) % L.every) / L.last) : 0, b = 1 + q.beat * 0.15 * hump((age - q.b0) / T.beat), s = grown(q.at, T.pop) * b, f = o.ready ? 0 : hump((t - q.at) / 0.4) * 0.8;
    return { s: q.k === 'hp' ? s * (1 + w * L.much) : s, r: q.k === 'luck' ? w * L.much : 0, f: Math.max(f, q.k === 'sta' ? w * L.much : 0) };
  }
  /* 顶到头的那一段：原地压一下再回来 */
  const tall = q => (q.k === nudge.k && !o.still ? 1 - 0.14 * hump((age - nudge.s) / T.beat) : 1);
  function prints(k, make) {
    const id = [o.look, light, cw, half, k, o.grip && o.grip.id].join(), box = o.art || {}; if (box.id === id) { spr = box.spr; return; }
    const px = Math.ceil(half * 2 * k); spr = { k, dot: {}, lit: {}, bar: {} }; box.id = id; box.spr = spr;
    if (o.grip) spr.hand = print(make, block(...HAND), o.grip.skin, 44 * k, BAR * k, G * k);
    KS.forEach(n => {
      spr[n] = stamp(make, n, o.look, light, px); spr.lit[n] = stamp(make, n, 'lit', light, px); const [F, l] = cell(n, cw, o.look, light); spr.bar[n] = print(make, F, l, Math.ceil(cw * k), TALL * k, G * k);
      const q = spr.dot[n] = make(24, 24), x = q.getContext('2d'), g = x.createRadialGradient(12, 12, 0, 12, 12, 12), c = tint[n];
      g.addColorStop(0, c[1]); g.addColorStop(0.35, c[0]); g.addColorStop(1, c[0] + '00'); x.fillStyle = g; x.fillRect(0, 0, 24, 24);
    });
  }
  return {
    smash, step,
    /** 拨过了：换了样的格换色，图形跟着自己那段走，涨的胀一下、少的缩一下 */
    set(next) {
      const old = v; v = next; moving = true; lay.knobs(v).forEach((x, j) => { if (j !== held) go(grips[j], x); });
      bars.forEach((q, i) => { const k = kind(i); if (q.k !== k) { q.was = q.k; q.k = k; } go(q, lay.mid(i, v)); });
      heads.forEach((q, j) => { go(q, spot(j)); if (over && v[q.k] !== old[q.k]) { q.beat = v[q.k] > old[q.k] ? 1 : -1; q.b0 = age; } });
    },
    /** 手拿着第 j 个在 x；松手给 -1，从手停的地方滑回格上 */
    hold(j, x) { if (held >= 0 && held !== j) { const q = grips[held]; q.b = lay.knobs(v)[held]; q.a = o.still ? q.b : hx; q.s = age; } held = j; hx = x; moving = true; },
    /** 示范：两根一起偏多少 */
    sway(x) { if (x !== sway) moving = true; sway = x; },
    /** 这一段到头了 */
    full(k) { nudge.k = k; nudge.s = age; moving = true; },
    /** 出发：往上飘着淡掉 */
    leave() { up = moving = true; grains = []; },
    /** 只剩三颗自己轻轻动：隔一格画一次就够 */
    get quiet() { return !moving; },
    /** c 画布，k 倍数，top 画布上沿在屏幕哪儿，make(w, h) 要一块小画布 */
    draw(c, k, top, w, h, make) {
      if (!spr || spr.k !== k) prints(k, make); const put = (im, x, y, w, h, a) => { if (a > 0.01) { c.globalAlpha = Math.min(1, a); c.drawImage(im, x - w / 2, y - h / 2, w, h); } }, lift = -34 * gone * gone, left = 1 - gone;
      const base = () => { c.setTransform(k, 0, 0, k, 0, 0); c.translate(0, -top); }; /* 没有光在飞的时候只擦、只画下面那一小块 */
      c.setTransform(k, 0, 0, k, 0, 0); const wide = dots || grains.length || up, y0 = o.top - TOP - 14; if (wide) c.clearRect(0, 0, w, h); else c.clearRect(0, y0 - top, w, TOP + BAR + 24); dots = grains.length > 0 || up; if (gone >= 1) return; base();
      bars.forEach(q => { const g = grown(q.at, T.cell), u = o.still ? 1 : clamp((age - q.s) / T.slide, 0, 1), x = bx + at(q) - cw * (1 - g) / 2, y = mid + lift, H = TALL * tall(q); if (!g) return; if (q.was && u < 1) put(spr.bar[q.was], x, y, cw * g, H, left); put(spr.bar[q.k], x, y, cw * g, H, left * (q.was ? u : 1)); });
      heads.forEach(q => { const s = pose(q), z = half * 2 * s.s; if (!s.s || (!over && !q.on)) return; c.translate(bx + at(q), iy + lift); c.rotate(s.r); const a = left * (v[q.k] ? 1 : 0.45); put(spr[q.k], 0, 0, z, z, a); put(spr.lit[q.k], 0, 0, z, z, s.f * a); base(); });
      const seen = left * (o.still || o.ready ? 1 : over ? clamp(age / 0.2, 0, 1) : 0);
      if (spr.hand && seen) grips.forEach((q, j) => {
        const z = 1 + 0.1 * q.p, x = bx + gx(j), y = mid + lift; put(spr.hand, x, y, 44 * z, BAR * z, seen); c.strokeStyle = o.grip.bg; c.lineWidth = 2.5 * z; c.lineCap = c.lineJoin = 'round';
        for (const d of [-1, 1]) { c.globalAlpha = seen * (can(j, d) ? 1 : 0.22); c.beginPath(); c.moveTo(x + d * 3.9 * z, y - 4 * z); c.lineTo(x + d * 7.8 * z, y); c.lineTo(x + d * 3.9 * z, y + 4 * z); c.stroke(); }
      });
      c.globalAlpha = 1; grains.forEach(g => c.drawImage(spr.dot[g.k], g.x - g.s * 2, g.y - g.s * 2, g.s * 4, g.s * 4));
    },
    /** 画布收掉时叫：小图还掉，再画会重做 */
    free() { if (!spr) return; [spr.hand].concat(...KS.map(n => [spr[n], spr.lit[n], spr.bar[n], spr.dot[n]])).forEach(q => { if (q) q.width = q.height = 1; }); if (o.art) o.art.id = o.art.spr = null; spr = null; },
    get grains() { return grains; }, get sealed() { return seal.slice(); },
    /** 没有画布时：每一块的样式，屏幕坐标 */
    parts() {
      const lift = -34 * gone * gone, one = (id, k, x, y, w, h, a, more) => ({ id, k, css: `width:${n2(w)}px;height:${n2(h)}px;opacity:${n2(a)};transform:translate(${n2(x - w / 2)}px,${n2(y - h / 2 + lift)}px) ${more}` });
      return bars.map((q, i) => one('b' + i, 'b-' + q.k, bx + at(q), mid, cw, TALL, grown(q.at, T.cell) * (1 - gone), `scale(1,${n2(tall(q))})`)).concat(heads.map(q => { const s = pose(q); return one(q.k, q.k, bx + at(q), iy, half * 2, half * 2, !over && !q.on ? 0 : (1 - gone) * (v[q.k] ? 1 : 0.45), `rotate(${n2(s.r)}rad) scale(${n2(s.s)})`); }));
    },
    get grains() { return grains; },
    /** 条：每一格是什么、在哪。三颗：在哪、多大、转多少、亮多少 */
    get bars() { return bars.map(q => ({ k: q.k, x: bx + at(q), w: cw * grown(q.at, T.cell), h: tall(q) })); },
    get grips() { return grips.map((q, j) => ({ x: gx(j), p: q.p })); },
    get heads() { return heads.map(q => ({ k: q.k, x: bx + at(q), y: iy, on: over || !!q.on, n: q.n, ...pose(q) })); },
  };
}
module.exports = { createDust, pics, BAR, TOP, TALL, T, LIVE, G, HAND };
