// 故事页后面会动的那几样（云、闪电、光芒、霾、浮尘、星云、星星），各烘一张透明的图，交给 components/story-air 去挪。静的那张底（backdrop.js）照旧垫着。
// 只给开了掷骰的主题；减弱动态、低端机不烘，就停在静的那一张。
//   sync(key, look, weather)  静的底换了就跟着换；一张一张来，中间让一让
//   ends({ top, bottom })     Skyline 盖两头的那几片，两头让多少变了重画
const { pending, invalidate } = require('../core/lifetime.js');
const { kit: K } = require('./ground.js');
const M = require('../components/story-air/model.js');
const { bands } = require('../components/story-veil/model.js');
const WAIT = 500, GAP = 40;

const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const F = [205, 214, 255], WHITE = [255, 255, 255];
const PLAIN = 6.4, LINE = 5.4;   // 打闪最亮时，字和整片底、字和闪电那一道至少差几倍；雨丝压上去还会再亮一截，留了余地

/** 底 base 上最多盖几成 to，字色 ink 还差得到 want 倍；字比底暗的不管，亮了只会更清楚 */
function most(base, to, ink, want, top) {
  if (lum(ink) < lum(base)) return top;
  const max = (lum(ink) + 0.05) / want - 0.05;
  if (lum(mix(base, to, top)) <= max) return top;
  let a = 0, b = top;
  for (let i = 0; i < 12; i += 1) { const m = (a + b) / 2; if (lum(mix(base, to, m)) <= max) a = m; else b = m; }
  return a;
}

