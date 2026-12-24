#!/usr/bin/env node
'use strict';
// 判错时的整屏：左网页右小程序，掉心、红边、碎心都由真的那一层自己演。
//   node tests/playrun/cmp-run/cmp.js <spell|sorting|order|image|choice|choice-dot> <主题> [--host stage|feel] [--gate 目录]
//   选图、竹简、句号另有：--reduced 减弱动态；--hp 1 开局只剩几颗心；--late 600 服务器每句回话晚多少毫秒；--right 答对，量「提示」和整屏上移；--json 文件 逐帧的数
//   --before 竹简、句号还没揭晓那一段，看屏幕有没有先抖。
//   这三种从题自己进「错」那一帧数，不从抖数：减弱动态不抖，抖早抖晚也要量得出来。纸本、城市的选择是 choice，星尘、末世是 choice-dot。
// stage：外面是真的 run-stage，玩家现在看到的就是这样。feel：只套真的 run-feel，动效全开，题发 feel wrong 那一刻给它，用来量红边和心画得对不对。
// 两边都从「错」露出来（外壳开始抖）那一帧数：0、100、200、300、600、1000 毫秒拼一条；再逐帧量红边、心、题面。
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const { both, args, F } = require('../cmp-sorting/lib.js');
const { make } = require('../m5-0/gen.js');
const opt = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv.splice(i, 2)[1]; }, HOST = opt('--host', 'stage'), has = (k) => { const i = process.argv.indexOf(k); return i >= 0 && !!process.argv.splice(i, 1); }, HP = Number(opt('--hp', 5)), LATE = Number(opt('--late', 0)), JSONF = opt('--json', ''), REDUCED = has('--reduced'), RIGHT = has('--right'), BEFORE = has('--before'), kind = process.argv.splice(2, 1)[0], NEW = ['image', 'choice', 'choice-dot'].includes(kind);
const { KITS } = require('../m5-0/kits.js'), { ring } = require('../../../pages/playrun/components/q-image/engine/shape.js');
const A = args(path.join(__dirname, 'gate')), OUT = path.resolve(A.gate || path.join(__dirname, 'gate')), GEN = path.join(__dirname, 'src.gen.js'), MS = [0, 100, 200, 300, 600, 1000], PET = [1500, 2300, 3000, 3800];
const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'];
const KIT = { order: { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } }, sorting: { kit: { bins: [{ id: 'b1', label: '找得到' }, { id: 'b2', label: '找不到' }] }, answer: { cats: ['b1', 'b2'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } }, spell: { kit: {} }, image: { kit: { options: KITS.image.kit.options.map((o, i) => Object.assign({}, o, { img: `/assets/sample/${['clock', 'radio', 'tape-a', 'postcard'][i]}.jpg` })) } }, choice: { kit: {} }, 'choice-dot': { kit: {} } };

