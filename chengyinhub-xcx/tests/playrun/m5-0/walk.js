#!/usr/bin/env node
'use strict';
// 外壳里装着真的题组件，从进场走到飞回故事；原型用同一根手指、同一道题、同一个时刻走一遍。上：原型，下：外壳。
//   git worktree add ../proto origin/proto/dice-run
//   node chengyinhub-xcx/tests/playrun/m5-0/walk.js choice paper yellow --out 目录 [--big]
// 两边都用假时钟：定时器、帧、CSS 过渡都按同一个时间走，截到的是同一刻。
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { KITS } = require('./kits.js');
const { back } = require('./back.js');
const XCX = path.resolve(__dirname, '../../..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const OUT = path.resolve(opt('--out', path.join(__dirname, 'shots'))), PROTO = path.resolve(opt('--proto', path.join(XCX, '../../proto'))), COLS = Number(opt('--cols', 7)), W = Number(opt('--w', 195)), NAME = opt('--name', ''), PET = opt('--pet', 'peng');
const [kind, look, pal = 'default'] = A;

function serve(dir) { return new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); }); }

/* 两边共用：过渡跟着假时钟走；手指 */
const COMMON = () => {
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { if (a.playState === 'finished') return; const el = a.effect.target; if (!el.closest('.jn,.qs')) { if (el.closest('#ph') && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); return; } if (a.playState !== 'paused') { a.pause(); a.currentTime = a.currentTime > 40 ? 0 : a.currentTime || 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } });
  window.FINGER = (mk) => { let el = null; return { down(p) { el = document.elementFromPoint(p[0], p[1]); mk(el, 'down', p); }, move(p) { if (el) mk(el, 'move', p); }, up(p) { if (el) mk(el, 'up', p); el = null; } }; };
};

