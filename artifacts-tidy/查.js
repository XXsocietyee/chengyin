'use strict';
const path = require('path'), fs = require('fs'), { launch } = require(path.join(__dirname, '../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js')), [, , look, name, out, size = '390x844', pet] = process.argv, S = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const SITE = '/images/home-route-free-placeholder.jpg', art = pet ? `data:image/webp;base64,${fs.readFileSync(pet).toString('base64')}` : '';
const EDIT = `window.got_ = got; const im = got.get('${SITE}'); if (${!!pet}) { const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), c = make(3360, 840), x = c.getContext('2d'); for (let i = 0; i < 14; i += 1) x.drawImage(im, i % 8 * 480, (i / 8 | 0) * 508, 480, 508, i % 8 * 420 + 12, (i / 8 | 0) * 420, 396, 420); q.sticker = load(DIR + 'sticker.js').cut(c, 'peng', make); }`;
const inside = (look) => {
  const pick = load(DIR + 'pick.js'), { createHold } = load(DIR + 'hold.js'), { createHoldGl } = load(DIR + 'hold-gl.js'), TONE = load(DIR + 'skins/passport.js'), { sw, sh } = opened, G = createHoldGl(gl, { sw, sh }); G.warm(); const quad = G.quad; let mute = false; G.quad = (...a) => { if (!mute) quad(...a); }; // 软件渲染慢：只画要截的那一格
  const n = book.sheets, end = n + 1 + (opened.tail || []).length, o = (at) => ({ look, book, content: opened, trip: opened.trip, pet: '阿蓬', at, end, sw, sh, image: (u) => got_.get(u), print: TONE.blank[look], make: opened.make, rest: async () => {} });
  let h = null;
  window.things_ = async (at) => { for (const j of [at - 1, at]) if (j >= 0 && j !== n && j < end) await fetchSheet(j); go(at); return pick.list(o(at)).map((q) => [q.id, q.facts]); };
  window.lift_ = async (at, i, still) => { const p = o(at), q = pick.list(p)[i]; q.from = pick.place(p, q); const t = performance.now(), m = await pick.made(q, p); if (!m) return null; const a = performance.now(); h = createHold(G, { sw, sh, thing: m.thing, from: m.from, book: () => go(at, q.hide ? { hide: q.hide } : {}), print: m.print, gloss: m.gloss, still }); m.free(); gl.finish(); return [Math.round(a - t), Math.round(performance.now() - a), gl.getError()]; };
  window.run_ = (ms) => { let live = true; for (let t = 0; t < ms && live; t += 16) { mute = t + 32 < ms; live = h.frame(16); } mute = false; if (live) { h.touch(); h.frame(1); } gl.finish(); return [live, gl.getError()]; };
  window.turn_ = () => { mute = true; let t = 0; h.down(1, 100, 300, t); for (let i = 0; i < 14; i += 1) { t += 16; h.move(1, 100 + i * 14, 300, t); h.frame(16); } t += 120; h.up(1, t); }; window.back_ = () => { h.close(); };
};
/* 拿起来再贴回去，和拿起以前逐点比；开护照、关护照连着 5 次数显卡上还剩什么。node 查.js 外观 样例名 输出目录 390x844 */
(async () => { const k = await launch(), { p, info } = await k.open({ look, name, size: S, dpr: 2, edit: EDIT, cover: {} }); await p.evaluate(inside, look);
  await p.evaluate(() => { window.read_ = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; }; });
  const end = await p.evaluate(() => book.sheets + 1 + (opened.tail || []).length), out_ = [];
  for (const at of [info.n, end]) {
    const L = await p.evaluate((i) => things_(i), at);
    for (let i = 0; i < L.length; i += 1) {
      await p.evaluate((x) => { go(x); window.was_ = read_(); }, at);
      const [, , e] = await p.evaluate(([x, y]) => lift_(x, y), [at, i]); if (e) k.errs.push(`${L[i][0]} ${e}`);
      await p.evaluate(() => { run_(1700); turn_(); run_(2600); back_(); }); const [live] = await p.evaluate(() => run_(900));
      const n = await p.evaluate((x) => { go(x); const d = read_(); let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j] !== was_[j] || d[j + 1] !== was_[j + 1] || d[j + 2] !== was_[j + 2]) n += 1; return n; }, at);
      out_.push(`${at === end ? '清点' : '盖章'} ${L[i][0]} 差 ${n}${live ? ' 没放回去' : ''}`);
    }
  }
  console.log(look, size, out_.join('；'));
  const rounds = await p.evaluate(async (look) => { book.off(); const live = {}, R = [];
    for (const kind of ['Texture', 'Framebuffer', 'Buffer', 'Renderbuffer', 'Program']) { live[kind] = new Set(); const c = gl[`create${kind}`].bind(gl), d = gl[`delete${kind}`].bind(gl); gl[`create${kind}`] = () => { const v = c(); live[kind].add(v); return v; }; gl[`delete${kind}`] = (v) => { live[kind].delete(v); d(v); }; }
    const make = opened.make; let cs = []; opened.make = (w, h) => { const c = make(w, h); cs.push(c); return c; };
    const { createHoldGl } = load(DIR + 'hold-gl.js');
    for (let i = 0; i < 5; i += 1) { cs = []; window.book = await load(DIR + (look === 'cyber' ? 'city' : look) + '.js').open(opened); const G = createHoldGl(gl, { sw: opened.sw, sh: opened.sh }); G.warm(); for (const j of [book.sheets - 1, book.sheets]) if (j >= 0) await fetchSheet(j); go(book.sheets); if (book.calm) book.calm(() => book.scene('pass', 5600, 6200), 6200); G.off(); book.off();
      R.push(Object.entries(live).map(([n, v]) => `${n} ${v.size}`).join(' ') + ` 画布 ${cs.filter((c) => c.width > 1).length}/${cs.length} err ${gl.getError()}`); }
    return R; }, look);
  console.log(look, '开关 5 次，每次关完还剩：\n  ' + rounds.join('\n  '));
  console.log(k.errs.length ? [...new Set(k.errs)].join('\n').slice(0, 900) : '没有报错'); await k.close(); })().catch((e) => { console.error(look, e); process.exit(1); });
