#!/usr/bin/env node
'use strict';
// 答错那一刻的整屏：左网页右小程序，外面套真的 run-stage（开一局、交题、判错、重读都走它自己的请求和事件），掉心、红边、碎心都由真的那一层自己演。
//   node tests/playrun/cmp-run/cmp.js <choice|choice-dot|image|spell|order|match|sorting> <主题> --proto <网页> [--gate 目录]
//   --full 接着再答对，走到站定，只留四格（按着、答错、答对、站定），原图存进 --raw，../cmp-last/sheet.js 拼；--size 320x693 换屏，网页是整个手机等比缩小
//   --reduced 减弱动态；--hp 1 答错前几颗心；--late 600 服务器每句回话晚多少毫秒；--let 排序：裂开或捋到底就松手；--raw 目录：原图和逐帧的数，交给 sum.js 出表；--host feel 只套 run-feel
// 七种题同一个 0：题演出「错」那一帧（网页 S.wrong 加一，小程序外壳发 feel wrong）。不拿抖来认：减弱动态不抖，抖早抖晚也要量得出来。
// 纸本、城市的单选是竹简（choice），星尘、末世是圆形句号（choice-dot）。
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const { both, args, F } = require('../cmp-sorting/lib.js');
const { make } = require('../m5-0/gen.js'), { KITS } = require('../m5-0/kits.js'), { ring } = require('../../../pages/playrun/components/q-image/engine/shape.js');
const opt = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv.splice(i, 2)[1]; }, flag = (k) => process.argv.includes(k) && !!process.argv.splice(process.argv.indexOf(k), 1);
const FULL = flag('--full'), SIZE = opt('--size', '390x844').split('x').map(Number), K = (S) => (S.isP ? 1 : SIZE[0] / 390);   // 小程序那边坐标跟着屏宽走
const HOST = opt('--host', 'stage'), HP = Number(opt('--hp', 5)), LATE = Number(opt('--late', 0)), REDUCED = flag('--reduced'), LET = flag('--let'), kind = process.argv.splice(2, 1)[0];
const A = args(path.join(__dirname, 'gate')), OUT = path.resolve(A.gate || path.join(__dirname, 'gate')), GEN = path.join(__dirname, 'src.gen.js');
const MS = [0, 100, 300, 600, 1000], PET = [1500, 1900, 2300, 3000, 3800], END = 4400;   // 上一排是答错那一秒，下一排看宠物、气泡和收尾
const NAME = [kind, A.look, HOST === 'stage' ? '' : '动效全开', REDUCED ? '减弱动态' : '', HP === 5 ? '' : `只剩${HP}颗`, LATE ? `晚${LATE}` : '', LET ? '松手' : ''].filter(Boolean).join('-');
const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'];
const KIT = {
  choice: { kit: {} },
  'choice-dot': { kit: {} },
  image: { kit: { options: KITS.image.kit.options.map((o, i) => Object.assign({}, o, { img: `/assets/sample/${['clock', 'radio', 'tape-a', 'postcard'][i]}.jpg` })) } },
  spell: { kit: {} },
  order: { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } },
  match: { kit: { left: ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍'].map((label, i) => ({ id: `l${i + 1}`, label })), right: [2, 0, 3, 1].map((i) => ({ id: `r${i + 1}`, label: ['收音机', '台灯', '邮票', '录音带'][i] })) } },
  sorting: { kit: { bins: [{ id: 'b1', label: '找得到' }, { id: 'b2', label: '找不到' }] }, answer: { cats: ['b1', 'b2'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } },
};
if (FULL) KIT.spell = { kit: Object.assign({ sessionId: 's1', version: 1, solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, require('../../../pages/playrun/components/q-spell/demo.js').PORT) };   // 照后端现在给的样子，缺口外面带残笔
const ORD = [2, 0, 3, 1];   // 连线右边从上到下是第几行的另一半，两边给成一样
// 连线：第 i 条现在在第几格、画布摆在哪放多大（照 cmp-match/cmp.js）
const SLOTS = '(G, id, at) => ({ can: !!G.split && G.al === 1 && G.S.every((s) => Math.abs(s.x - 17) < 4), slot: G.S.slice().sort((a, b) => id(a) - id(b)).map((s) => s.slot), H: G.H, ox: G.ox, at })';

/* 能动了没有，和下手要用的数 */
const state = {
  proto: {
    choice: "(() => { const X = JN.X(), G = X && JN.test.choice.G(); return { can: !!G && !G.intro && !G.busy }; })()",
    'choice-dot': "(() => { const X = JN.X(), G = X && JN.play.G(); return { can: !!G && G.ph === 'play' }; })()",
    image: "(() => { const X = JN.X(), G = X && JN.kinds.image._.G(); return { can: !!G && G.ph === 'play' && !!G.R }; })()",
    spell: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.spell.G(); return { can: !!G }; })()",
    order: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN._od.G(); return { can: !!G && G.ph === 'play', g: G && [G.tool.x, G.tool.y - 8, G.top + G.h * G.n + 38] }; })()",
    match: `(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.match.G(); return G ? (${SLOTS})(G, (s) => s.i, [G.top + G.oy, G.sc]) : { can: false }; })()`,
    sorting: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.sorting.G(); return { can: !!G && G.ph === 'draw' }; })()",
  },
  shell: {
    choice: "(() => { const k = SHOT.live.kid(), m = k && k.m, g = m && m.g; return { can: !!g && !g.intro && !m.busy() }; })()",
    'choice-dot': "(() => { const k = SHOT.live.kid(), g = k && k.scene && k.scene.g; return { can: !!g && g.ph === 'play' }; })()",
    image: "(() => { const k = SHOT.live.kid(), g = k && k.r && k.r.m && k.r.m.g; return { can: !!g && g.ph === 'play' && !!g.R }; })()",
    spell: "(() => { const k = SHOT.live.kid(); return { can: !!(k && k.play) && !document.querySelector('.qs.is-enter') }; })()",
    order: "(() => { const k = SHOT.live.kid(), q = k && k.game, g = q && q.model.g; return { can: !!g && g.ph === 'play', g: g && [g.tool.x, g.tool.y - 8, q.layout.top + q.layout.h * g.n + 38] }; })()",
    match: `(() => { const k = SHOT.live.kid(), R = k && k.r, e = document.querySelector('.qm__cv'); if (!R || !e) return { can: false }; const c = e.getBoundingClientRect(), z = c.width / e.offsetWidth; return (${SLOTS})(R.m.g, (s) => Number(k.data.data.right[s.i].id.slice(1)), [c.top + R.y * z, z]); })()`,
    sorting: "(() => { const k = SHOT.live.kid(), G = k && k._e && k._e.model.G; return { can: !!G && G.ph === 'draw' }; })()",
  },
};
/* 每一帧记一次，只记真的看得见的：红边多深、那排心在哪亮几颗、飞着的心占哪一块、题面在哪多透明、宠物和气泡在哪多透明、那句话、恢复球、排序的工具 */
const EYE = (isP) => {
  const P = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), n = (v) => Math.round(v * 10) / 10, $ = (a, b) => document.querySelector(isP ? a : b), at = (e) => { const r = e.getBoundingClientRect(); return [n(r.left - P.left + r.width / 2), n(r.top - P.top + r.height / 2)]; };
  const see = (e) => { let a = 1; for (let x = e; x && x !== document.body; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); return Math.round(a * 1000) / 1000; }, box = (e) => { const b = e.getBoundingClientRect(); return [b.left - P.left, b.top - P.top, b.right - P.left, b.bottom - P.top].map(n); };
  const shown = (e) => { if (!e || !e.textContent.trim() || getComputedStyle(e).visibility === 'hidden') return null; const a = see(e); return a > 0.02 ? [...box(e), a, e.textContent.trim()] : null; };
  const od = () => { if (isP) return JN._od && JN._od.G && JN.X() && JN.X().kind.id === 'order' ? JN._od.G() : null; const k = SHOT.live.kid(); return k && k.game ? k.game.model.g : null; }, w0 = isP ? S.wrong : 0, p0 = window.PUMP; window.EYES = [];
  window.PUMP = (ms) => {
    p0(ms); const o = { t: isP ? performance.now() : SHOT.clock.now(), w: isP ? S.wrong > w0 : !!window.WRONG }, hit = $('.fl-h', '.rf__hit'), cv = $('.fl-c', '.rf__cv'), q = $('.jn-q', '.qs__stem'), scr = $('.jn', '.qs'), pet = $('.pt', '.rp__pet'), row = [...document.querySelectorAll(isP ? '.jn .fl>i' : '.rf__i')], g = od();
    if (hit) o.red = [see(hit), getComputedStyle(hit).boxShadow]; if (row.length) { o.row = row.map(at); o.on = row.filter((e) => (isP ? !e.classList.contains('off') : !e.querySelector('.rf__img--off'))).length; o.rowA = see(row[0]); }
    if (cv && cv.width) { const r = cv.getBoundingClientRect(), k = r.width / cv.width, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 3, j = 0; i < d.length; i += 4, j++) if (d[i] > 40) { const x = j % cv.width, y = (j / cv.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 >= 0) o.heart = [r.left - P.left + x0 * k, r.top - P.top + y0 * k, r.left - P.left + (x1 + 1) * k, r.top - P.top + (y1 + 1) * k].map(n); }
    if (q) { const b = box(q); o.q = [b[0], b[1], see(q)]; } if (scr) o.scr = box(scr).slice(0, 2);
    o.bub = shown($('.pt__bub', '.rp__say')); o.said = shown($('.jn-m', '.qs__words')); if (pet && see(pet) > 0.02) o.pet = box(pet);
    o.ball = isP ? !!document.querySelector('.bb.on') : SHOT.live.stage ? SHOT.live.stage._v.parts.some((p) => p.name === 'run-ball') : false;
    if (g) { o.tool = n(g.tool.y); o.over = !!g.over; } EYES.push(o);
  };
};