/* 手怎么走：两边各自报出东西在哪，路线算法同一套（原型 quiz.js 的 DO） */
const ROUTE = {
  choice: (g, i) => { const q = g.rows, n = q.length, L = [], len = (a, b) => { let d = 5; for (let j = a; j < b; j++) d += q[j].H - 11; return d; }; if (i > 0) { const y = q[0].y0 + 14; L.push([[[230, y], [230, y + len(0, i)]], 420 + 220 * i]); } if (i < n - 1) { const y = q[n - 1].y0 + q[n - 1].H - 14; L.push([[[160, y], [160, y - len(i + 1, n)]], 420 + 220 * (n - 1 - i)]); } return L; },
  'choice-dot': (g, i) => { const q = g.o[i], P = []; for (let s = 0; s <= 24; s++) { const a = q.a0 + q.need * s / 24 * 1.02; P.push([195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH]); } return [[P, 260 + Math.abs(q.need) * 300]]; },
  order: (g, i) => { const L = []; if (i != null) for (let k = 0; k < g.n; k++) { const slot = g.slots.indexOf(k); if (slot === k) continue; const y = g.top + g.h * (slot + 0.5); L.push([[[250, y], [258, y - g.h * (slot - k)]], 460]); g.slots.splice(slot, 1); g.slots.splice(k, 0, k); } L.push([[[g.tx, g.ty], [g.tx, g.end + 30]], 1500, 260]); return L; },
  spell: (g) => { const P = []; g.cells.forEach((c) => { for (let j = 0; j <= 6; j++) P.push([c.x + c.w * (j % 2 ? 0.97 : 0.03), c.y + c.h * (0.04 + 0.92 * j / 6)]); }); return [[P, 1100 * g.cells.length]]; },
  sorting: (g, i) => { const P = [g.tip]; g.rows.forEach((r, k) => { if (k < g.lock) return; const sd = i != null && k === i ? -r.ok : r.ok, x = r.cx + sd * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[g.rows.length - 1].y1 + 60]); return [[P, 1800], [[[120, 480], [385, 480]], 1000, 300]]; },
  image: (g, i) => { const r = g.R[i], P = [], TAU = Math.PI * 2; for (let k = 0; k <= 60; k++) { const a = -2.2 + i * 0.4 + k / 60 * TAU, c = Math.cos(a), s = Math.sin(a), wb = 1 + 0.018 * Math.sin(a * 3 + i) + 0.012 * Math.sin(a * 5), X = Math.sign(c) * Math.pow(Math.abs(c), 0.66) * (r.w + 11) * wb, Y = Math.sign(s) * Math.pow(Math.abs(s), 0.66) * (r.h + 11) * wb, co = Math.cos(r.a), si = Math.sin(r.a); P.push([r.x + X * co - Y * si, r.y + X * si + Y * co]); } return [[P, 1300]]; },
  story: (g) => g.lines.map((l) => [[[l.x + 4, l.y + g.lh / 2], [l.x + l.w + 6, l.y + g.lh / 2]], Math.max(500, l.w * 4.2), 120]),
};
const GEO = {
  proto: {
    image: () => { const G = JN.kinds.image._.G(); return G && G.ph === 'play' && G.R && !G.demo && { R: G.R.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, a: r.a })) }; },
    story: () => { const z = JN.story.z(); return z && z.st === 'go' && { lh: z.m.o[0].lh, lines: z.m.o[0].lines.map((l) => ({ x: l.x, y: l.y, w: l.w })) }; },
    spell: () => { const G = JN.test.spell.G(), cv = G && G.x.live.querySelector('canvas'); if (!cv || JN.X().ph !== 'play') return null; const r = JN.u.rect(cv), k = r.w / cv.width; return { cells: G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })) }; },
    sorting: () => { const G = JN.test.sorting.G(); return G && (G.ph === 'draw' || G.ph === 'pull') && { tip: G.tip.slice(), lock: G.lock, rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: r.cls === G.round ? 1 : -1 })) }; },
    choice: () => { const G = JN.test.choice.G(); return G && !G.intro && !G.busy && { rows: G.it.map((q) => ({ y0: q.y0, H: q.H })) }; },
    'choice-dot': () => { const g = JN.play.G(); return g && g.ph === 'play' && { C: g.C, RH: g.RH, o: g.o.map((q) => ({ a0: q.a0, need: g.M.need(q) })) }; },
    order: () => { const G = JN._od.G(); return G && G.ph === 'play' && { n: G.n, top: G.top, h: G.h, tx: G.tool.x, ty: G.tool.y - 8, end: G.end, slots: G.s.slice().sort((a, b) => a.slot - b.slot).map((s) => s.i) }; },
  },
  shell: {
    image: () => { const k = SHOT.live.kid(), m = k && k.r && k.r.m; return m && m.g.ph === 'play' && m.g.R && { R: m.g.R.map((r) => ({ x: r.x, y: r.y + k.top, w: r.w, h: r.h, a: r.a })) }; },
    story: () => { const k = SHOT.live.kid(), z = k && k.m && k.m.z; return z && z.st === 'go' && { lh: z.m.o[0].lh, lines: z.m.o[0].lines.map((l) => ({ x: l.x, y: l.y, w: l.w })) }; },
    spell: () => { const k = SHOT.live.kid(), pl = k && k.play; if (!pl) return null; const { B } = pl.state(), D = B.RW / B.W; return { cells: pl.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D })) }; },
    sorting: () => { const k = SHOT.live.kid(), G = k && k._e && k._e.model.G; return G && (G.ph === 'draw' || G.ph === 'pull') && { tip: G.tip.slice(), lock: G.lock, rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: /课本|手帕/.test(r.id + (k.data.data.items.find((q) => q.id === r.id) || {}).label) ? 1 : -1 })) }; },
    choice: () => { const k = SHOT.live.kid(), m = k && k.m; return m && !m.g.intro && !m.busy() && { rows: m.g.rows.map((q) => ({ y0: q.y0, H: q.H })) }; },
    'choice-dot': () => { const k = SHOT.live.kid(), g = k && k.scene && k.scene.g; return g && g.ph === 'play' && { C: g.C, RH: g.RH, o: g.o.map((q) => ({ a0: q.a0, need: g.need(q) })) }; },
    order: () => { const k = SHOT.live.kid(), G = k && k.game; if (!G || G.model.g.ph !== 'play') return null; const L = G.layout, g = G.model.g; return { n: L.n, top: L.top, h: L.h, tx: 16 + L.cx, ty: L.top + 22 + (g.moved ? Math.max(0, Math.min(12, L.h - 52)) : 0), end: g.end, slots: g.s.slice().sort((a, b) => a.slot - b.slot).map((s) => ['a1', 'a2', 'a3', 'a4'].indexOf(s.id)) }; },
  },
};