// sky 只用于上下分层、需要另剪边缘的布局。
function createAir({ world, page, sky = () => false, bank }) {
  let job = 0, used = null, timer = null, key = '', mine = [], strips = null, edge = null, cut = '';
  const env = () => { const w = wx.getWindowInfo(); return { W: w.windowWidth, H: w.windowHeight }; };
  const canvas = (w, h) => { const c = K.canvasOf(w, h); mine.push(c); return c; };
  const drop = (c) => { K.drop(c); mine = mine.filter((x) => x !== c); };
  const saves = {};
  const save = (c, jpg, keep) => new Promise((ok, no) => {
    const id = job;
    const finish = pending(saves, r => {
      if (id !== job) { no(new Error('换了')); return; }
      if (!r || !r.tempFilePath) { drop(c); no(r); return; }
      if (!keep) drop(c);
      ok(r.tempFilePath);
    });
    wx.canvasToTempFilePath({ canvas: c, fileType: jpg ? 'jpg' : 'png', quality: 0.94, success: finish, fail: finish });
  });
  const rest = () => new Promise((ok) => { timer = setTimeout(ok, GAP); });

  /** 一条能一直往左走的：先画一圈，再接着铺够长；纱直接染在上面 */
  async function strip(W, H, k, y, h, kind, draw) {
    const T = M.TILE[k], span = W * T.n, wide = span + W + M.LEFT * 2;
    // 已经知道两头的尺寸时，首剪沿用刚画好的那张。之后只留画法，尺寸变了再用同一种子重画。
    function paint() {
      const ring = canvas(span / 2, h / 2), c = canvas(wide / 2, h / 2), x = c.getContext('2d'), r = ring.getContext('2d');
      r.scale(0.5, 0.5); draw(r, span, h);
      for (let at = M.LEFT - span; at < wide; at += span) x.drawImage(ring, at / 2, 0, span / 2, h / 2);
      drop(ring);
      x.save(); x.scale(0.5, 0.5); x.translate(0, -y); x.globalCompositeOperation = 'source-atop'; K.veil(x, wide, H, kind); x.restore();
      return c;
    }
    const c = paint(), keep = sky() && !!edge;
    const u = await save(c, false, keep);
    if (strips && sky()) strips[k] = { c: keep ? c : null, paint, y, h };
    return { u, y, h };
  }
  const flashTop = H => edge ? edge.top : H * 0.13;
  /** 两张闪电并排：整片亮，加一道分叉的（5506、5511–5514）。读字的那一段压到字还看得清 */
  function lightning(x, cell, W, H, rows, ink) {
    const at = (y) => rows[Math.min(rows.length - 1, Math.max(0, Math.floor(y / H * rows.length)))];
    const from = flashTop(H);
    const cap = (y) => { const f = most(at(y), F, ink, PLAIN, 0.62), k = Math.min(1, Math.max(0, (from - y) / 40)); return [f + (0.62 - f) * k, Math.max(k, most(mix(at(y), F, f), WHITE, ink, LINE, 1))]; };   // 顶栏那一条没有正文，照网页那么亮
    const N = 48, stops = Array.from({ length: N + 1 }, (_, i) => cap(i / N * H)), fill = (c, j, w, col) => { const g = c.createLinearGradient(0, 0, 0, H); stops.forEach((s, i) => g.addColorStop(i / N, K.rgba(col, s[j].toFixed(3)))); c.fillStyle = g; c.fillRect(0, 0, w, H); };
    fill(x, 0, cell * 2, F);
    const b = canvas(cell, H), c = b.getContext('2d'), r = K.rng(19);
    [0, 1].forEach((n) => {
      c.save(); c.clearRect(0, 0, cell, H);
      const bolt = [[(cell - W) / 2 + W * (0.2 + r() * 0.65), 0]], forks = [];
      let [px, py] = bolt[0];
      while (py < H * 0.92) {
        py += 14 + r() * 24; px += (r() - 0.5) * 34; bolt.push([px, py]);
        if (r() < 0.3) { const f = [[px, py]]; let fx = px, fy = py; for (let j = 0; j < 4; j += 1) { fx += (r() < 0.5 ? -1 : 1) * (10 + r() * 22); fy += 16 + r() * 22; f.push([fx, fy]); } forks.push(f); }
      }
      const line = (pts, w, blur) => { c.shadowBlur = blur; c.lineWidth = w; c.beginPath(); pts.forEach(([p, q], i) => (i ? c.lineTo(p, q) : c.moveTo(p, q))); c.stroke(); };
      c.lineJoin = c.lineCap = 'round'; c.strokeStyle = 'rgb(255,255,255)'; c.shadowColor = 'rgba(190,205,255,1)'; /* ds-ok 网页闪电 */
      line(bolt, 4.2, 34); line(bolt, 1.8, 0); forks.forEach((f) => line(f, 1.4, 18));
      c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)'; c.globalCompositeOperation = 'destination-in'; fill(c, 1, cell, WHITE); c.restore();
      x.drawImage(b, n * cell, 0);
    });
    drop(b);
  }
  /** 静的那张从上到下 64 段，每段最亮的颜色；字压在它上面 */
  function brightest(W, H, P, kind) {
    const c = canvas(W, H), s = canvas(12, 64); let out = [];
    K.sky(c.getContext('2d'), W, H, P, kind);
    const x = s.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(c, 0, 0, 12, 64); drop(c);
    try { const d = x.getImageData(0, 0, 12, 64).data; for (let y = 0; y < 64; y += 1) { let best = [0, 0, 0]; for (let i = 0; i < 12; i += 1) { const q = [0, 1, 2].map((j) => d[(y * 12 + i) * 4 + j]); if (lum(q) > lum(best)) best = q; } out.push(best); } } catch (e) { out = []; }
    drop(s); return out;
  }

  async function weather(look, kind, me, ok) {
    const { W, H } = env(), P = world.WX[kind] || world.WX.storm, out = { k: 'sky', W, H }, step = async () => { await rest(); ok(); };
    if (me.reuse) return bolt({ ...me.reuse }, P, kind, me, step);
    const bg = canvas(W, H); K.sky(bg.getContext('2d'), W, H, P, kind, true);
    if (sky()) try { const d = bg.getContext('2d').getImageData(0, 0, 1, H).data; out.col = Array.from({ length: Math.ceil(H / 4) }, (_, i) => '#' + [0, 1, 2].map((j) => d[i * 16 + j].toString(16).padStart(2, '0')).join('')); } catch (e) { /* 读不到像素：两头照旧用图 */ }
    out.bg = await save(bg, true); await step();
    if (P.cloud) {
      const near = K.nearer(P.cloud);
      out.far = await strip(W, H, 'far', 0, K.tall(H, P.cloud[2]), kind, (c, w, h) => K.bank(c, w, h, P.cloud, 11, true)); await step();
      out.near = await strip(W, H, 'near', 14, K.tall(H, near[2]), kind, (c, w, h) => K.bank(c, w, h, near, 23, true)); await step();
    }
    if (P.haze) { out.haze = await strip(W, H, 'haze', 0, H, kind, (c, w, h) => K.smog(c, w, h, true)); await step(); }
    if (P.sun) {
      const c = canvas(400, 400), x = c.getContext('2d'); x.scale(2, 2); x.translate(100, 100); K.rays(x); out.rays = await save(c); await step();
      out.motes = { w: W + 40 };
      for (const [k, seed] of [['slow', 5], ['fast', 9]]) {   // 5529–5530：46 颗，近的快、亮、大
        const w = W + 40, s = Math.min(1.5, 1360 / (w * 2)), m = canvas(w * 2 * s, H * s), q = m.getContext('2d'), r = K.rng(seed); q.scale(s, s);
        for (let i = 0; i < 24; i += 1) { const z = (r() + (k === 'fast' ? 1 : 0)) / 2, px = 3 + r() * (w - 6), py = r() * H, a = (0.25 + 0.45 * z) * (0.6 + 0.4 * Math.sin(r() * 6.28)); q.fillStyle = `rgba(255,252,236,${a.toFixed(3)})`; [0, w].forEach((d) => { q.beginPath(); q.arc(px + d, py, 0.6 + z * 1.2, 0, 6.29); q.fill(); }); }
        out.motes[k] = await save(m); await step();
      }
      out.leaf = 'rgba(153,127,84,.75)';   // 5532 的颜色压上那层纱
    }
    return P.bolt ? bolt(out, P, kind, me, step) : out;
  }
  async function bolt(out, P, kind, me, step) {
    const { W, H } = out;
    const cell = Math.min(W + 60, 680), rows = brightest(W, H, P, kind); await step();
    me.top = flashTop(H);
    delete out.flash;
    if (rows.length) { const c = canvas(cell * 2, H); lightning(c.getContext('2d'), cell, W, H, rows, me.ink); out.flash = { u: await save(c), w: cell }; await step(); }
    return out;
  }
  async function stardust(look, me, ok) {
    const { W, H } = env(), out = { k: 'star', W, H }, step = async () => { await rest(); ok(); };
    const base = world.create(look, W, H, { colorsOnly: true }), C = base.C, day = C.light; world.free(base);
    out.tone = `rgb(${C.bg.join(',')})`; out.star = (day ? [30, 34, 48] : [235, 240, 255]).join(',');
    // 5298–5304：四十团雾。网页那张只有 1.4 屏，转起来会露出四条边；这里往外多画一圈，不切断
    const iw = W * 1.4, ih = H * 1.4, pad = iw * 0.34, w = iw + pad * 2, h = ih + pad * 2, c = canvas(w / 3, h / 3), x = c.getContext('2d'), r = K.rng(3), fog = day ? [60, 66, 80] : [150, 160, 190];
    x.scale(1 / 3, 1 / 3); x.globalCompositeOperation = day ? 'multiply' : 'lighter';
    for (let i = 0; i < 40; i += 1) { const px = iw * (0.2 + r() * 0.6 + Math.sin(i) * 0.12), py = ih * (0.15 + r() * 0.7), rad = iw * (0.08 + r() * 0.3), al = 0.02 + r() * 0.03; K.glow(x, pad + px, pad + py, 0, rad, [[0, K.rgba(i % 5 ? fog : C.acc, al)], [1, K.rgba(fog, 0)]]); }
    out.neb = { u: await save(c), w, h }; await step();
    out.stars = [];
    for (const seed of [7, 41]) {
      const s = Math.min(2, 1360 / H, 1360 / W), n = canvas(W * s, H * s), q = n.getContext('2d'), z = K.rng(seed); q.scale(s, s);
      for (let i = 0; i < 180; i += 1) { const px = z() * W, py = z() * H, b = Math.pow(z(), 3), warm = z() < 0.08, a = Math.min(1, (0.6 + b * 0.4) * (0.6 + 0.4 * Math.sin(z() * 6.28)) / 0.6); q.fillStyle = K.rgba(warm ? (day ? [80, 60, 30] : [255, 228, 196]) : (day ? [30, 34, 48] : [235, 240, 255]), a.toFixed(2)); q.beginPath(); q.arc(px, py, 0.5 + b * 0.45, 0, 6.29); q.fill(); }
      out.stars.push(await save(n)); await step();
    }
    return out;
  }

  const put = (air) => { page._diceSet({ air }); };
  function clear() { job += 1; invalidate(saves); clearTimeout(timer); timer = null; mine.slice().forEach(drop); strips = null; cut = ''; used = null; }
  function off() { clear(); key = ''; if (page && page.data.dice.air) put(null); }

  /** 盖两头的那几片（Skyline 没有渐变遮罩）：从会动的那几条上剪下来，越往里越透，和 story-veil 那几条同一套深浅 */
  async function trim(id) {
    const air = page.data.dice.air, H = env().H;
    if (used && edge && used.air.k === 'sky' && used.cut !== edge.top + ',' + edge.bottom) { const [a, b, c, d] = used.by; bank.drop(used.key); clear(); key = ''; me.sync(a, b, c, d); return; }   // 两头让的变了：剪过的那几片对不上，重来
    if (!sky() || !strips || !edge || !air || air.k !== 'sky') return;
    const now = edge.top + ',' + edge.bottom; if (now === cut) return; cut = now;
    const sources = Object.values(strips);
    try { await clip(id, now, air, bands(edge, H), H); }
    finally { for (const s of sources) if (s.c) { drop(s.c); s.c = null; } }
  }
  async function clip(id, now, air, row, H) {
    const add = {};
    for (const k of Object.keys(strips)) {
      const s = strips[k]; add[k] = Object.assign({}, air[k]);
      for (const e of ['top', 'bottom']) {
        const half = row.length / 2, part = e === 'top' ? row.slice(0, half) : row.slice(half), y0 = Math.max(s.y, Math.floor(part[0].y)), y1 = Math.min(s.y + s.h, H, Math.ceil(part[half - 1].y + part[half - 1].h));
        if (y1 - y0 < 2) { delete add[k][e]; continue; }
        if (!s.c) s.c = s.paint();
        const c = canvas(s.c.width, y1 - y0), x = c.getContext('2d'); x.drawImage(s.c, 0, (y0 - s.y) / 2, s.c.width, (y1 - y0) / 2, 0, 0, s.c.width, y1 - y0);
        const id2 = x.getImageData(0, 0, c.width, c.height), d = id2.data;
        for (let y = 0; y < c.height; y += 1) {
          const b = part.find((q) => y0 + y + 0.5 < q.y + q.h) || part[half - 1], o = b.o;
          for (let i = y * c.width * 4 + 3, n = i + c.width * 4; i < n; i += 4) { const a = d[i] / 255; d[i] = a * o / (1 - a + a * o || 1) * 255; }   // 底下已经有一份云：盖上去以后正好还是原来那么浓
        }
        x.putImageData(id2, 0, 0);
        const u = await save(c); if (id !== job || cut !== now) return;
        add[k][e] = { u, y: y0, h: y1 - y0 };
      }
    }
    put(Object.assign({}, page.data.dice.air, add));
  }
  const name = (k) => { const { W, H } = env(); return [k, W, H, sky() ? 1 : 0].join('|'); };

  const me = {
    sync(next, look, kind, ink) {
      if (!page) return;
      const still = page.data.reducedMotion || page.data.liteDevice;
      if (next === key) return;
      if (key) off();
      if (still) return;
      key = next; const id = job, style = String(look.style).toUpperCase(), pen = { ink };
      // 图案种子固定，按绘制输入复用，不把主题中无关的网址交给文件检查。
      const cacheKey = name(JSON.stringify([style, look.palette, !!look.dice, look.seed, kind, ink]));
      const flashKey = top => cacheKey + '|flash|' + top;
      const old = bank && bank.get(cacheKey);
      if (style === 'PAPER') { const { W, H } = env(); put({ k: 'paper', W, H, light: (world.PAPER[String(look.palette || 'DEFAULT').toUpperCase()] || world.PAPER.WHITE).light }); return; }
      const ok = () => { if (id !== job) throw new Error('换了'); };
      const fresh = () => { strips = {}; timer = setTimeout(bake, WAIT); };
      const bake = async () => {
        try {
          const air = await (style === 'SURVIVAL' ? weather(look, kind, pen, ok) : stardust(look, pen, ok)); ok();
          put(air); await trim(id).catch(() => {}); ok();
          // 顶栏量框早晚交错时，另一种亮度只存闪电文件，仍占原图池的一个名额。
          if (pen.reuse && air.flash) bank.set(flashKey(pen.top), air.flash);
          else if (!pen.reuse && bank && (!sky() || air.k !== 'sky' || cut)) bank.set(cacheKey, { air: cut ? page.data.dice.air : air, cut, top: pen.top });
        } catch (e) { if (id === job) clear(); }   // 画不了：静的那张还在
      };
      if (!old) { fresh(); return; }
      timer = setTimeout(() => bank.here(old, () => { if (id === job) fresh(); }, () => {
        if (id !== job) return;
        // 顶栏高度影响闪电的亮度，天和远近两条云仍可直接用。
        if (!sky() && old.air.flash && old.top !== flashTop(old.air.H)) {
          const top = flashTop(old.air.H), flash = bank.get(flashKey(top));
          const redraw = () => { if (id === job) { pen.reuse = old.air; bake(); } };
          if (!flash) return redraw();
          bank.here(flash, redraw, () => {
            if (id !== job) return;
            if (top !== flashTop(old.air.H)) return redraw();
            put({ ...old.air, flash });
          });
          return;
        }
        if (sky()) used = { ...old, key: cacheKey, by: [next, look, kind, ink] };
        put(old.air); trim(id).catch(() => {});
      }), WAIT);
    },
    ends(e) { if (!page) return; edge = e; trim(job).catch(() => {}); },
    off,
    // 导出和文件检查可能晚回，sky 也是捕获页面的函数。
    free() { clear(); key = ''; page = sky = null; },
  };
  return me;
}

module.exports = { createAir, most, lum, mix };
