#!/usr/bin/env node
'use strict';
// 七种题 × 四套外观，开场和答对各一对：左网页右小程序，390×844。
//   git worktree add ../../web origin/finale/web-final
//   node tests/playrun/q-face/pair.js <题> <外观> --proto ../../web --out 目录        一对两刻，存 <题>-<外观>.jpg
//   加 --size 390x867|407x904|320x693：只拍小程序，状态栏和胶囊照安卓摆，底下没有安全区（网页只有 390×844 一种）
//   两种都把每样东西在哪、什么颜色打成一行 JSON，--log 文件 接着写
const fs = require('fs'), path = require('path');
const { both, sheet, args } = require('../cmp-sorting/lib.js'), { ROUTE, GEO, PUT } = require('../m5-0/walk.js');
const V = process.argv, cut = (k, d) => { const i = V.indexOf(k); return i < 0 ? d : V.splice(i, 2)[1]; }, size = cut('--size', ''), log = cut('--log', ''), kind = V.splice(2, 1)[0], A = args('/tmp/q-face');
const BOX = { '390x867': { W: 390, H: 867, bar: 34, top: 40, safe: 0 }, '407x904': { W: 407, H: 904, bar: 36, top: 42, safe: 0 }, '320x693': { W: 320, H: 693, bar: 24, top: 28, safe: 0 } };
const state = { proto: "(() => { const X = JN.X(); return { ph: X ? X.ph : 'shut' }; })()", shell: "({ ph: SHOT.live.s._m.view().ph })" };
const L = ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍'], Q = ['收音机', '台灯', '邮票', '录音带'], ORD = [2, 0, 3, 1], id = (p, a, o) => o.map((i) => ({ id: p + (i + 1), label: a[i] }));
const MATCH = { proto: () => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.match.G(); return G && { H: G.H, y: G.top + G.oy, k: G.sc, S: G.S.map((s) => ({ i: s.i, slot: s.slot })), ox: G.ox }; }, shell: () => { const k = SHOT.live.kid(), R = k && k.r, G = R && R.m.g; if (!G) return null; const c = document.querySelector('.qm__cv').getBoundingClientRect(), z = c.width / document.querySelector('.qm__cv').offsetWidth; return { H: G.H, y: c.top + R.y * z, k: z, S: G.S.map((s) => ({ i: Number(k.data.data.right[s.i].id.slice(1)) - 1, slot: s.slot })), ox: G.ox }; } };
// 答案的上沿、下沿：题组件自己排出来的
const EDGE = {
  choice: (g) => [g.rows[0].y0, g.rows[g.rows.length - 1].y0 + g.rows[g.rows.length - 1].H], order: (g) => [g.top, g.top + g.h * g.n], sorting: (g) => [g.rows[0].y0, g.rows[g.rows.length - 1].y1], 'choice-dot': (g) => [g.C - g.RH, g.C + g.RH],
  image: (g) => [Math.min(...g.R.map((r) => r.y - r.h)), Math.max(...g.R.map((r) => r.y + r.h))], story: (g) => [g.lines[0].y, g.lines[g.lines.length - 1].y + g.lh], spell: (g) => [g.cells[0].y, g.cells[0].y + g.cells[0].h], match: (g) => [g.y, g.y + g.H * g.k * 4],
};
async function walk(S) {
  const me = S.isP ? 'proto' : 'shell', W = size && !S.isP ? BOX[size].W : 390, geo = async () => { for (let i = 0; i < 260; i++) { const g = await S.page.evaluate(kind === 'match' ? MATCH[me] : GEO[me][kind]); if (g) return g; await S.go(66); } throw new Error(`${me} 等不到能动`); };
  const g0 = await geo(); S.zero(); await S.at(700, '开场'); S.log.开场.答案 = EDGE[kind](g0).map((v) => Math.round(v * (kind === 'choice-dot' ? W / 390 : 1) * 10) / 10);
  if (kind === 'story') { const pay = () => S.page.evaluate(() => { PAY(true); window.PAY = () => {}; }); await pay(); }   // 剧情一笔一笔画在离屏的贴图上，跳过的帧补不回来：从这里起每帧都画
  if (kind === 'match') {
    await S.go(3300);   // 等示范演完再上手
    for (let k = 0; k < 4; k++) { const g = await geo(), s = g.S.find((x) => x.i === k), px = (x, y) => [(x + g.ox - W / 2) * g.k + W / 2, y * g.k + g.y], y0 = (s.slot + 0.5) * g.H, y1 = (k + 0.5) * g.H, r = W - 90, to = W - 128; const up = await S.drag(Math.abs(y0 - y1) < 1 ? [px(r, y1), px(to, y1)] : [px(r, y0), px(r, y1), px(to, y1)], 660, {}, true); await S.go(500); await up(); await S.go(700); }   // 按住等它咬上再松
  } else {
    const I = { choice: 2, 'choice-dot': 0, order: 1, spell: ['渡', '口'], sorting: null, story: 0, image: 2 }[kind];
    if (kind === 'spell') { await S.page.evaluate(PUT[me], I); await S.go(600); }
    const R = ROUTE[kind](await geo(), I), z = kind === 'choice-dot' ? W / 390 : 1;
    for (let k = 0; k < R.length; k++) { if (k && R[k][2]) await S.go(R[k][2]); await S.drag(R[k][0].map(([x, y]) => [x * z, y * z]), R[k][1]); if (k < R.length - 1) await S.go(240); }
  }
  await S.until((s) => s.ph === 'read', '读回复', 20000); await S.at(4000, '答对');
}
(async () => {
  const o = { kind, state, walk, still: true };
  if (kind === 'match') Object.assign(o, { ord: ORD, kit: { kit: { left: id('l', L, [0, 1, 2, 3]), right: id('r', Q, ORD) } } });
  if (size) Object.assign(o, { size: BOX[size], alone: {} });
  const r = await both(Object.assign({}, o, A)); await r.close(); const file = path.join(A.out, `${kind}-${A.look}${size ? '-' + size : ''}.jpg`);
  if (r.H && r.H.pics.开场) { fs.mkdirSync(A.out, { recursive: true }); if (size) Object.entries(r.H.pics).forEach(([t, b]) => fs.writeFileSync(file.replace('.jpg', `-${t}.png`), b)); else await sheet(r.P, r.H, ['开场', '答对'], file, { w: 390, cols: 2, max: 300 }); }
  const row = JSON.stringify({ kind, look: A.look, size: size || '390x844', web: r.P && r.P.log, mp: r.H && r.H.log, bad: r.bad.map((e) => e.message), errs: [...new Set(r.errs)] }); if (log) fs.appendFileSync(log, row + '\n'); console.log(row.slice(0, 1500)); process.exit(r.bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
