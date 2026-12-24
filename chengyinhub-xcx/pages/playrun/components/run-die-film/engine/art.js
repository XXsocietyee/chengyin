/* 骰子的图：照 tools/run-die-film 出的 manifest.json 取，同时在用的大图最多三张（滚、落定、地面，正在下的也算），地面一直留着。取不到给 null，不抛错、不无限等。
   静止的样子不占着大图：从大图里抠出那一格存成小画布，抠完大图就放掉。 */
const {createAssets} = require('../../../core/assets.js'), {corners} = require('./plain'), {BLACK} = require('../../../skins/color.js');
const MAX = 3, SLOW = 6000, FILL = .6127, CELLS = 14, NUMS = Array.from({length: 20}, (_, i) => i + 1), GROUND = ['roll', 'face', 'face-ok', 'face-no', 'crit', 'luck', 'wait'];
/* 还没扔时手里有 k 颗幸运，朝人的是几：1～4 是那一面，5 是五瓣那朵，0 是 20 */
const waitNum = k => +k === 5 ? 'cap' : +k || 20;
/* 磕地的那几格：影子最浓的时候骰子在地上 */
const touches = a => a.map((v, i) => i).filter(i => i > 0 && (a[i] === 1 && a[i - 1] < 1 || a[i] >= a[i - 1] && a[i] > a[i + 1] || a[i] === 1 && a[i] > a[i + 1]));

/* 清单对不对。回一串毛病，空的就是好的 */
function check(m, key) {
  const s = m && m.sets && m.sets[key], bad = [], cell = m && m.cell;
  if (!s) return ['没有 ' + key];
  const clip = (c, name) => {
    if (!c || !Array.isArray(c.sheets) || c.sheets.length !== 1 || !(c.frames > 0) || !(c.cols > 0)) return bad.push(name + ' 要正好一张图');
    const w = c.cols * cell, h = Math.ceil(c.frames / c.cols) * cell;
    if (w > 2048 || h > 2048) bad.push(name + ' 超过 2048'); else if (w * h * 4 > 12 * 1048576) bad.push(name + ' 解开超过 12 MB');
  };
  if (!(cell > 0) || !(m.fps > 0)) bad.push('cell、fps 要大于 0');
  clip(s.loop, 'loop');
  for (let n = 1; n <= 20; n++) clip(s.land && s.land[n], 'land ' + n);
  /* 每种静止图该有哪几格：幸运只有落得上的那几面，没有的格不是错 */
  const need = {face: NUMS, 'face-ok': NUMS, 'face-no': NUMS, 'face-wait': [0, 1, 2, 3, 4, 5]}; for (let k = 1; k <= 5; k++) need['face-luck' + k] = NUMS.slice(0, k);
  Object.keys(need).forEach(k => {
    const at = new Map();
    need[k].forEach(n => { const f = s[k] && s[k][n]; if (!f || !f.sheet || !(f.index >= 0) || !(f.cols > 0)) return bad.push(k + ' 缺 ' + n); const id = f.sheet + '#' + f.index; if (at.has(id)) bad.push(`${k} ${at.get(id)} 和 ${n} 是同一格`); at.set(id, n); });
  });
  const g = s.ground; if (!(m.fill > 0 && m.fill <= 1) || !(m.cy > 0 && m.cy < 1)) bad.push('fill、cy 没写');
  if (!g || !g.sheet || !(g.cols > 0) || !g.index) bad.push('没有 ground');
  else { GROUND.forEach(k => { if (!(g.index[k] >= 0)) bad.push('ground 缺 ' + k); }); if (!g.loop || !s.loop || g.loop.length !== s.loop.frames) bad.push('ground.loop 格数不对'); if (!g.land || NUMS.some(n => s.land && s.land[n] && s.land[n].frames !== g.land.length)) bad.push('ground.land 格数不对'); }
  return bad;
}