const state = {
  proto: { order: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN._od.G(); return { can: !!G && G.ph === 'play', g: G && [G.tool.x, G.tool.y - 8, G.top + G.h * G.n + 38] }; })()", sorting: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.sorting.G(); return { can: !!G && G.ph === 'draw' }; })()", spell: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.spell.G(); return { can: !!G }; })()",
    image: "(() => { const X = JN.X(), G = X && JN.kinds.image._.G(); return { can: !!G && G.ph === 'play' && !!G.R, bad: !!G && G.ph === 'bad', ok: !!G && G.ph === 'win', read: !!X && X.ph === 'read', ph: G && G.ph }; })()", choice: "(() => { const X = JN.X(), G = X && JN.test.choice.G(); return { can: !!G && !G.intro && !G.busy, bad: !!G && G.st === 'crush', ok: !!G && G.st === 'win', read: !!X && X.ph === 'read', ph: G && G.st }; })()", 'choice-dot': "(() => { const X = JN.X(), G = X && JN.play.G(); return { can: !!G && G.ph === 'play', bad: !!G && G.ph === 'bad', ok: !!G && G.ph === 'hit', read: !!X && X.ph === 'read', ph: G && G.ph, up: G && G.pk ? Math.round(G.pk.sw * 100) / 100 : 0 }; })()" },
  shell: { order: "(() => { const k = SHOT.live.kid(), q = k && k.game, g = q && q.model.g; return { can: !!g && g.ph === 'play', g: g && [g.tool.x, g.tool.y - 8, q.layout.top + q.layout.h * g.n + 38] }; })()", sorting: "(() => { const k = SHOT.live.kid(), G = k && k._e && k._e.model.G; return { can: !!G && G.ph === 'draw' }; })()", spell: "(() => { const k = SHOT.live.kid(); return { can: !!(k && k.play) && !document.querySelector('.qs.is-enter') }; })()",
    image: "(() => { const k = SHOT.live.kid(), g = k && k.r && k.r.m && k.r.m.g; return { can: !!g && g.ph === 'play' && !!g.R, bad: !!g && g.ph === 'bad', ok: !!g && g.ph === 'win', read: !!SHOT.live.s.data.st.read, ph: g && g.ph }; })()", choice: "(() => { const k = SHOT.live.kid(), m = k && k.m, g = m && m.g; return { can: !!g && !g.intro && !m.busy(), bad: !!g && g.state === 'crush', ok: !!g && g.state === 'win', read: !!SHOT.live.s.data.st.read, ph: g && g.state }; })()", 'choice-dot': "(() => { const k = SHOT.live.kid(), g = k && k.scene && k.scene.g; return { can: !!g && g.ph === 'play', bad: !!g && (g.ph === 'bad' || g.o.some((q) => q.dead)), ok: !!g && g.ph === 'hit', read: !!SHOT.live.s.data.st.read, ph: g && g.ph, up: g && g.pk ? Math.round(g.pk.sw * 100) / 100 : 0 }; })()" },
};
/* 每一帧：红边多深什么颜色、那排心在哪亮几颗多透明、飞着的心在画布上占哪一块、题面在哪多透明 */
const EYE = ([isP, ST]) => { const P = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), n = (v) => Math.round(v * 10) / 10, at = (e) => { const r = e.getBoundingClientRect(); return [n(r.left - P.left + r.width / 2), n(r.top - P.top + r.height / 2)]; }, see = (e) => { let a = 1; for (let x = e; x && x !== document.body; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); return Math.round(a * 1000) / 1000; };
  const p0 = window.PUMP; window.EYES = []; window.PUMP = (ms) => { p0(ms); const o = { t: isP ? performance.now() : SHOT.clock.now() }, h = document.querySelector(isP ? '.fl-h' : '.rf__hit'), row = [...document.querySelectorAll(isP ? '.jn .fl>i' : '.rf__i')], cv = document.querySelector(isP ? '.fl-c' : '.rf__cv'), q = document.querySelector('.jn-q,.qs__stem');
    if (h) o.red = [see(h), getComputedStyle(h).boxShadow]; if (row.length) { o.row = row.map(at); o.on = row.filter((e) => (isP ? !e.classList.contains('off') : !e.querySelector('.rf__img--off'))).length; o.rowA = see(row[0]); }
    if (cv && cv.width) { const r = cv.getBoundingClientRect(), k = r.width / cv.width, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 3, j = 0; i < d.length; i += 4, j++) if (d[i] > 40) { const x = j % cv.width, y = (j / cv.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 >= 0) o.heart = [r.left - P.left + x0 * k, r.top - P.top + y0 * k, r.left - P.left + (x1 + 1) * k, r.top - P.top + (y1 + 1) * k].map(n); }
    if (q) { const b = q.getBoundingClientRect(); o.q = [n(b.left - P.left), n(b.top - P.top), see(q)]; }
    if (ST) { const box = (x) => { const e = document.querySelector(x); if (!e) return null; const b = e.getBoundingClientRect(), a = see(e); return b.width && a > 0.01 && getComputedStyle(e).visibility !== 'hidden' ? [b.left - P.left, b.top - P.top, b.width, b.height].map(n).concat(a) : null; }, r = document.querySelector(isP ? '.jn' : '.qs'), b = r && r.getBoundingClientRect(), z = (0, eval)(ST); o.ph = z.ph; o.up = z.up; o.bad = z.bad; o.ok = z.ok; o.read = z.read;
      if (b) o.root = [n(b.left - P.left), n(b.top - P.top)]; const s = document.querySelector(isP ? '.pt__bub.on' : '.rp__say:not(.is-pre)'); if (s) { o.bub = box(isP ? '.pt__bub' : '.rp__say'); o.say = s.textContent.trim(); } o.pet = box(isP ? '.pt' : '.rp__pet'); o.hint = box(isP ? '.jn-h' : '.qs__hint'); o.img = box(isP ? '.jn-o' : '.qs__img'); const kid = document.querySelector(isP ? '.jn-l' : '.qs__kid'); if (kid) { const c = kid.querySelector('canvas'), b2 = (c || kid).getBoundingClientRect(); o.kid = [n(b2.top - P.top), n(b2.height)]; } { const wd = document.querySelector(isP ? '.jn-m' : '.qs__words'); if (wd && wd.textContent.trim() && see(wd) > 0.01) o.word = [wd.textContent.trim(), see(wd)]; } o.ball = !!document.querySelector(isP ? '.bb' : '[data-part="run-ball"]') || (!isP && !!SHOT.live.stage._v.parts.some((p) => p.name === 'run-ball')); const L = row[0]; if (L) o.big = row.map((e) => n(e.getBoundingClientRect().width / 17)).join(); }
    EYES.push(o); }; };