/* 选字先把字放进空里，再摸 */
const PUT = { proto: (w) => { const Q = JN.test.spell, G = Q.G(); G.vs.forEach((v, i) => { if (v.ch && v.ch !== w[i]) Q.take(i); }); w.forEach((c, i) => { if (G.vs[i].ch !== c) Q.put(c, i); }); }, shell: (w) => { const pl = SHOT.live.kid().play, m = pl.model, k = (c) => m.tiles.findIndex((b) => b.t === c); m.vs.forEach((v, i) => { if (v.tile && v.tile.t !== w[i]) pl.tiles.tap(k(v.tile.t)); }); w.forEach((c, i) => { if (!m.vs[i].tile) pl.tiles.tap(k(c)); }); } };

async function side(name, page) {
  const shots = [], log = [], isP = name === 'proto', S = { page, t: 0 };
  const step = (ms) => (isP ? page.clock.runFor(ms).then(() => page.evaluate((m) => PUMP(m), ms)) : page.evaluate(async (m) => { await SHOT.to(SHOT.t + m); PUMP(m); }, ms));
  S.go = async (ms) => { let left = Math.round(ms); while (left > 0) { const d = Math.min(33, left); await step(d); left -= d; S.t += d; } };
  S.shot = async (tag) => { shots.push([tag, await page.screenshot({ clip: isP ? S.clip : { x: 0, y: 0, width: 390, height: 844 } })]); };
  S.geo = async (ms = 9000) => { for (let i = 0; i < ms; i += 66) { const g = await page.evaluate(GEO[name][kind]); if (g) return g; await S.go(66); } throw new Error(name + ' 等不到能动'); };
  S.drag = async (P, ms) => { const L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = L.length - 1, off = isP ? [S.clip.x, S.clip.y] : [0, 0], at = (u) => { const s = (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const a = P[i - 1], b = P[i], k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [a[0] + (b[0] - a[0]) * k + off[0], a[1] + (b[1] - a[1]) * k + off[1]]; };
    await page.evaluate((p) => F.down(p), at(0)); const N = Math.round(ms / 33); for (let i = 1; i <= N; i++) { await S.go(33); await page.evaluate((p) => F.move(p), at(i / N)); } await S.go(66); await page.evaluate((p) => F.up(p), at(1)); };
  S.play = async (i, mid) => { if (kind === 'spell') { await S.geo(); await page.evaluate(PUT[name], i); await S.go(600); } const L = ROUTE[kind](await S.geo(), i); for (let k = 0; k < L.length; k++) { if (k && L[k][2]) await S.go(L[k][2]); await S.drag(L[k][0], L[k][1]); if (k < L.length - 1) await S.go(kind === 'order' ? 240 : 140); if (mid) await mid(k); } };
  S.tap = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  return Object.assign(S, { shots, log });
}

async function run(S, isP, home) {
  const I = { choice: [0, 2], 'choice-dot': [2, 0], order: [null, 1], spell: [['渡', '头'], ['渡', '口']], sorting: [3, null], story: [0], image: [0, 2] }[kind], sel = isP ? { hint: '.jn-h', go: '.jn-go' } : { hint: '.qs__hint', go: '.qs__go' };
  const p = S.page, at = {};
  await S.go(500); await S.shot('进场');
  const g0 = await S.geo(); S.first = g0.slots; await S.go(1500); await S.shot('打开');
  await S.go(kind === 'choice-dot' ? 2500 : 3900); if (!isP) { for (let i = 0; i < 90 && !(await p.evaluate((k) => { const q = SHOT.live.kid(); return k === 'choice' ? q.m.g.a.n > 0.2 : k === 'choice-dot' ? q.scene.g.show && q.scene.g.show.at : k === 'order' ? q.game.model.g.demo && q.game.model.g.demo.t && SHOT.t : k === 'spell' ? q.play.state().G.demo : k === 'story' ? q.m.z.lure : k === 'image' ? true : q._e.model.G.demo; }, kind)); i++) await S.go(66); await S.go(kind === 'choice' || kind === 'choice-dot' ? 0 : 700); } await S.shot('示范');
  await S.go(1700);
  if (kind === 'story') { await S.play(0); await S.go(700); await S.shot('对'); } else {
  await S.play(I[0]); const w = { choice: [1000, 2000], 'choice-dot': [900, 1900], order: [500, 2600], spell: [900, 1500], sorting: [600, 2000], image: [900, 2000] }[kind];
  await S.go(w[0]); await S.shot('错'); await S.go(w[1]); await S.shot('那句话');
  await S.go(3000); await S.tap(sel.hint); if (!isP) { const n = await p.evaluate(() => { const P = SHOT.live, a = P.hints.length; P.hints = P.hints.concat([P.opt.tip]); P.put(); return a; }); void n; } await S.go(1100); await S.shot('提示');
  if (!isP) { // 没交上：原型没有这一样
    await p.evaluate(() => { SHOT.live.judgeNow = false; }); await S.play(I[1]); await S.go(1500); await S.shot('等结果'); await p.evaluate(() => SHOT.live.fail()); await S.go(1300); await S.shot('没交上');
    await p.evaluate(() => { SHOT.live.judgeNow = true; SHOT.live.s.onRetry(); }); at.retry = S.t;
  } else { await S.play(I[1]); }
  const t = { choice: [900, 1000], 'choice-dot': [1300, 700], order: [1200, 1600], spell: [900, 1200], sorting: [500, 700], image: [900, 1200] }[kind]; await S.go(t[0]); await S.shot('对'); await S.go(t[1]); await S.shot('对 2'); }
  const read = isP ? () => p.evaluate(() => JN.X() && JN.X().ph === 'read') : () => p.evaluate(() => SHOT.live.s.data.st.read);
  for (let i = 0; i < 160 && !(await read()); i++) await S.go(66); if (!(await read())) throw new Error('没走到读回复');
  S.log.push(await p.evaluate((x) => { const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), o = document.querySelector(x ? '#ph' : '#phone').getBoundingClientRect(); return [b.left - o.left, b.top - o.top, b.width, b.height].map((v) => Math.round(v * 10) / 10); }; return { at: x ? JN.X().o.at : SHOT.live.s._m.view().at, img: r(document.querySelector(x ? '.jn-o' : '.qs__img')) }; }, isP));
  await S.go(99); await S.shot('移上去'); await S.go(3000); await S.shot('读回复');
  S.log.push(await p.evaluate((x) => { const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), o = document.querySelector(x ? '#ph' : '#phone').getBoundingClientRect(); return [b.left - o.left, b.top - o.top, b.width, b.height].map((v) => Math.round(v * 10) / 10); }; return { q: null, img: r(document.querySelector(x ? '.jn-o' : '.qs__img')), txt: r(document.querySelector(x ? '.jn-r p' : '.qs__p')), go: r(document.querySelector(x ? '.jn-go' : '.qs__go')) }; }, isP));
  if (!isP && home) await p.evaluate((h) => { SHOT.live.opt.home2 = h; }, home);
  await S.tap(sel.go); await S.page.waitForTimeout(isP ? 200 : 0); await S.go(isP ? 231 : 264); await S.shot('飞回去');
  if (isP) S.home = await p.evaluate(() => { const e = document.querySelector('.jnim'), o = document.querySelector('#ph').getBoundingClientRect(), b = e.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width }; });
  await S.go(363); await S.shot('落下');
}

