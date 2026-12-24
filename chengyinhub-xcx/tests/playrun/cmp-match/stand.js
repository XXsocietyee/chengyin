#!/usr/bin/env node
'use strict';
// 答对以后宠物站在「继续」右边的那一格，只拍小程序（网页只有 390×844）。连线、选图都走读屏按钮做完，答对那句、回复、屏幕大小可以换。
//   node tests/playrun/cmp-match/stand.js match|image [主题] [--out 目录] [--only 320x568,430x932,两行,不说话,两行放不下]
//   两行：答对那句换成 26 个字，一行放不下。不说话：回复换成很长的，底下没地方。两行放不下：26 个字，屏幕矮 10（选图 22），回复和按钮之间只够一行。
// 每张量：气泡、按钮、回复最后一行、宠物真正画出来的那一块，逐个和三边定的数对。
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js'), { back } = require('../m5-0/back.js'), { KITS } = require('../m5-0/kits.js');
const XCX = path.resolve(__dirname, '../../..'), SITE = path.join(process.env.PROTO || path.join(XCX, '../../proto'), 'proto/run/site');
const V = process.argv.slice(2), opt = (k, d) => { const i = V.indexOf(k); return i < 0 ? d : V.splice(i, 2)[1]; }, only = opt('--only', ''), OUT = opt('--out', ''), [kind = 'match', look = 'stardust'] = V, dir = path.resolve(OUT || path.join(__dirname, '..', 'cmp-' + kind, 'gate'));
const LONG = '你一条一条认回去的时候，我在边上连大气都没敢喘一下。', MORE = '簿子上记着名字：阿禾。她每个月来一次，从来不进门，只在窗外站一会儿。'.repeat(8);
const CASES = { '320x568': { w: 320, h: 568 }, '430x932': { w: 430, h: 932 }, 两行: { line: LONG }, 不说话: { reply: MORE }, 两行放不下: { h: kind === 'image' ? 822 : 834, line: LONG } };
const FONT = async () => { const L = [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']].flatMap(([f, n]) => [['Regular', '100 500'], ['Bold', '501 900']].map(([w, r]) => new FontFace(f, `local("${n}-${w}")`, { weight: r }))); await Promise.all(L.map((f) => f.load())); L.forEach((f) => document.fonts.add(f)); };
// 软件显卡慢：不截的帧只走时间不画（和 cmp-image/six.js 一样）
const LAZY = () => { window.DRAW = 0; const P = WebGLRenderingContext.prototype, d = P.drawArrays; P.drawArrays = function (...a) { if (window.DRAW || !this.canvas.isConnected || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); }; };
const look_ = () => {
  const o = document.getElementById('phone').getBoundingClientRect(), W = o.width, H = o.height, n = (v) => Math.round(v * 10) / 10, r = (e) => { const q = e && e.getBoundingClientRect(); return q && q.width ? { l: n(q.left - o.left), t: n(q.top - o.top), r: n(q.right - o.left), b: n(q.bottom - o.top), w: n(q.width), h: n(q.height) } : null; };
  const ps = [...document.querySelectorAll('.qs__p')], last = ps[ps.length - 1], g = document.createRange(); let tail = null; if (last) { g.selectNodeContents(last); const L = [...g.getClientRects()].filter((q) => q.width), box = last.closest('mp-scroll'), cut = box ? box.getBoundingClientRect().bottom : 1e9; tail = n(Math.min(cut, Math.max(...L.map((q) => q.bottom))) - o.top); }
  const s = document.querySelector('.rp__say'), c = s && getComputedStyle(s), cv = document.querySelector('.rp__cv'); let pet = null;
  if (cv) { const t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const x = t.getContext('2d'); x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, t.width, t.height).data, b = cv.getBoundingClientRect(); let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { const X = (i / 4) % t.width, Y = Math.floor(i / 4 / t.width); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } if (x1 > 0) { const kx = b.width / t.width, ky = b.height / t.height; pet = { l: n(b.left - o.left + x0 * kx), r: n(b.left - o.left + (x1 + 1) * kx), t: n(b.top - o.top + y0 * ky), b: n(b.top - o.top + (y1 + 1) * ky) }; } }
  const q = r(s), k = r(document.querySelector('.qs__slab')), hit = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  return { 气泡: q && { ...q, 离右: n(W - q.r), 离底: n(H - q.b), 字: c.fontSize, 粗: c.fontWeight, 行高: n(parseFloat(c.lineHeight) / parseFloat(c.fontSize)), 内边距: c.padding, 圆角: c.borderRadius, 字离框: (() => { const L = [...document.querySelectorAll('.rp__line')].map((e) => { const g2 = document.createRange(); g2.selectNodeContents(e); return g2.getBoundingClientRect(); }), k = s.getBoundingClientRect(); return [Math.min(...L.map((x) => x.left)) - k.left, k.right - Math.max(...L.map((x) => x.right))].map(n); })(), 几行: document.querySelectorAll('.rp__line').length, 话: s.textContent.trim() }, 按钮: k, 回复末行底: tail, 宠物: pet, 站到回复: SHOT.live.s._stand && SHOT.live.s._stand.bub ? n(SHOT.live.s._stand.bub.roof + 4 - (H - (q ? q.t : 0))) : null, 离回复: q && tail != null ? n(q.t - tail) : null, 碰按钮: hit(q, k), 碰宠物: hit(q, pet), 站法: SHOT.live.s._stand };
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] }), built = buildPage(path.join(XCX, 'pages/playrun/components/q-shell')), html = built.html || built; let bad = 0; fs.mkdirSync(dir, { recursive: true });
  const F64 = (n) => fs.readFileSync(path.join(SITE, 'assets/fonts', n)).toString('base64');
  for (const [name, o] of Object.entries(CASES)) {
    if (only && !only.split(',').includes(name)) continue;
    const w = o.w || 390, h = o.h || 844, p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const ok = require('../../../pages/playrun/components/q-' + kind + '/pet.js').ok; let page = html; if (o.line) { ok.forEach((t) => { if (!page.includes(t)) throw new Error('页面里没有这句：' + t); page = page.split(t).join(o.line); }); }
    if (o.reply) { const t = KITS[kind].ok, at = JSON.stringify(t).slice(1, -1); if (!page.includes(at)) throw new Error('页面里没有这句回复'); page = page.split(at).join(o.reply); }
    const give = (r, f) => (fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
    await p.route('http://cmp.local/**', (r) => r.fulfill({ contentType: 'text/html', body: page })); await p.route(/pets5-1\//, (r) => give(r, path.join(SITE, 'pet', /pets5-1\/\w+\/(\w+)@/.exec(r.request().url())[1] + '.webp'))); await p.route(/sample\.test\//, (r) => give(r, path.join(SITE, 'assets/sample', path.basename(r.request().url()))));
    await p.goto('http://cmp.local/'); await p.evaluate(LAZY); await p.evaluate(FONT); await p.evaluate(back(look, 'default')); await p.addStyleTag({ content: [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${F64(f)}) format('woff2')}`).join('') }); await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load('20px ' + n, '末班船她'))));
    const go = async (ms) => { for (let t = 0; t < ms; t += 250) await p.evaluate(async () => { for (let i = 0; i < 15; i += 1) await SHOT.to(SHOT.t + 16.7); }); };
    await p.evaluate(async ([k, l, w, h]) => {
      Math.random = () => 0.5; const mk = document.createElement.bind(document); window.Image = function () { return Object.assign(mk('img'), { crossOrigin: 'anonymous' }); }; await SHOT.open({ scene: 'walk-' + k, look: l, pal: 'default', pet: 'peng', w, h }); if (window.BACK) BACK(document.getElementById('phone')); const L = SHOT.live; let n = 0;
      const tick = () => { if (L.acts.length > n) { n = L.acts.length; L.judge(); } SHOT.clock.raf(tick); }; tick();
    }, [kind, look, w, h]);
    await go(3500);
    const tap = (left, i) => p.evaluate(([l, k]) => { const c = SHOT.live.kid(); if (l === null) c.onPick({ currentTarget: { dataset: { i: k } } }); else c.onKey({ currentTarget: { dataset: { left: l, i: k } } }); }, [left, i]);
    if (kind === 'image') { await tap(null, 2); } else for (let i = 0; i < 4; i += 1) { const k = await p.evaluate((j) => { const c = SHOT.live.kid(), d = c.data.data; return d.right.findIndex((x) => x.id === 'r' + (j + 1)); }, i); await tap(false, k); await go(500); await tap(true, i); await go(1500); }
    await p.evaluate(() => { window.DRAW = 1; });   // 成品图是从题的画布上截的，这一段要真画
    let read = false; for (let i = 0; i < 60 && !read; i += 1) { await go(250); read = await p.evaluate(() => SHOT.live.s._m.view().ph === 'read'); }
    if (!read) { console.log(name, '没读到回复', await p.evaluate(() => SHOT.live.s._m.view().ph), errs.join('\n')); bad = 1; await p.close(); continue; }
    await p.evaluate(() => { window.DRAW = 0; }); let m = null; for (let i = 0; i < 16; i += 1) { if (i === 8) await p.evaluate(() => { window.DRAW = 1; }); await go(250); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (_) { /* 不停的那种 */ } })); m = await p.evaluate(look_); if (m.气泡 && i > 8) break; }
    const f = path.join(dir, `${look}-7-站定-${name}.jpg`); let q = 92; /* 按钮让开、气泡弹出的过渡按真时间走，拍之前走完 */ do { await p.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 4; } while (fs.statSync(f).size > 500000 && q > 40);
    console.log(`${kind} ${look} ${name} ${w}×${h} ${Math.round(fs.statSync(f).size / 1000)} KB ${JSON.stringify(m)}${errs.length ? ' 报错 ' + errs.join('；') : ''}`); await p.close();
  }
  await b.close(); process.exit(bad);
})().catch((e) => { console.error(e); process.exit(1); });