const CELLS = { p: () => { const G = JN.test.spell.G(), cv = G.x.live.querySelector('canvas'), r = JN.u.rect(cv), k = r.w / cv.width; return G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })); }, m: () => { const pl = SHOT.live.kid().play, { B } = pl.state(), D = B.RW / B.W; return pl.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D })); } };
const PUT = { p: (w) => { const Q = JN.test.spell; w.forEach((c, i) => Q.put(c, i)); }, m: (w) => { const pl = SHOT.live.kid().play, m = pl.model; w.forEach((c) => pl.tiles.tap(m.tiles.findIndex((b) => b.t === c))); } };
const ROWS = (p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G; return { tip: [G.tip[0], G.tip[1]], rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: /课本|手帕/.test(r.t || '') ? 1 : -1, cls: r.cls, now: G.round })) }; };
const CHOICE = (p) => (p ? JN.test.choice.G().it.map((q) => ({ y0: q.y0, H: q.H })) : SHOT.live.kid().m.g.rows.map((q) => ({ y0: q.y0, H: q.H })));
const DOT = (p) => { const g = p ? JN.play.G() : SHOT.live.kid().scene.g; return { C: g.C, RH: g.RH, o: g.o.map((q) => ({ a0: q.a0, need: p ? g.M.need(q) : g.need(q) })) }; };
const PICS = (p) => (p ? JN.kinds.image._.G().R.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, a: r.a })) : SHOT.live.kid().r.m.g.R.map((r) => ({ x: r.x, y: r.y + SHOT.live.kid().top, w: r.w, h: r.h, a: r.a })));

