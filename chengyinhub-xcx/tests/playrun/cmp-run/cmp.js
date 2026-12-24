#!/usr/bin/env node
'use strict';
// 判错时的整屏：左网页右小程序，掉心、红边、碎心都由真的那一层自己演。
//   node tests/playrun/cmp-run/cmp.js <spell|sorting|order> <主题> [--host stage|feel] [--gate 目录] [--reduced] [--hp 答错前几颗心] [--late 服务器晚几毫秒] [--raw 目录]
// stage：外面是真的 run-stage，玩家现在看到的就是这样。feel：只套真的 run-feel，动效全开，题发 feel wrong 那一刻给它，用来量红边和心画得对不对。
// 两边都从「错」露出来那一帧数（网页 S.wrong 加一，小程序外壳发 feel wrong；减弱动态不抖，所以不拿抖来认）：0、100、200、300、600、1000 毫秒拼一条；再逐帧量红边、心、题面。
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const { both, args, F } = require('../cmp-sorting/lib.js');
const { make } = require('../m5-0/gen.js');
const opt = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv.splice(i, 2)[1]; }, HOST = opt('--host', 'stage'), HP = Number(opt('--hp', 5)), LATE = Number(opt('--late', 0)), RI = process.argv.indexOf('--reduced'), REDUCED = RI > 0 && !!process.argv.splice(RI, 1), kind = process.argv.splice(2, 1)[0];
const A = args(path.join(__dirname, 'gate')), OUT = path.resolve(A.gate || path.join(__dirname, 'gate')), GEN = path.join(__dirname, 'src.gen.js'), MS = [0, 100, 200, 300, 600, 1000];
const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'];
const KIT = { order: { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } }, sorting: { kit: { bins: [{ id: 'b1', label: '找得到' }, { id: 'b2', label: '找不到' }] }, answer: { cats: ['b1', 'b2'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } }, spell: { kit: {} } };

const state = {
  proto: { order: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN._od.G(); return { can: !!G && G.ph === 'play', g: G && [G.tool.x, G.tool.y - 8, G.top + G.h * G.n + 38] }; })()", sorting: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.sorting.G(); return { can: !!G && G.ph === 'draw' }; })()", spell: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.spell.G(); return { can: !!G }; })()" },
  shell: { order: "(() => { const k = SHOT.live.kid(), q = k && k.game, g = q && q.model.g; return { can: !!g && g.ph === 'play', g: g && [g.tool.x, g.tool.y - 8, q.layout.top + q.layout.h * g.n + 38] }; })()", sorting: "(() => { const k = SHOT.live.kid(), G = k && k._e && k._e.model.G; return { can: !!G && G.ph === 'draw' }; })()", spell: "(() => { const k = SHOT.live.kid(); return { can: !!(k && k.play) && !document.querySelector('.qs.is-enter') }; })()" },
};
/* 每一帧：红边多深什么颜色、那排心在哪亮几颗多透明、飞着的心在画布上占哪一块、题面在哪多透明 */
const EYE = (isP) => { const P = document.querySelector(isP ? '#ph' : '#phone').getBoundingClientRect(), n = (v) => Math.round(v * 10) / 10, at = (e) => { const r = e.getBoundingClientRect(); return [n(r.left - P.left + r.width / 2), n(r.top - P.top + r.height / 2)]; }, see = (e) => { let a = 1; for (let x = e; x && x !== document.body; x = x.parentElement) a *= Number(getComputedStyle(x).opacity); return Math.round(a * 1000) / 1000; };
  const p0 = window.PUMP; const w0 = isP ? S.wrong : 0; window.EYES = []; window.PUMP = (ms) => { p0(ms); const o = { t: isP ? performance.now() : SHOT.clock.now() }, h = document.querySelector(isP ? '.fl-h' : '.rf__hit'), row = [...document.querySelectorAll(isP ? '.jn .fl>i' : '.rf__i')], cv = document.querySelector(isP ? '.fl-c' : '.rf__cv'), q = document.querySelector('.jn-q,.qs__stem'), box = (e) => { const b = e.getBoundingClientRect(); return [b.left - P.left, b.top - P.top, b.right - P.left, b.bottom - P.top].map(n); }; o.w = isP ? S.wrong > w0 : !!window.WRONG;
    const bub = document.querySelector(isP ? '.pt__bub' : '.rp__say'), pet = document.querySelector(isP ? '.pt' : '.rp__pet'), said = document.querySelector(isP ? '.jn-m' : '.qs__words'); if (bub && bub.textContent.trim() && see(bub) > 0.02) o.bub = [...box(bub), see(bub), bub.textContent.trim()]; if (pet && see(pet) > 0.02) o.pet = box(pet); if (said && said.textContent.trim() && see(said) > 0.02) o.said = [...box(said), see(said), said.textContent.trim()];
    if (h) o.red = [see(h), getComputedStyle(h).boxShadow]; if (row.length) { o.row = row.map(at); o.on = row.filter((e) => (isP ? !e.classList.contains('off') : !e.querySelector('.rf__img--off'))).length; o.rowA = see(row[0]); }
    if (cv && cv.width) { const r = cv.getBoundingClientRect(), k = r.width / cv.width, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 3, j = 0; i < d.length; i += 4, j++) if (d[i] > 40) { const x = j % cv.width, y = (j / cv.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 >= 0) o.heart = [r.left - P.left + x0 * k, r.top - P.top + y0 * k, r.left - P.left + (x1 + 1) * k, r.top - P.top + (y1 + 1) * k].map(n); }
    if (q) { const b = q.getBoundingClientRect(); o.q = [n(b.left - P.left), n(b.top - P.top), see(q)]; } EYES.push(o); }; };

