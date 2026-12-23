/* 骰子的图：照 manifest.json 取，同时在用的大图最多两张（正在下的也算）。取不到给 null，不抛错、不无限等。
   静止的样子不占着大图：从大图里抠出那一格存成小画布，抠完大图就放掉。 */
const {createAssets} = require('../../../core/assets.js');
const MAX = 2, SLOW = 6000, CELLS = 10, FILL = .86;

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
  Object.keys(s).filter(k => /^face/.test(k)).concat(s.face ? [] : 'face').forEach(k => {
    const at = new Map();
    for (let n = 1; n <= 20; n++) { const f = s[k] && s[k][n]; if (!f || !f.sheet || !(f.index >= 0)) { bad.push(k + ' 缺 ' + n); continue; } const id = f.sheet + '#' + f.index; if (at.has(id)) bad.push(`${k} ${at.get(id)} 和 ${n} 是同一格`); at.set(id, n); }
  });
  return bad;
}

/* {canvas, canvas2d, manifest, base, key} */
function createArt(o) {
  const m = o.manifest, set = m && m.sets && m.sets[o.key] || null, cell = m && m.cell || 256, fps = m && m.fps || 30;
  const src = o.canvas && o.canvas.createImage ? createAssets({canvas: o.canvas, base: o.base || '', limit: MAX}) : null;
  const live = new Map(), queue = [], cells = new Map(), asked = new Map(); let off = false, peak = 0;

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
  const spec = (kind, n) => { const f = set && set[kind ? 'face-' + kind : 'face']; return f && f[n] || null; };
  /* 这一格写的是几：从清单反查，两个数指着同一格就不算数 */
  const numOf = (kind, s) => { const f = set[kind ? 'face-' + kind : 'face'], a = Object.keys(f).filter(k => f[k].sheet === s.sheet && f[k].index === s.index); return a.length === 1 ? a[0] : null; };
  const keep = (id, c) => { cells.set(id, c); for (const k of cells.keys()) { if (cells.size <= CELLS) break; const d = cells.get(k); cells.delete(k); if (d.cv) d.cv.width = d.cv.height = 1; } return c; };
  const small = draw => { try { const cv = o.canvas2d(cell, cell), c = cv.getContext('2d'); draw(c); return cv; } catch (e) { return null; } };

  const A = {
    set, cell, fps, fill: m && m.fill || FILL,
    get inUse() { return live.size; }, get peak() { return peak; },
    loop: () => clip(set && set.loop), land: n => clip(set && set.land && set.land[n], true),
    has: (kind, n) => !!spec(kind, n),
    /* 静止的一格，已经抠好的才有 */
    have(kind, n) { const id = kind + '/' + n, c = cells.get(id); if (c) { cells.delete(id); cells.set(id, c); } return c || null; },
    ask(kind, n) {
      const id = kind + '/' + n, s = spec(kind, n); if (cells.has(id)) return Promise.resolve(cells.get(id)); if (asked.has(id)) return asked.get(id);
      if (off || !s || !o.canvas2d || numOf(kind, s) !== String(n)) return Promise.resolve(null);
      const h = sheet(s.sheet), p = h.wait.then(img => {
        asked.delete(id); let c = null;
        if (img && !off) { const cols = Math.max(1, Math.floor(img.width / cell)), cv = small(g => g.drawImage(img, s.index % cols * cell, Math.floor(s.index / cols) * cell, cell, cell, 0, 0, cell, cell)); if (cv) c = keep(id, {cv, num: numOf(kind, s)}); }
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
    /* 太久没下来当作失败，别一直占着 */
    tick(ms) { [...live.values()].forEach(e => { if (!e.over && (e.age += ms) > SLOW) e.end(null); }); },
    free() { if (off) return; off = true; queue.length = 0; live.clear(); cells.forEach(c => { c.cv.width = c.cv.height = 1; }); cells.clear(); if (src) src.free(); }
  };
  return A;
}
module.exports = {createArt, check, MAX, FILL};
