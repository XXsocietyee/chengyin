#!/usr/bin/env node
'use strict';
// 排序判错的三种手法：左网页右小程序，每种拍「判错」「错 0.5 秒」「错 1 秒」「错 2 秒」。
//   node tests/playrun/cmp-order/wrong.js paper [--gate 目录] [--ways 到底,过缝,晚到] [--json 文件：逐帧的数]
//   到底：手一直按着捋到底，1.5 秒。过缝：工具过了第一条错的缝再六帧，松手。晚到：结果晚 0.55 秒，没回来就松手。
// 小程序三种都从裂开那一帧数；网页到底从走过底边（掉心）那一帧数，另两种网页松手不判，从松手数。
// 图名不带手法的就是「到底」。「到底」另拍一张「到底后1秒」：两边都从工具走过底边那一帧数，看捋到底以后一不一样。
// 每一帧记：工具高、裂了哪几条缝、feel wrong、抖屏、掉没掉心、每条上的字显了多少。
// 字显了多少：条上那块画布，一行一行比字的笔画里和笔画外差多少，再平均；笔画用网页那边的字形，两边同一份。到过最大值的两成算「显出来」。
const fs = require('fs'), path = require('path');
const { both, gate, args, F } = require('../cmp-sorting/lib.js');
const opt = (k) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv.splice(i, 2)[1]; };
const WAYS = (opt('--ways') || '到底,过缝,晚到').split(','), JSONF = opt('--json');
const A = args(path.join(__dirname, 'gate')), LATE = 550, dir = path.resolve(A.gate || path.join(__dirname, 'gate'));
const pick = '(g, m) => ({ ph: g.ph, 工具: [g.tool.x, g.tool.y], 捋到: g.front, 裂: Object.keys(g.fault).join(), 裂时: Object.values(g.fault), 到底: !!g.over, 交了: !!g.sent, 板: [g.top, g.h, m] })';
const state = {
  proto: `(() => { const X = JN.X(), G = X && X.ph === 'play' && JN._od.G(); return G ? (${pick})(G, G.n) : { ph: 'enter' }; })()`,
  shell: `(() => { const k = SHOT.live.kid(), q = k && k.game; return q ? (${pick})(Object.assign({}, q.model.g, { top: q.layout.top, h: q.layout.h }), q.model.g.n) : { ph: 'enter' }; })()`,
};
const SHOTS = [['判错', 1], ['错 0.5 秒', 30], ['错 1 秒', 61], ['错 2 秒', 121]];
// 装在页面里：走每一帧以后记一行
const PROBE = ([st, isP, glyph]) => {
  const ims = isP ? null : (window.IMS || []), M = glyph.m.map((b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));
  const ink = (c, w, h, m) => {   // 一行一行比，行里笔画内减笔画外；只捋了半条的时候，整条一起比会把痕迹当成字
    const d = c.getImageData(0, 0, w, h).data, sum = [0, 0, 0, 0]; let rows = 0;
    for (let y = 0; y < h; y += 3) { const a = [0, 0, 0, 0], b = [0, 0, 0, 0]; let p = 0, q = 0; for (let x = Math.round(w * 0.15); x < w * 0.92; x += 2) { const i = y * w + x, o = i * 4, t = m[i] > 150 ? a : m[i] < 20 ? b : null; if (!t) continue; if (t === a) p += 1; else q += 1; const al = d[o + 3] / 255; t[0] += d[o] * al; t[1] += d[o + 1] * al; t[2] += d[o + 2] * al; t[3] += d[o + 3]; } if (p < 4 || q < 4) continue; rows += 1; for (let k = 0; k < 4; k += 1) sum[k] += a[k] / p - b[k] / q; }
    return rows ? Math.hypot(...sum) / rows : 0;
  };
  const inks = () => (isP ? JN._od.G().s.slice().sort((x, y) => x.i - y.i).map((s, i) => ink(s.rc, s.rw, s.rh, M[i])) : ims.map(([c, w, h]) => M.map((m) => (w * h === m.length ? ink(c, w, h, m) : 0))));
  window.EV = []; window.LOG = [];
  if (!isP) { const s = SHOT.live.s, f0 = s.fireFeel, a0 = s._sting; s.fireFeel = function (n) { if (n === 'wrong') EV.push(['wrong', SHOT.clock.now(), LOG.length]); return f0.apply(this, arguments); }; s._sting = function () { if (this._pain) EV.push(['抖', SHOT.clock.now(), LOG.length]); return a0.apply(this, arguments); }; }
  const p = window.SEEN; window.SEEN = () => { p(); const s = (0, eval)(st), q = TRACE[TRACE.length - 1], z = TRACE[0]; LOG.push({ y: s.工具 ? s.工具[1] : 0, 裂: s.裂 || '', 裂时: s.裂时, 抖: !!z && Math.abs(q[0] - z[0]) + Math.abs(q[1] - z[1]) > 0.05, 捋到: s.捋到, 到底: s.到底, 心: isP ? null : SHOT.live.st.run.stat.hp, 字: s.工具 ? inks() : [] }); };
};
const walk = (way, box) => async (S) => {
  // 小程序的条没有露出来，从它们往画布上写像素那一步认
  if (!S.isP) await S.page.evaluate(() => { window.IMS = []; const p = CanvasRenderingContext2D.prototype, f = p.putImageData; p.putImageData = function (im, ...x) { if (x.length > 2 && !IMS.some((q) => q[0] === this)) IMS.push([this, im.width, im.height]); return f.call(this, im, ...x); }; });
  await S.until((s) => s.ph === 'play', '能动');
  if (S.isP) box.give(await S.page.evaluate(() => { const s = JN._od.G().s.slice().sort((a, b) => a.i - b.i), b64 = (m) => { const u = Uint8Array.from(m, (v) => Math.max(0, Math.min(255, v * 255))); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); }; return { m: s.map((x) => b64(x.M)) }; }));
  const glyph = await box.got;
  await S.go(1000); await S.calm(); await S.page.evaluate(PROBE, [S.isP ? state.proto : state.shell, S.isP, glyph]);
  const s = await S.st(), x = s.工具[0], y0 = s.工具[1] - 8, [top, h, n] = s.板, seam = top + h, last = () => S.page.evaluate(() => { const q = Object.assign({}, LOG[LOG.length - 1]); delete q.字; return q; });
  const [end, ms] = way === '到底' ? [top + h * n + 38, 1500] : way === '过缝' ? [seam + h * 0.45, 700] : [seam + h * 0.45, 420];
  const at = (u) => { const v = Math.min(1, u), k = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2; return [x, y0 + (end - y0) * k]; }, N = Math.round(ms / F);
  await S.hand('down', [x, y0]);
  let zero = -1, bottom = -1, let1 = -1, past = 0, up = false;
  for (let i = 1; i <= 420; i += 1) {
    await S.go(F); const q = await last();
    if (zero < 0 && (S.isP ? way === '到底' && q.到底 : q.裂)) { zero = i; S.zero(); }
    if (bottom < 0 && q.到底) bottom = i;
    if (zero >= 0) for (const [t, k] of SHOTS) if (i - zero === k) await S.snap(t);
    if (way === '到底' && bottom > 0 && i - bottom === 61) await S.snap('到底后 1 秒');
    if (!up) {
      if (i <= N) await S.hand('move', at(i / N));
      if (way === '过缝' && q.捋到 > seam + 1) past += 1;
      if (way === '过缝' ? past > 6 : way === '晚到' && i === N + 4) { await S.hand('up', at(1)); up = true; let1 = i; if (S.isP) { zero = i; S.zero(); } }
    }
    if (zero >= 0 && i - zero >= 121 && (S.isP && way !== '到底' ? i - zero > 200 : bottom > 0 && i - bottom > 75)) break;
  }
  if (!up) await S.hand('up', at(1));
  Object.assign(S, { zero0: zero, bottom, let1, rows: await S.page.evaluate(() => LOG), ev: await S.page.evaluate(() => EV) });
};
const T0 = (i) => (i < 0 ? '没有' : Math.round(i * F));
function tell(S) {
  const L = S.rows, ks = [...new Set(L.flatMap((q) => (q.裂 ? q.裂.split(',') : [])))], first = (f) => { const i = L.findIndex(f); return i < 0 ? -1 : i + 1; };   // 第 1 行是按下以后第一帧
  const crack = Object.fromEntries(ks.map((k) => [k, first((q) => q.裂.split(',').includes(k))])), z = S.zero0; let back = 0, jump = 0; const until = S.bottom > 0 ? S.bottom : L.length; for (let i = 1; i < until; i += 1) { back = Math.max(back, L[i - 1].y - L[i].y); jump = Math.max(jump, L[i].y - L[i - 1].y); }
  // 小程序的画布对到哪一条：和谁的字形最像
  const cols = L[0].字.length || L[L.length - 1].字.length, one = S.isP ? [0, 1, 2, 3].map((i) => L.map((q) => q.字[i] || 0)) : [0, 1, 2, 3].map((i) => { let best = null, top = -1; for (let c = 0; c < L[L.length - 1].字.length; c += 1) { const row = L.map((q) => (q.字[c] ? q.字[c][i] : 0)), v = Math.max(...L.map((q) => (q.字[c] ? q.字[c][i] - Math.max(...q.字[c].filter((_, j) => j !== i)) : 0))); if (v > top) { top = v; best = row; } } return best || L.map(() => 0); });
  const shown = one.map((r) => { const m = Math.max(...r); return m < 4 ? -1 : r.findIndex((v) => v >= m * 0.2) + 1; }), full = one.map((r) => { const m = Math.max(...r); return m < 4 ? -1 : r.findIndex((v) => v >= m * 0.8) + 1; });
  const ev = (n) => { const e = S.ev.find((q) => q[0] === n); return e ? { 帧: e[2] + 1, 钟: e[1] } : null; }, times = L.map((q) => q.裂时 || []).filter((q) => q.length).pop() || [];
  return { 边: S.isP ? '网页' : '小程序', 裂帧ms: Object.fromEntries(Object.entries(crack).map(([k, i]) => [k, T0(i)])), 裂的钟: times, wrong: ev('wrong'), 抖叫: ev('抖'), 抖动看见ms: T0(first((q) => q.抖)), 心少ms: S.isP ? null : T0(first((q) => q.心 < L[0].心)), 零ms: T0(z), 到底ms: T0(S.bottom), 松手ms: T0(S.let1), 往回px: +back.toFixed(2), 一帧最多往下px: +jump.toFixed(1), 工具: { 裂前: L[z - 2] && +L[z - 2].y.toFixed(1), 裂时: +L[z - 1].y.toFixed(1), 半秒: L[z + 29] && +L[z + 29].y.toFixed(1), 一秒: L[z + 60] && +L[z + 60].y.toFixed(1), 两秒: L[z + 120] && +L[z + 120].y.toFixed(1) }, 到底后: S.bottom > 0 ? [0, 30, 60].map((k) => L[S.bottom - 1 + k] && +L[S.bottom - 1 + k].y.toFixed(1)) : null, 字显ms: shown.map(T0), 字八成ms: full.map(T0), 画布: cols };
}
(async () => {
  const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'], kit = { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } }, all = {};
  let bad = 0;
  for (const way of WAYS) {
    const box = {}; box.got = new Promise((ok) => { box.give = ok; });
    const r = await both(Object.assign({ kind: 'order', state, walk: walk(way, box), kit, late: way === '晚到' ? LATE : 0, peek: { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } } }, A)); await r.close();
    if (r.bad.length) { console.error(way, r.bad.map((e) => e.stack).join('\n')); bad = 1; continue; }
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'od-')), pics = { 判错: '判错', '错0.5秒': '错 0.5 秒', 错1秒: '错 1 秒', 错2秒: '错 2 秒' }; if (way === '到底') pics.到底后1秒 = '到底后 1 秒';
    console.log((await gate(r.P, r.H, pics, tmp, 'x')).replace(/^x/gm, `${A.look} ${way} x`)); fs.mkdirSync(dir, { recursive: true });
    fs.readdirSync(tmp).forEach((f) => { const n = f.slice(4, -4); fs.copyFileSync(path.join(tmp, f), path.join(dir, n === '到底后1秒' ? `${A.look}-4-到底后1秒.jpg` : `${A.look}-${n === '判错' ? 3 : 4}-${n}${way === '到底' ? '' : '-' + way}.jpg`)); }); fs.rmSync(tmp, { recursive: true });
    all[way] = [tell(r.P), tell(r.H)]; console.log(all[way].map((q) => `${A.look} ${way} ${JSON.stringify(q)}`).join('\n')); if (JSONF) all[way + '逐帧'] = [r.P.rows, r.H.rows]; if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n'));
  }
  if (JSONF) fs.writeFileSync(JSONF, JSON.stringify(all));
  process.exit(bad);
})().catch((e) => { console.error(e); process.exit(1); });