async function main() {
  const srv = await serve(path.join(PROTO, 'proto/run/site')), b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [], watch = (n, p) => p.on('pageerror', (e) => errs.push(n + '：' + e.message));
  const q = await b.newPage({ viewport: { width: 1300, height: 900 } }); watch('原型', q); await q.clock.install({ time: 1.7e12 }); await q.clock.pauseAt(1.7e12 + 1); await q.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await q.evaluate(COMMON); await q.clock.runFor(1000);
  const tip = await q.evaluate(([k, l, c, story]) => { Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; window.F = FINGER((el, t, p) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1, clientX: p[0], clientY: p[1] }))); RP.set(0, l, c === 'default' ? '' : c); if (k === 'story') QUIZ.open('story', l, GAMES.findIndex((g) => g.id === '9900001'), c === 'default' ? null : c, { k: 'story', q: '', ok: '', no: '', h: ['两句都可以写。'], a: 'go', s: { go: story, x: { t: '', b: '天亮了。', e: 1, o: [] } } }); else RP.q(k); return null; }, [kind, look, pal, { t: KITS.story.kit.title, b: KITS.story.kit.body, o: KITS.story.kit.options.map((o) => [o.t, 'x']) }]);
  void tip; const P = await side('proto', q); let bad = null; await q.clock.runFor(16); for (let i = 0; i < 200 && !(await q.evaluate(() => !!JN.X())); i++) await q.clock.runFor(16);
  const box = await q.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }); P.clip = box; if (Math.abs(box.width - 390) > 0.5) throw new Error('原型的手机不是 390 宽：' + box.width);
  const tipText = await q.evaluate(() => JN.X().data.h[0]);
  try { await run(P, true); } catch (e) { bad = e; await P.shot('停在这里'); } await q.close();
  const html = path.join(os.tmpdir(), `walk-${kind}-${look}-${pal}-${process.pid}.html`); const built = buildPage(path.join(XCX, 'pages/playrun/components/q-shell')); fs.writeFileSync(html, built.html || built);
  const s = await b.newPage({ viewport: { width: 390, height: 844 } }); watch('外壳', s); await s.route(/pets5-1\//, (r) => { const m = /pets5-1\/\w+\/(\w+)@/.exec(r.request().url()), f = path.join(PROTO, 'proto/run/site/pet', m[1] + '.webp'); return fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });   // 宠物图用原型那一份，不上网
  await s.route(/sample\.test\//, (r) => r.fulfill({ path: path.join(PROTO, 'proto/run/site/assets/sample', path.basename(r.request().url())), headers: { 'access-control-allow-origin': '*' } }));
  await s.goto('file://' + html); await s.evaluate(COMMON); await s.evaluate(back(look, pal)); const F64 = (n) => fs.readFileSync(path.join(PROTO, 'proto/run/site/assets/fonts', n)).toString('base64');
  await s.addStyleTag({ content: [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${F64(f)}) format('woff2')}`).join('') }); await s.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load('20px ' + n, '末班船她'))));   // 真机由页面 loadFontFace
  await s.evaluate(async ([k, l, c, pet, tip2, first]) => { window.F = FINGER((el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[t], { bubbles: true, cancelable: true, touches: t === 'up' ? [] : [x], changedTouches: [x] })); }); window.WALK_SLOTS = first; await SHOT.open({ scene: 'walk-' + k, look: l, pal: c, pet }); BACK(document.getElementById('phone')); const L = SHOT.live; L.opt.tip = tip2; L.judgeNow = true; let n = 0; const tick = () => { if (L.acts.length > n && L.judgeNow) { n = L.acts.length; L.judge(); } SHOT.clock.raf(tick); }; tick(); const f = L.fail; L.fail = () => { n = L.acts.length; f(); }; }, [kind, look, pal, PET, tipText, P.first]);
  const H = await side('shell', s); try { await run(H, false, P.home); } catch (e) { bad = e; await H.shot('停在这里'); } fs.unlinkSync(html);
  /* 拼 */
  fs.mkdirSync(OUT, { recursive: true }); const tags = [...new Set(H.shots.concat(P.shots).map((x) => x[0]))], ORD = ['进场', '打开', '示范', '错', '那句话', '提示', '等结果', '没交上', '对', '对 2', '移上去', '读回复', '飞回去', '落下', '停在这里'].filter((x) => tags.includes(x)), b64 = (L, k) => { const x = L.find((y) => y[0] === k); return x ? `<img src="data:image/png;base64,${x[1].toString('base64')}">` : '<div class="no">原型没有</div>'; };
  const m = await b.newPage({ viewport: { width: COLS * (W + 6) + 6, height: 800 } }); await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:12px/18px sans-serif;color:#fff}main{display:flex;flex-wrap:wrap;gap:6px;padding:6px}img,.no{display:block;width:${W}px;height:${Math.round(W * 844 / 390)}px;margin-bottom:4px}.no{background:#777;text-align:center;line-height:300px}</style><main>${ORD.map((k) => `<div>${k}<br>${b64(P.shots, k)}${b64(H.shots, k)}</div>`).join('')}</main>`);
  const file = path.join(OUT, NAME || `walk-${kind}-${look}${pal === 'default' ? '' : '-' + pal}.jpg`); let Q = 88; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 6; } while (fs.statSync(file).size > 200 * 1024 && Q > 30 && W < 300);
  await b.close(); srv.close(); console.log(file, Math.round(fs.statSync(file).size / 1024) + ' KB', 'Q' + (Q + 6)); console.log('原型 ', JSON.stringify(P.log), JSON.stringify(P.home)); console.log('外壳 ', JSON.stringify(H.log)); if (errs.length) console.log('网页报错：', [...new Set(errs)].join('\n')); if (bad) throw bad;
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { serve, COMMON, side, PROTO, XCX, ROUTE, GEO, PUT };   // cmp-image/six.js 用