const CELLS = { p: () => { const G = JN.test.spell.G(), cv = G.x.live.querySelector('canvas'), r = JN.u.rect(cv), k = r.w / cv.width; return G.vs.map((v) => ({ x: r.x + v.x * k, y: r.y + v.y * k, w: G.cw * k, h: G.ch * k })); }, m: () => { const pl = SHOT.live.kid().play, { B } = pl.state(), D = B.RW / B.W; return pl.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D })); } };
const PUT = { p: (w) => { const Q = JN.test.spell; w.forEach((c, i) => Q.put(c, i)); }, m: (w) => { const pl = SHOT.live.kid().play, m = pl.model; w.forEach((c) => pl.tiles.tap(m.tiles.findIndex((b) => b.t === c))); } };
const ROWS = (p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G; return { tip: [G.tip[0], G.tip[1]], rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: /课本|手帕/.test(r.t || '') ? 1 : -1, cls: r.cls, now: G.round })) }; };

async function walk(S) {
  const st0 = S.st; S.st = async () => Object.assign(await st0(), { 错: await S.page.evaluate(() => { const E = window.EYES; return !!(E && E.length && E[E.length - 1].w); }) });
  await S.until((s) => s.can, '能动'); await S.go(1500); await S.calm(); await S.page.evaluate(EYE, S.isP);
  const hit = (s) => s.错; let up = null;
  if (kind === 'order') { const { g } = await S.st(); up = await S.drag([[g[0], g[1]], [g[0], g[2]]], 1500, {}, true, hit); if (!(await S.st()).错) await S.until(hit, '错'); }
  if (kind === 'sorting') { const g = await S.page.evaluate(ROWS, S.isP), P = [g.tip]; g.rows.forEach((r, k) => { const ok = S.isP ? (r.cls === r.now ? 1 : -1) : r.ok, x = r.cx + (k === 3 ? -ok : ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[3].y1 + 60]); await S.drag(P, 1800); await S.go(300); up = await S.drag([[120, 480], [385, 480]], 1000, {}, true, hit); if (!(await S.st()).错) await S.until(hit, '错'); }
  if (kind === 'spell') { await S.page.evaluate(S.isP ? PUT.p : PUT.m, ['渡', '头']); await S.go(500); const c = await S.page.evaluate(S.isP ? CELLS.p : CELLS.m), o = S.isP ? await S.page.evaluate(() => { const r = document.querySelector('#ph').getBoundingClientRect(); return [r.left, r.top]; }) : [0, 0], P = []; c.forEach((q) => { for (let j = 0; j <= 6; j++) P.push([q.x + q.w * (j % 2 ? 0.97 : 0.03) - (S.abs ? o[0] : 0), q.y + q.h * (0.04 + 0.92 * j / 6) - (S.abs ? o[1] : 0)]); }); up = await S.drag(P, 2200, {}, true, hit); if (!(await S.st()).错) { await up(); up = null; await S.until(hit, '错'); } }
  S.zero(); S.z = await S.page.evaluate(() => EYES.findIndex((e) => e.w)); if (S.z !== await S.page.evaluate(() => EYES.length - 1)) throw new Error('不是停在「错」那一帧'); await S.snap('0'); for (const m of MS.slice(1)) await S.at(m, String(m)); if (up) await up(); await S.go(HP === 1 ? 3200 : 2200); await S.snap('末'); S.eyes = await S.page.evaluate(() => EYES); if (!S.isP) S.ev = await S.page.evaluate(() => window.EV || []);
}

async function strip(P, H, file, max = 500) {
  const w = 195, h = 422, b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), m = await b.newPage({ viewport: { width: 6 * (w * 2 + 12) + 4, height: h + 30 }, deviceScaleFactor: 1.5 }), im = (S, k) => `<img src="data:image/png;base64,${S.pics[k].toString('base64')}">`;
  await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:10px;padding:3px}div{display:flex;gap:2px}img{display:block;width:${w}px;height:${h}px}</style><main>${MS.map((k) => `<section>${k} · 网页 ${P.said[k]} / 小程序 ${H.said[k]} ms<div>${im(P, k)}${im(H, k)}</div></section>`).join('')}</main>`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
  fs.mkdirSync(path.dirname(file), { recursive: true }); let Q = 92; do { await m.screenshot({ path: file, type: 'jpeg', quality: Q, fullPage: true }); Q -= 4; } while (fs.statSync(file).size > max * 1000 && Q > 30); await b.close(); return `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1000)} KB Q${Q + 4}`;
}

/* 每件事第几毫秒开始、到哪；0 是题演出「错」那一帧 */
function look1(S) {
  const E = S.eyes, z = S.z, ms = (i) => (i < 0 ? null : Math.round((i - z) * F)), f = (fn, from = 0) => ms(E.findIndex((e, i) => i >= from && fn(e, i))), r1 = (v) => Math.round(v * 10) / 10, mid = (b) => b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]].map(r1), at = (m) => E[z + Math.round(m / F)] || {};
  const red = E.map((e, i) => (e.red && e.red[0] > 0.005 ? i : -1)).filter((i) => i >= 0), rows = E.map((e, i) => (e.row ? i : -1)).filter((i) => i >= 0), h = E.map((e, i) => (e.heart ? i : -1)).filter((i) => i >= 0), rest = E[z - 1].q, sh = E.map((e, i) => (i >= z && e.q && rest ? [e.q[0] - rest[0], e.q[1] - rest[1]] : null)), off = sh.map((d, i) => (d && ms(i) < 700 && Math.hypot(...d) > 0.15 ? i : -1)).filter((i) => i >= 0), dimmed = E.slice(z).filter((e) => e.q).map((e) => e.q[2]), low = Math.min(...dimmed), lowAt = E.findIndex((e, i) => i >= z && e.q && e.q[2] <= low + 0.005), cut = (a, b) => (a && b ? Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) : 0), bubs = E.map((e, i) => (i >= z && e.bub ? i : -1)).filter((i) => i >= 0), first = E[rows[0]] || {}, still = h.length ? E.findIndex((e, i) => i > h[0] && e.heart && Math.abs((e.heart[0] + e.heart[2]) / 2 - 230) < 1.6) : -1, off0 = rows.find((i) => E[i].on < first.on || (REDUCED && i === rows[0]));
  return {
    红边: red.length ? { 起: ms(red[0]), 没: ms(red[red.length - 1] + 1), 样子: E[red[0]].red[1], 深: Object.fromEntries([0, 100, 200, 300, 400, 500, 600].map((m) => [m, r1(((at(m).red || [0])[0]) * 100) / 100])) } : '没有',
    心排: rows.length ? { 出来: ms(rows[0]), 第一颗: first.row[0], 第五颗: first.row[4], 亮: `${first.on}→${E[rows[rows.length - 1]].on}`, 灭那颗: off0 == null ? null : ms(off0), 开始淡: f((e) => e.row && e.rowA < 0.97, z + 30), 看不见: f((e) => !e.row || e.rowA < 0.02, z + 3), 拆掉: E[E.length - 1].row ? '量到头还在' : ms(rows[rows.length - 1] + 1) } : '没有',
    大心: h.length ? { 起飞: ms(h[0]), 从: mid(E[h[0]].heart), 飞到: ms(still), 到: still < 0 ? null : mid(E[still].heart), 碎完: ms(h[h.length - 1] + 1), 碎完没有: E[E.length - 1].heart ? '没有' : '碎完了' } : '没有',
    抖: off.length ? { 起: ms(off[0]), 停: ms(off[off.length - 1] + 1), 最左: r1(Math.min(...sh.filter(Boolean).map((d) => d[0]))), 最右: r1(Math.max(...sh.filter(Boolean).map((d) => d[0]))) } : '不抖',
    题面: low < 0.97 ? { 开始暗: f((e) => e.q && e.q[2] < 0.97, z), 最暗: Math.round(low * 1000) / 1000, 开始亮: f((e) => e.q && e.q[2] > low + 0.01, lowAt), 全亮: f((e) => e.q && e.q[2] > 0.97, lowAt) } : '不暗',
    气泡: bubs.length ? { 出来: ms(bubs[0]), 没: E[E.length - 1].bub ? '量到头还在' : ms(bubs[bubs.length - 1] + 1), 在: E[bubs[Math.min(20, bubs.length - 1)]].bub, 和大心叠: Math.max(...bubs.map((i) => cut(E[i].bub, E[i].heart))), 和心排叠: Math.max(...bubs.map((i) => (E[i].row ? cut(E[i].bub, [E[i].row[0][0] - 9, E[i].row[0][1] - 9, E[i].row[4][0] + 9, E[i].row[4][1] + 9]) : 0))), 和题面叠: Math.max(...bubs.map((i) => cut(E[i].bub, E[i].said))), 出屏: Math.max(...bubs.map((i) => Math.max(0, -E[i].bub[0], E[i].bub[2] - 390, -E[i].bub[1], E[i].bub[3] - 844))) } : '没有',
    题里那句: (() => { const i = E.findIndex((e, j) => j >= z && e.said); return i < 0 ? '没有' : { 出来: ms(i), 在: E[Math.min(E.length - 1, i + 20)].said }; })(),
  };
}
function tell(P, H) {
  const p = look1(P), h = look1(H), A = P.eyes.slice(P.z), B = H.eyes.slice(H.z), d = (E, S) => E.map((e) => (e.q ? [e.q[0] - S.eyes[S.z - 1].q[0], e.q[1] - S.eyes[S.z - 1].q[1]] : [0, 0])), a = d(A, P), b = d(B, H); let far = 0; for (let i = 0; i < 24; i++) far = Math.max(far, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]));
  return { p, h, 抖最多差: Math.round(far * 10) / 10, 抖逐帧: Array.from({ length: 20 }, (_, i) => `${Math.round(i * F)}:${a[i][0].toFixed(1)}/${b[i][0].toFixed(1)}`).join(' ') };
}

(async () => {
  const text = make('pages/playrun/components/run-stage', '../../../', 'cmp-run/cmp.js'); if (!fs.existsSync(GEN) || fs.readFileSync(GEN, 'utf8') !== text) { fs.writeFileSync(GEN + process.pid, text); fs.renameSync(GEN + process.pid, GEN); }
  const r = await both(Object.assign({ kind, state: { proto: state.proto[kind], shell: state.shell[kind] }, walk, kit: KIT[kind], page: path.join(__dirname, 'page'), host: HOST, hp: HP, late: LATE, reduced: REDUCED, peek: kind === 'order' ? { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } } : null }, A));
  await r.close(); if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
  const name = [kind, A.look, HOST === 'stage' ? '' : '动效全开', REDUCED ? '减弱动态' : '', HP === 5 ? '' : `答错前${HP}颗心`, LATE ? `晚${LATE}毫秒` : ''].filter(Boolean).join('-'), z = r.H.eyes[r.H.z].t, T = tell(r.P, r.H); T.名 = name; T.事 = (r.H.ev || []).map((e) => `${Math.round(e[1] - z)} ${e[0]}`);
  console.log(await strip(r.P, r.H, path.join(OUT, `${name}.jpg`))); if (A.raw) { fs.mkdirSync(A.raw, { recursive: true }); fs.writeFileSync(path.join(A.raw, `${name}.json`), JSON.stringify(Object.assign({ eyes: { p: r.P.eyes.slice(r.P.z - 2), h: r.H.eyes.slice(r.H.z - 2) } }, T))); [['p', r.P], ['h', r.H]].forEach(([k, S]) => Object.keys(S.pics).forEach((m) => fs.writeFileSync(path.join(A.raw, `${name}-${m}-${k}.png`), S.pics[m]))); }
  Object.keys(T.p).forEach((k) => console.log(`  ${k}\n    网页 ${JSON.stringify(T.p[k])}\n    小程序 ${JSON.stringify(T.h[k])}`)); console.log(`  抖最多差 ${T.抖最多差}：${T.抖逐帧}\n  run-stage：${T.事.join('；')}`);
})().catch((e) => { console.error(e); process.exit(1); });