const CELLS = { p: () => { const G = JN.test.spell.G(), cv = G.x.live.querySelector('canvas'), r = JN.u.rect(cv), k = r.w / cv.width; return G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })); }, m: () => { const pl = SHOT.live.kid().play, { B } = pl.state(), D = B.RW / B.W; return pl.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D })); } };
const PUT = { p: (w) => { const Q = JN.test.spell; w.forEach((c, i) => Q.put(c, i)); }, m: (w) => { const pl = SHOT.live.kid().play, m = pl.model; w.forEach((c) => pl.tiles.tap(m.tiles.findIndex((b) => b.t === c))); } };
const ROWS = (p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G; return { tip: [G.tip[0], G.tip[1]], rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: /课本|手帕/.test(r.t || '') ? 1 : -1, cls: r.cls, now: G.round })) }; };

const CHOICE = (p) => (p ? JN.test.choice.G().it.map((q) => ({ y0: q.y0, H: q.H })) : SHOT.live.kid().m.g.rows.map((q) => ({ y0: q.y0, H: q.H })));
const DOT = (p) => { const g = p ? JN.play.G() : SHOT.live.kid().scene.g; return { C: g.C, RH: g.RH, o: g.o.map((q) => ({ a0: q.a0, need: p ? g.M.need(q) : g.need(q) })) }; };
const PICS = (p) => (p ? JN.kinds.image._.G().R.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, a: r.a })) : SHOT.live.kid().r.m.g.R.map((r) => ({ x: r.x, y: r.y + SHOT.live.kid().top, w: r.w, h: r.h, a: r.a })));
/* --before：还没揭晓那一段。从松手到「错」要多久是量好的（网页、小程序），拍完核一遍 */
const AHEAD = { choice: [660, 660], 'choice-dot': [1452, 1402] }, EARLY = { choice: [-540, -495, -446, -380, -200, -100], 'choice-dot': [-1290, -1238, -1188, -1100, -600, -100] };
/* 减弱动态时小程序的句号一帧里就坏完了，看不到 bad 那一段，所以看有没有圆退场 */
/* 选图、竹简、句号：手照 ../cmp-image/six.js、../cmp-choice/cmp.js、../cmp-dot/cmp.js；从题进「错」（答对：进「对」）那一帧数 */
async function fresh(S) {
  if (S.isP && HP !== 5) await S.page.evaluate((n) => { ST().hp = n; }, HP);
  await S.until((s) => s.can, '能动'); await S.go(2500); await S.until((s) => s.can, '能动'); await S.page.evaluate(EYE, [S.isP, state[S.isP ? 'proto' : 'shell'][kind]]);
  const g = await S.page.evaluate({ image: PICS, choice: CHOICE, 'choice-dot': DOT }[kind], S.isP), len = (a, b) => { let d = 5; for (let j = a; j < b; j++) d += g[j].H - 11; return d; }, hit = (s) => (RIGHT ? s.ok : s.bad);
  let up = null;   // 选图一合圈就判，不等松手：一进「错」就停在那里拍
  if (kind === 'image') up = await S.drag(ring(g[RIGHT ? 2 : 3], RIGHT ? 2 : 3, 60, 0).map((q) => [q[0], q[1]]), 1300, {}, true, hit);
  if (kind === 'choice') { const n = g.length, lo = g[n - 1].y0 + g[n - 1].H - 14, hi = g[0].y0 + 14; if (RIGHT) { await S.drag([[230, hi], [230, hi + len(0, 2)]], 860); await S.go(140); await S.drag([[160, lo], [160, lo - len(3, n)]], 640); } else await S.drag([[160, lo], [160, lo - len(1, n)]], 1080); }
  if (kind === 'choice-dot') { const q = g.o[RIGHT ? 0 : 2]; await S.drag(Array.from({ length: 25 }, (_, i) => { const a = q.a0 + q.need * i / 24 * 1.02; return [195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH]; }), 800); }
  S.lift = await S.page.evaluate(() => EYES.length - 1);
  if (BEFORE) { S.zero(); S.t0 += AHEAD[kind][S.isP ? 0 : 1]; for (const m of EARLY[kind]) await S.at(m, String(m)); await S.until(hit, '判错'); S.eyes = await S.page.evaluate(() => EYES); S.z = S.eyes.findIndex((e) => e.bad); S.ev = []; return; } if (up && !hit(await S.st())) { await up(); up = null; } if (!hit(await S.st())) await S.until(hit, RIGHT ? '判对' : '判错');
  while (!(await S.page.evaluate((r) => EYES.some((e) => (r ? e.ok : e.bad)), RIGHT))) await S.go(F);   // 选图在手指那一下里就判了，走到它自己画出来的那一帧
  S.zero(); S.z = await S.page.evaluate((r) => EYES.findIndex((e) => (r ? e.ok : e.bad)), RIGHT);
  const back = S.t0 - (await S.page.evaluate(() => EYES.length - 1) - S.z) * F; S.t0 = back; if (up) { await S.snap('0'); await up(); }
  if (RIGHT) { for (let i = 0; i < 600 && !(await S.st()).read; i++) await S.go(F); S.zr = await S.page.evaluate(() => EYES.length - 1); S.zero(); await S.snap('0'); for (const m of MS.slice(1)) await S.at(m, String(m)); } else { if (!S.pics['0']) await S.snap('0'); for (const m of MS.slice(1).concat(PET)) await S.at(m, String(m)); await S.go(1700); }
  S.eyes = await S.page.evaluate(() => EYES); if (!S.isP) S.ev = await S.page.evaluate(() => window.EV);
}