/* {canvas, canvas2d, manifest, base, key} */
function createArt(o) {
  const m = o.manifest, set = m && m.sets && m.sets[o.key] || null, cell = m && m.cell || 256, fps = m && m.fps || 24, gs = set && set.ground || null;
  const src = o.canvas && o.canvas.createImage ? createAssets({canvas: o.canvas, base: o.base || '', limit: MAX}) : null;
  const live = new Map(), queue = [], cells = new Map(), plates = new Map(), asked = new Map(); let off = false, peak = 0;

  const pump = () => {
    while (!off && live.size < MAX && queue.length) {
      const e = queue.shift(); live.set(e.path, e); peak = Math.max(peak, live.size); e.on = true;
      const end = img => { if (e.over) return; e.over = true; e.img = img || null; if (!img) src.drop(e.path); e.done(e.img); if (!e.refs || !img) out(e); };
      e.end = end; e.age = 0; src.image(e.path).then(end);
    }
  };
  const out = e => { if (live.get(e.path) !== e) return; live.delete(e.path); src.drop(e.path); e.img = null; pump(); };
  /* 要一张大图。拿到的 {img, bad, wait, free()}；用完一定 free */
  const sheet = (path, front) => {
    if (off || !src || !path) return {img: null, bad: true, wait: Promise.resolve(null), free() {}};
    let e = live.get(path) || queue.find(q => q.path === path);
    if (!e) { e = {path, refs: 0}; e.wait = new Promise(r => { e.done = r; }); front ? queue.unshift(e) : queue.push(e); }
    else if (front && !e.on) { queue.splice(queue.indexOf(e), 1); queue.unshift(e); }
    e.refs++; let held = true; pump();
    return {get img() { return held ? e.img || null : null; }, get bad() { return !!e.over && !e.img; }, wait: e.wait, free() { if (!held) return; held = false; if (--e.refs) return; if (!e.on) queue.splice(queue.indexOf(e), 1); else if (e.over) out(e); }};
  };
  const clip = (c, front) => { const s = c && c.sheets && c.sheets.length === 1 ? c.sheets[0] : null, h = sheet(s, front); return {get img() { return h.img; }, get bad() { return h.bad; }, wait: h.wait, frames: c && c.frames || 1, cols: c && c.cols || 1, free: h.free}; };
  /* 样子 → 清单里哪一组。20 的金色就在 face-ok 里 */
  const group = kind => kind === 'crit' ? 'face-ok' : /^wait/.test(kind) ? 'face-wait' : kind ? 'face-' + kind : 'face';
  const spec = (kind, n) => { const f = set && set[group(kind)]; if (!f || kind === 'crit' && +n !== 20) return null; if (/^wait/.test(kind)) { const k = kind.slice(4); return String(waitNum(k)) === String(n) && f[k] || null; } return f[n] || null; };
  /* 这一格写的是几：从清单反查，两个数指着同一格就不算数 */
  const numOf = (kind, s) => { const f = set[group(kind)], a = Object.keys(f).filter(k => f[k].sheet === s.sheet && f[k].index === s.index); return a.length === 1 ? String(/^wait/.test(kind) ? waitNum(a[0]) : a[0]) : null; };
  const keep = (id, c) => { cells.set(id, c); for (const k of cells.keys()) { if (cells.size <= CELLS) break; const d = cells.get(k); cells.delete(k); if (d.cv) d.cv.width = d.cv.height = 1; } return c; };
  const small = draw => { try { const cv = o.canvas2d(cell, cell), c = cv.getContext('2d'); draw(c); return cv; } catch (e) { return null; } };

  const floor = gs ? sheet(gs.sheet, true) : null, G = gs && gs.index ? {
    get img() { return floor.img; }, at: k => { const i = gs.index[k] || 0; return {sx: i % gs.cols * cell, sy: Math.floor(i / gs.cols) * cell}; }
  } : null, loopA = gs && gs.loop || [], landA = gs && gs.land || [];

  const A = {
    /* 地面：img 没下来是 null；loop、land 是每一格影子多浓；touch 是第几格磕地 */
    ground: G, shadow: {loop: loopA, land: landA}, touch: {loop: touches(loopA), land: touches(landA)}, cy: m && m.cy || .5,
    set, cell, fps, fill: m && m.fill || FILL,
    get inUse() { return live.size; }, get peak() { return peak; },
    loop: () => clip(set && set.loop), land: n => clip(set && set.land && set.land[n]),
    has: (kind, n) => !!spec(kind, n),
    /* 静止的一格，已经抠好的才有 */
    have(kind, n) { const id = kind + '/' + n, c = cells.get(id); if (c) { cells.delete(id); cells.set(id, c); } return c || null; },
    ask(kind, n) {
      const id = kind + '/' + n, s = spec(kind, n); if (cells.has(id)) return Promise.resolve(cells.get(id)); if (asked.has(id)) return asked.get(id);
      if (off || !s || !o.canvas2d || numOf(kind, s) !== String(n)) return Promise.resolve(null);
      const h = sheet(s.sheet), p = h.wait.then(img => {
        asked.delete(id); let c = null;
        if (img && !off) { const cols = s.cols, cv = small(g => g.drawImage(img, s.index % cols * cell, Math.floor(s.index / cols) * cell, cell, cell, 0, 0, cell, cell)); if (cv) c = keep(id, {cv, num: numOf(kind, s)}); }
        h.free(); return c;
      });
      asked.set(id, p); return p;
    },
    /* 没有这种颜色的图：拿平常那一格染一层 */
    dye(n, color) {
      const id = color + '/' + n, a = A.have('', n); if (cells.has(id)) return A.have(color, n); if (!a) return null;
      const cv = small(g => { g.drawImage(a.cv, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .42; g.fillStyle = color; g.fillRect(0, 0, cell, cell); });
      return cv && keep(id, {cv, num: a.num});
    },
    /* 朝人那一面的底色：在三个角附近各取一点，要中间那个。读不出来就当是黑的 */
    plate(id, src, q) {
      if (plates.has(id)) return plates.get(id); let c = '#14151a';
      try { const g = src.getContext('2d'), r = cell / 2 * A.fill, a = corners(q, .62).map(p => [...g.getImageData(Math.round(cell / 2 + p[0] * r), Math.round(cell * A.cy + p[1] * r), 1, 1).data]).filter(p => p[3] > 200).sort((x, y) => x[0] + x[1] + x[2] - y[0] - y[1] - y[2]); if (a.length) c = '#' + a[a.length >> 1].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); } catch (e) { /* 用黑的 */ }
      plates.set(id, c); return c;
    },
    /* 同一格压黑的剪影：对手那颗灭下去时盖在上面 */
    dark(id, src) { id = 'dark/' + id; if (cells.has(id)) return A.have('dark', id.slice(5)).cv; const cv = small(g => { g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = BLACK; g.fillRect(0, 0, cell, cell); }); return cv && keep(id, {cv}).cv; },
    /* 太久没下来当作失败，别一直占着 */
    tick(ms) { [...live.values()].forEach(e => { if (!e.over && (e.age += ms) > SLOW) e.end(null); }); },
    free() { if (off) return; off = true; queue.length = 0; live.clear(); cells.forEach(c => { c.cv.width = c.cv.height = 1; }); cells.clear(); if (src) src.free(); }
  };
  return A;
}
module.exports = {createArt, check, waitNum, MAX, FILL};
