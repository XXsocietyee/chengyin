'use strict';
/* 页上每一样东西都真的拿起来：正面一张、翻过去一张，四套各一排，node 拿起来.js 外观 样例名 输出目录 390x844 [宠物图]。
   另出 一条-*.png：揭起、飞、翻、放回，隔一段一格。真的 pick.js、hold.js、hold-gl.js，云端浏览器软件渲染 */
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
(async () => { const k = await launch(), { p, info } = await k.open({ look, name, size: S, edit: EDIT, cover: pet ? { [SITE]: art } : {} }); await p.evaluate(inside, look); const end = await p.evaluate(() => book.sheets + 1 + (opened.tail || []).length), ms = []; let film = false; const only = process.env.AT;
  for (let at = 0; at <= end; at += 1) {
    if (only && ![].concat(...only.split(',')).map((v) => (v === 'n' ? info.n : v === 'end' ? end : v === 'got' ? info.n + 1 : +v)).includes(at)) continue;
    const L = await p.evaluate((i) => things_(i), at); if (process.env.SAY) L.forEach((q) => console.log(look, at, q[0], q[1].filter(Boolean).join(' / ')));
    for (let i = 0; i < L.length; i += 1) {
      if (at > 1 && at < info.n) continue; // 各站的页看头两个跨页就够
      const [a, b, e] = await p.evaluate(([x, y]) => lift_(x, y), [at, i]); if (e) k.errs.push(`${L[i][0]} ${e}`); ms.push([L[i][0], a, b]); const f = `${out}/${String(at).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      if (at === info.n && !film) { film = true; for (const [j, t] of [96, 96, 112, 128, 160].entries()) { await p.evaluate((v) => run_(v), t); await p.screenshot({ path: `${out}/一条-${j}.png` }); } }
      await p.evaluate(() => run_(1700)); await p.screenshot({ path: `${f}-正.png` }); await p.evaluate(() => turn_()); if (i === 0 && at === info.n) { await p.evaluate(() => run_(130)); await p.screenshot({ path: `${out}/一条-5.png` }); }
      await p.evaluate(() => run_(2600)); await p.screenshot({ path: `${f}-反.png` }); await p.evaluate(() => back_()); if (i === 0 && at === info.n) { await p.evaluate(() => run_(260)); await p.screenshot({ path: `${out}/一条-6.png` }); } const [live, er] = await p.evaluate(() => run_(700)); if (live || er) k.errs.push(`${L[i][0]} 没放回去 ${er}`); if (i === 0 && at === info.n) { await p.evaluate((x) => go(x), at); await p.screenshot({ path: `${out}/一条-7.png` }); }
    }
  }
  console.log(look, size, '画两面最久', Math.max(...ms.map((v) => v[1])), '传图最久', Math.max(...ms.map((v) => v[2])), k.errs.length ? [...new Set(k.errs)].join('\n').slice(0, 900) : '没有报错'); await k.close(); })().catch((e) => { console.error(look, e); process.exit(1); });