async function walk(S) {
  if (NEW) return fresh(S);
  await S.until((s) => s.can, '能动'); await S.go(1500); await S.calm(); await S.page.evaluate(EYE, [S.isP, null]);
  const hit = (s) => s.抖; let up = null;
  if (kind === 'order') { const { g } = await S.st(); up = await S.drag([[g[0], g[1]], [g[0], g[2]]], 1500, {}, true, hit); if (!(await S.st()).抖) await S.until(hit, '抖'); }
  if (kind === 'sorting') { const g = await S.page.evaluate(ROWS, S.isP), P = [g.tip]; g.rows.forEach((r, k) => { const ok = S.isP ? (r.cls === r.now ? 1 : -1) : r.ok, x = r.cx + (k === 3 ? -ok : ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[3].y1 + 60]); await S.drag(P, 1800); await S.go(300); up = await S.drag([[120, 480], [385, 480]], 1000, {}, true, hit); if (!(await S.st()).抖) await S.until(hit, '抖'); }
  if (kind === 'spell') { await S.page.evaluate(S.isP ? PUT.p : PUT.m, ['渡', '头']); await S.go(500); const c = await S.page.evaluate(S.isP ? CELLS.p : CELLS.m), o = S.isP ? await S.page.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return [r.left, r.top]; }) : [0, 0], P = []; c.forEach((q) => { for (let j = 0; j <= 6; j++) P.push([q.x + q.w * (j % 2 ? 0.97 : 0.03) - (S.abs ? o[0] : 0), q.y + q.h * (0.04 + 0.92 * j / 6) - (S.abs ? o[1] : 0)]); }); up = await S.drag(P, 2200, {}, true, hit); if (!(await S.st()).抖) { await up(); up = null; await S.until(hit, '抖'); } }
  S.zero(); S.z = await S.page.evaluate(() => EYES.length - 1); await S.snap('0'); for (const m of MS.slice(1)) await S.at(m, String(m)); if (up) await up(); await S.go(1500); S.eyes = await S.page.evaluate(() => EYES); if (!S.isP) S.ev = await S.page.evaluate(() => (window.EV || []).filter((e, i, L) => !i || e[0] !== L[i - 1][0]));
}