const HALF = FULL ? { 0.5: '按着' } : {};
/* 七种题各自的手。都走到「错」露出来那一帧就停；还按着的，回一个松手 */
async function hand(S, hit) {
  const ask = (f) => S.page.evaluate(f, S.isP); let up = null;
  if (kind === 'image') return S.drag(ring((await ask(PICS))[3], 3, 60, 0).map((q) => [q[0], q[1]]), 1300, HALF, true, hit);   // 一合圈就判，不等松手
  if (kind === 'choice') { const g = await ask(CHOICE), n = g.length, lo = g[n - 1].y0 + g[n - 1].H - 14; let d = 5; for (let k = 1; k < n; k++) d += g[k].H - 11; await S.drag([[160, lo], [160, lo - d]], 1080, HALF); return null; }
  if (kind === 'choice-dot') { const g = await ask(DOT), q = g.o[2]; await S.drag(Array.from({ length: 25 }, (_, i) => { const a = q.a0 + q.need * i / 24 * 1.02; return [195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH].map((v) => v * K(S)); }), 800, HALF); return null; }
  if (kind === 'order') {   // 手一直往下捋，「错」露出来以后也不停；捋到底按着，拍完再松
    const { g } = await S.st(), zm = S.isP ? SIZE[0] / 390 : 1, N = Math.round(1500 / F), go = S.go, y = (i) => { const u = i / N; return g[1] + (g[2] - g[1]) * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2); }; let i = 0;
    const hand = (t, v) => S.page.evaluate(([k, q]) => window.F[k](q), [t, [g[0] * zm + S.org[0], v * zm + S.org[1]]]); await hand('down', y(0));
    S.go = async (ms) => { for (let n = Math.round(ms / F); n > 0; n -= 1) { await go(F); if (i < N) { i += 1; await hand('move', y(i)); if (FULL && i === Math.round(N * 0.5) && !S.pics['按着']) await S.snap('按着'); } } }; await S.until((s) => hit(s) || (LET && i >= N), '错'); up = async () => { S.go = go; await hand('up', y(i)); }; if (LET) { await up(); up = null; if (!(await S.st()).错) await S.until(hit, '错'); }
  }
  if (kind === 'match') {   // 第 3 条推到第 1 行，咬不住；露出来下一帧松手
    const g = await S.st(), px = (x, y) => [(x * K(S) + g.ox - 195 * K(S)) * g.at[1] + 195 * K(S), y * g.at[1] + g.at[0]], y0 = (g.slot[2] + 0.5) * g.H, y1 = 0.5 * g.H, same = Math.abs(y0 - y1) < 1, P = [px(300, y0), px(300, y1), px(262, y1)];
    up = await S.drag(same ? P.slice(1) : P, same ? 420 : 660, HALF, true, hit); if (!(await S.st()).错) await S.until(hit, '错');
  }
  if (kind === 'sorting') { const g = await S.page.evaluate(ROWS, S.isP), P = [g.tip]; g.rows.forEach((r, k) => { const ok = S.isP ? (r.cls === r.now ? 1 : -1) : r.ok, x = r.cx + (k === 3 ? -ok : ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[3].y1 + 60]); await S.drag(P, 1800, HALF); await S.go(300); up = await S.drag([[120, 480], [385, 480]].map((q) => q.map((v) => v * K(S))), 1000, {}, true, hit); if (!(await S.st()).错) await S.until(hit, '错'); }
  if (kind === 'spell') { await S.page.evaluate(S.isP ? PUT.p : PUT.m, ['渡', '头']); await S.go(500); const c = await S.page.evaluate(S.isP ? CELLS.p : CELLS.m), o = S.isP ? await S.page.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return [r.left, r.top]; }) : [0, 0], P = []; c.forEach((q) => { for (let j = 0; j <= 6; j++) P.push([q.x + q.w * (j % 2 ? 0.97 : 0.03) - (S.abs ? o[0] : 0), q.y + q.h * (0.04 + 0.92 * j / 6) - (S.abs ? o[1] : 0)]); }); up = await S.drag(P, 2200, HALF, true, hit); if (!(await S.st()).错) { await up(); up = null; await S.until(hit, '错'); } }
  return up;
}
// 答对了没有：两边都看题自己走到哪
const WON = {
  p: { choice: "['win','done'].includes(JN.test.choice.G().st)", 'choice-dot': "['hit','good','done'].includes(JN.play.G().ph)", image: "JN.kinds.image._.G().ph === 'win'", spell: '!!JN.test.spell.G().won', order: '!!JN._od.G().go', match: 'JN.test.match.G().R.every((x) => x.t && x.ok && x.said)', sorting: "JN.test.sorting.G().ph === 'done'" },
  m: { choice: "['win','done'].includes(SHOT.live.kid().m.g.state)", 'choice-dot': "['hit','good','done'].includes(SHOT.live.kid().scene.g.ph)", image: "SHOT.live.kid().r.m.g.ph === 'win'", spell: "SHOT.live.s._m.view().ph === 'right'", order: '!!SHOT.live.kid().game.model.g.go', match: 'SHOT.live.kid().r.m.g.R.every((x) => x.t && x.ok && x.said)', sorting: "SHOT.live.kid()._e.model.G.ph === 'done'" },
};
const READ = (p) => (p ? !!JN.X() && JN.X().ph === 'read' : SHOT.live.s._m.view().ph === 'read');
/* 错过以后再答对 */
async function right(S) {
  const ask = (f) => S.page.evaluate(f, S.isP), won = () => S.page.evaluate(`(() => { try { return ${WON[S.isP ? 'p' : 'm'][kind]}; } catch (e) { return false; } })()`), k = K(S); let up = null;
  const st1 = S.st; S.st = async () => Object.assign(await st1(), { 对: await won() }); const fin = (s) => s.对;   // 一判对就停手，从那一帧数，不等手走完
  await S.until((s) => s.can, '又能动'); await S.go(600);
  if (kind === 'choice') { const g = await ask(CHOICE), n = g.length, hi = g[0].y0 + 14, lo = g[n - 1].y0 + g[n - 1].H - 14, len = (a, b) => { let d = 5; for (let j = a; j < b; j++) d += g[j].H - 11; return d; }; await S.drag([[230, hi], [230, hi + len(0, 2)]], 860); await S.go(140); await S.drag([[160, lo], [160, lo - len(3, n)]], 640); }
  if (kind === 'choice-dot') { const g = await ask(DOT), q = g.o[0]; await S.drag(Array.from({ length: 25 }, (_, i) => { const a = q.a0 + q.need * i / 24 * 1.02; return [195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH].map((v) => v * k); }), 800); }
  if (kind === 'image') up = await S.drag(ring((await ask(PICS))[2], 2, 60, 0).map((q) => [q[0], q[1]]), 1300, {}, true, fin);
  if (kind === 'spell') { if (S.isP) await S.page.evaluate(() => { const Q = JN.test.spell; Q.put('口', 1); }); else await S.page.evaluate(() => { const pl = SHOT.live.kid().play, m = pl.model; pl.tapGap(1); pl.tiles.tap(m.tiles.findIndex((b) => b.t === '口')); }); await S.go(500); const c = await S.page.evaluate(S.isP ? CELLS.p : CELLS.m), P = []; c.forEach((q) => { for (let j = 0; j <= 6; j++) P.push([(q.x + q.w * (j % 2 ? 0.97 : 0.03)), q.y + q.h * (0.04 + 0.92 * j / 6)]); }); await S.drag(P, 2200); }
  if (kind === 'order') {
    const at = () => S.page.evaluate((p) => { const G = p ? JN._od.G() : SHOT.live.kid().game.model.g, L = p ? G : SHOT.live.kid().game.layout; return { top: L.top, h: L.h, n: G.n, tool: [G.tool.x, G.tool.y], slot: G.s.slice().sort((a, b) => (p ? a.i - b.i : String(a.id).localeCompare(String(b.id)))).map((s) => s.slot) }; }, S.isP);
    for (let i = 0; i < 4; i++) { const s = await at(), y = (j) => s.top + s.h * (j + 0.5); if (s.slot[i] === i) continue; await S.drag([[130 * k, y(s.slot[i])], [136 * k, y(i)]], 460); await S.go(500); }
    await S.go(700); const s = await at(); await S.drag([[s.tool[0], s.tool[1] - 8], [s.tool[0], s.top + s.h * s.n + 38]], 1300);
  }
  if (kind === 'match') for (let i = 0; i < 4; i++) { const g = await S.st(), px = (x, y) => [(x * k + g.ox - 195 * k) * g.at[1] + 195 * k, y * g.at[1] + g.at[0]], y0 = (g.slot[i] + 0.5) * g.H, y1 = (i + 0.5) * g.H, same = Math.abs(y0 - y1) < 1, P = [px(300, y0), px(300, y1), px(262, y1)]; up = await S.drag(same ? P.slice(1) : P, same ? 420 : 660, {}, true); await S.go(200); await up(); up = null; if (i < 3) await S.go(700); }
  if (kind === 'sorting') { const g = await S.page.evaluate((p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G; return { tip: [G.tip[0], G.tip[1]], lock: G.lock }; }, S.isP), R = (await S.page.evaluate(ROWS, S.isP)).rows, P = [g.tip]; R.forEach((r, j) => { if (j < g.lock) return; const x = r.cx + (S.isP ? (r.cls === r.now ? 1 : -1) : r.ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], R[3].y1 + 60]); await S.drag(P, 900); await S.go(200); up = await S.drag([[120, 480], [385, 480]].map((q) => q.map((v) => v * k)), 1000, {}, true, fin); }
  if (up && !(await won())) { await up(); up = null; }
  let ok = false; for (let i = 0; i < 9000 && !ok; i += F) { ok = await won() || await ask(READ); if (!ok) await S.go(F); } if (!ok) { await S.snap('卡住'); throw new Error(`${S.isP ? '网页' : '小程序'}没答对`); }
  S.zero(); if (up) { await S.go(F); await up(); } await S.at(500, '答对'); for (let i = 0; i < 15000 && !(await ask(READ)); i += F) await S.go(F); if (!(await ask(READ))) throw new Error('没走到读回复'); S.zero(); await S.at(3500, '站定');
}
async function walk(S) {
  const st0 = S.st; S.st = async () => Object.assign(await st0(), { 错: await S.page.evaluate(() => { const E = window.EYES; return !!(E && E.length && E[E.length - 1].w); }) });
  await S.until((s) => s.can, '能动'); await S.go(['image', 'choice', 'choice-dot'].includes(kind) ? 2500 : 1500); await S.until((s) => s.can, '能动');
  if (S.isP && kind === 'match') await S.page.evaluate(() => { const r = Math.random; let v = 7; Math.random = () => (v = (v * 16807) % 2147483647) / 2147483647; FEEL.shape('hp'); Math.random = r; });   // 连线把随机数停在 0.5，星尘那把尘会挤成一个点：先用正常的随机撒好
  await S.page.evaluate(EYE, S.isP); let up = await hand(S, (s) => s.错); if (!(await S.st()).错) await S.until((s) => s.错, '错');
  S.zero(); S.z = await S.page.evaluate(() => EYES.findIndex((e) => e.w)); if (S.z !== await S.page.evaluate(() => EYES.length - 1)) throw new Error('不是停在「错」那一帧'); await S.snap('0');
  if (FULL) { if (up && (kind === 'match' || kind === 'image')) { if (kind === 'match') await S.go(F); await up(); up = null; } await S.at(300, '答错'); delete S.pics['0']; await S.at(1000, '1000'); delete S.pics['1000']; if (up) await up(); await S.go(kind === 'order' ? 3300 : 4500); await right(S); return; }
  if (up && (kind === 'match' || kind === 'image')) { if (kind === 'match') await S.go(F); await up(); up = null; }
  for (const m of MS.slice(1)) await S.at(m, String(m)); if (up) await up(); for (const m of PET) await S.at(m, String(m)); await S.go(END - PET[PET.length - 1]);
  S.eyes = await S.page.evaluate(() => EYES); if (!S.isP) S.ev = await S.page.evaluate(() => window.EV || []);
}