async function strip(P, H, file, max = 500, L = MS) {
  const w = 195, h = 422, b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: L.length * (w * 2 + 12) + 4, height: h + 30 }, deviceScaleFactor: 1.5 }), im = (S, k) => `<img src="data:image/png;base64,${S.pics[k].toString('base64')}">`;
  await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:10px;padding:3px}div{display:flex;gap:2px}img{display:block;width:${w}px;height:${h}px}</style><main>${L.map((k) => `<section>${k} · 网页 ${P.said[k]} / 小程序 ${H.said[k]} ms<div>${im(P, k)}${im(H, k)}</div></section>`).join('')}</main>`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
  fs.mkdirSync(path.dirname(file), { recursive: true }); let Q = 92; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 4; } while (fs.statSync(file).size > max * 1000 && Q > 30); await b.close(); return `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1000)} KB Q${Q + 4}`;
}

/* 每件事第几毫秒开始、到哪；0 是开始抖那一帧 */
function tell(P, H) {
  const one = (S) => { const E = S.eyes, z = S.z, ms = (i) => (i < 0 ? null : Math.round((i - z) * F)), f = (fn) => ms(E.findIndex(fn)), last = E.reduce((a, e, i) => (e.heart ? i : a), -1), h0 = E.findIndex((e) => e.heart), big = E.findIndex((e, i) => i >= h0 && h0 >= 0 && ms(i) >= ms(h0) + 250), mid = (b) => b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]].map((v) => Math.round(v * 10) / 10), row = E.find((e, i) => e.row && ms(i) > 330);
    return { 红边起: f((e) => e.red), 红边色: (E.find((e) => e.red) || { red: [0, '没有'] }).red[1], 那排心出来: f((e) => e.row), 少一颗: f((e) => e.row && e.on < 5), 第五颗在: row && row.row[4], 心起飞: ms(h0), 起飞时: mid((E[h0] || {}).heart), 飞到: mid((E[big] || {}).heart), 碎完: ms(last), 题面开始暗: ms(E.findIndex((e, i) => i > z && e.q && e.q[2] < 0.97)), 题面最暗: Math.min(...E.slice(z).filter((e) => e.q).map((e) => e.q[2])), 题面开始亮回来: ms(E.findIndex((e, i) => i > z + 45 && e.q && e.q[2] > 0.25)), 那排心走: ms(E.findIndex((e, i) => i > z && E[i - 1] && E[i - 1].row && !e.row)) }; };
  const p = one(P), h = one(H), at = (S, m) => S.eyes[S.z + Math.round(m / F)] || {};
  const red = MS.concat([400, 500]).sort((a, b) => a - b).map((m) => `${m}: ${((at(P, m).red || [0])[0]).toFixed(2)}/${((at(H, m).red || [0])[0]).toFixed(2)}`).join('  ');
  return Object.keys(p).map((k) => `  ${k}：${JSON.stringify(p[k])} / ${JSON.stringify(h[k])}`).join('\n') + `\n  红边多深（网页/小程序）：${red}`;
}

(async () => {
  const text = make('pages/playrun/components/run-stage', '../../../', 'cmp-run/cmp.js'); if (!fs.existsSync(GEN) || fs.readFileSync(GEN, 'utf8') !== text) { fs.writeFileSync(GEN + process.pid, text); fs.renameSync(GEN + process.pid, GEN); }
  const r = await both(Object.assign({ kind, state: { proto: state.proto[kind], shell: state.shell[kind] }, walk, kit: KIT[kind], page: path.join(__dirname, 'page'), host: HOST, hp: HP, late: LATE, reduced: REDUCED, peek: kind === 'order' ? { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } } : null }, A));
  await r.close(); if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
  if (NEW) { const tag = `${kind}-${A.look}${RIGHT ? '-答对' : ''}${BEFORE ? '-揭晓前' : ''}${REDUCED ? '-减弱动态' : ''}${HP !== 5 ? `-只剩${HP}颗` : ''}${LATE ? `-晚${LATE}` : ''}`; console.log(await strip(r.P, r.H, path.join(OUT, tag + '.jpg'), 500, BEFORE ? EARLY[kind] : MS)); if (BEFORE) { [r.P, r.H].forEach((S) => console.log(S.isP ? '网页' : '小程序', '松手到错', Math.round((S.z - S.lift) * F), '写的', AHEAD[kind][S.isP ? 0 : 1])); if (JSONF) fs.writeFileSync(JSONF, JSON.stringify({ kind, look: A.look, tag, BEFORE, P: { eyes: r.P.eyes, z: r.P.z, lift: r.P.lift }, H: { eyes: r.H.eyes, z: r.H.z, lift: r.H.lift } })); return; } if (!RIGHT) console.log(await strip(r.P, r.H, path.join(OUT, tag + '-宠物.jpg'), 500, PET)); if (JSONF) fs.writeFileSync(JSONF, JSON.stringify({ kind, look: A.look, tag, RIGHT, REDUCED, HP, LATE, P: { eyes: r.P.eyes, z: r.P.z, zr: r.P.zr, lift: r.P.lift }, H: { eyes: r.H.eyes, z: r.H.z, zr: r.H.zr, lift: r.H.lift, ev: r.H.ev } })); return; }
  console.log(`${kind} ${A.look} ${HOST}（网页 / 小程序）\n  ${await strip(r.P, r.H, path.join(OUT, `${kind}-${A.look}${HOST === 'stage' ? '' : '-动效全开'}.jpg`))}\n${tell(r.P, r.H)}`); const z = r.H.eyes[r.H.z].t; if (r.H.ev) console.log('  run-stage 做了什么（毫秒，0 是开始抖）：' + r.H.ev.map((e) => `${Math.round(e[1] - z)} ${e[0]}`).join('；'));
})().catch((e) => { console.error(e); process.exit(1); });