async function strip(P, H, file, max = 500) {
  const w = 195, h = 422, b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: 5 * (w * 2 + 12) + 4, height: h * 2 + 60 }, deviceScaleFactor: 1.5 }), im = (S, k) => `<img src="data:image/png;base64,${S.pics[k].toString('base64')}">`;
  await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:10px;padding:3px}div{display:flex;gap:2px}img{display:block;width:${w}px;height:${h}px}</style>${[MS, PET].map((L) => `<main>${L.map((k) => `<section>${k} · 网页 ${P.said[k]} / 小程序 ${H.said[k]} ms<div>${im(P, k)}${im(H, k)}</div></section>`).join('')}</main>`).join('')}`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
  fs.mkdirSync(path.dirname(file), { recursive: true }); let Q = 92; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 4; } while (fs.statSync(file).size > max * 1000 && Q > 30); await b.close(); return `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1000)} KB Q${Q + 4}`;
}

(async () => {
  const text = make('pages/playrun/components/run-stage', '../../../', 'cmp-run/cmp.js'); if (!fs.existsSync(GEN) || fs.readFileSync(GEN, 'utf8') !== text) { fs.writeFileSync(GEN + process.pid, text); fs.renameSync(GEN + process.pid, GEN); }
  const r = await both(Object.assign({ kind, state: { proto: state.proto[kind], shell: state.shell[kind] }, walk, kit: KIT[kind], size: SIZE, page: path.join(__dirname, 'page'), host: HOST, hp: HP, late: LATE, reduced: REDUCED, still: kind === 'match', ord: kind === 'match' ? ORD : null, peek: kind === 'order' ? { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } } : null }, A));
  if (FULL) { await r.close(); if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); r.bad.forEach((e) => console.error(e.stack)); fs.mkdirSync(A.raw, { recursive: true }); [['p', r.P], ['h', r.H]].forEach(([k, S]) => S && Object.keys(S.pics).forEach((m) => fs.writeFileSync(path.join(A.raw, `${kind}-${A.look}-${SIZE[0]}-${m}-${k}.png`), S.pics[m]))); console.log(kind, A.look, SIZE[0], r.bad.length ? '没走完' : '走完'); process.exit(r.bad.length ? 1 : 0); }
  await r.close(); if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
  console.log(await strip(r.P, r.H, path.join(OUT, `${NAME}.jpg`))); if (!A.raw) return;
  fs.mkdirSync(A.raw, { recursive: true }); const z = r.H.eyes[r.H.z].t, one = (S) => ({ z: S.z, eyes: S.eyes }); fs.writeFileSync(path.join(A.raw, `${NAME}.json`), JSON.stringify({ name: NAME, kind, look: A.look, reduced: REDUCED, hp: HP, late: LATE, p: one(r.P), h: one(r.H), ev: r.H.ev.map((e) => [Math.round(e[1] - z), e[0]]) }));
  [['p', r.P], ['h', r.H]].forEach(([k, S]) => Object.keys(S.pics).forEach((m) => fs.writeFileSync(path.join(A.raw, `${NAME}-${m}-${k}.png`), S.pics[m])));
})().catch((e) => { console.error(e); process.exit(1); });
