#!/usr/bin/env node
'use strict';
// 第 84 条的等图：每张 3 秒、7 秒、先后到、有一张取不到。等的时候每一格都有底、慢慢明暗；到一张出一张；到齐了能动手；整题不空。
//   node tests/playrun/q-hold/load.js；XCX=旧代码 看改以前会不会红；--strip 出图目录
const fs = require('fs'), path = require('path'), { desk, launch, png, strip, LOOKS } = require('./desk.js');
const CASES = [['进题前就到', [0, 0, 0, 0], {}], ['每张 3 秒', [3000, 3000, 3000, 3000], {}], ['每张 7 秒', [7000, 7000, 7000, 7000], {}], ['先后到', [2000, 3500, 5000, 6500], {}], ['有一张取不到', [2000, 3500, 5000, 6500], { 1: true }]];
/** 每一格现在多亮、有多花（一片平的是占位，有画的花） */
async function cells(p) {
  const S = await p.evaluate(() => { const k = SHOT.live.kid(), m = k && k.r && k.r.m; return m ? { ph: m.g.ph, inn: m.g.inn, R: m.g.R.map((r) => [r.x - r.w * 0.8, r.y + k.top - r.h * 0.8, r.w * 1.6, r.h * 1.6]) } : null; });
  const buf = await p.snap(), im = png(buf); if (!S) return { buf, ph: '', C: [] };
  const bg = im.o[(im.h - 4) * im.w * im.n + 4 * im.n];
  S.C = S.R.map(([x, y, w, h]) => { const v = []; for (let j = 0; j < 24; j += 1) for (let i = 0; i < 24; i += 1) v.push(im.o[(Math.round(y + h * j / 23) * im.w + Math.round(x + w * i / 23)) * im.n]); const m = v.reduce((a, b) => a + b, 0) / v.length; return { on: v.reduce((a, b) => a + Math.abs(b - bg), 0) / v.length, m }; });
  return Object.assign(S, { buf });
}
async function one(b, look, [name, ms, bad]) {
  const p = await desk(b, { look, net: { ms, bad } }), out = [], L = [], end = Math.max(...ms) + 1500;
  let born = 0; for (let t = 0; t < 900 && !born; t += 48) { await p.go(48, 48); born = await p.evaluate(() => { const k = SHOT.live.kid(); return k && k.r ? SHOT.t : 0; }); } if (!born) { await p.go(1500, 48); born = await p.evaluate(() => SHOT.t); }
  await p.go(name === '进题前就到' ? 700 : 900, 48); let t = await p.evaluate(() => SHOT.t);
  for (; t < born + end; t += 500) { const c = await cells(p); c.t = Math.round(t - born); L.push(c); await p.go(500, 50); }
  const at = (c) => ms.map((m) => c.t > m + 700);
  if (name === '进题前就到') { if (L[0].ph !== 'play' || L[0].C.some((c) => c.on < 6)) out.push('图早到了，进题 0.7 秒还没画出来'); }
  L.forEach((c) => { c.C.forEach((x, i) => { if (x.on < 6) out.push(`${c.t} 毫秒第 ${i + 1} 格是空的`); }); });
  const wait = L.filter((c) => c.ph === 'load'); if (ms[3] > 2000) { const v = wait.map((c) => c.C[3].m); if (Math.max(...v) - Math.min(...v) < 4) out.push('等的时候没有明暗'); }
  const one = await p.evaluate(() => NET.most), seen = wait.filter((c) => at(c)[0] && !at(c)[3]); if (/先后|取不到/.test(name)) { if (!seen.length) out.push('台子没搭好'); else { const h = await p.evaluate(() => { const g = SHOT.live.kid().r.m.g; return g.ph; }); if (h !== 'play') out.push('到齐了还不能动手'); } }
  if (one > 4) out.push('同时取多了');
  if (p.errs.length) out.push(p.errs[0]); await p.close(); return { out, L, seen };
}
/** 到一张出一张：等的时候，到了的那格和没到的那格花的程度差很多 */
function split(c) { const im = png(c.buf), rough = ([x, y, w, h]) => { let s = 0, n = 0, last = null; for (let j = 0; j < 40; j += 1) for (let i = 0; i < 40; i += 1) { const v = im.o[(Math.round(y + h * j / 39) * im.w + Math.round(x + w * i / 39)) * im.n]; if (i) { s += Math.abs(v - last); n += 1; } last = v; } return s / n; }; return c.R.map(rough); }
(async () => {
  const S = process.argv.indexOf('--strip'), dir = S > 0 && process.argv[S + 1], jobs = [].concat(...CASES.map((c, i) => (dir ? (i === 4 ? LOOKS : []) : c[0] === '先后到' ? LOOKS : [LOOKS[i % 4]]).map((l) => [l, c]))); let no = 0; const rows = [];
  await Promise.all([0, 1, 2, 3].map(async () => { const b = await launch(); for (let j = jobs.shift(); j; j = jobs.shift()) { const r = await one(b, j[0], j[1]); if (/先后|取不到/.test(j[1][0]) && r.seen.length) { const [a, , , d] = split(r.seen[0]); if (!(Math.abs(a / d - 1) > 0.2)) r.out.push(`到了的那张没先出来（${a.toFixed(1)} 比 ${d.toFixed(1)}）`); } if (r.out.length) no += 1; console.log(r.out.length ? `✗ ${j[1][0]} ${j[0]}：${r.out.slice(0, 3).join('；')}` : `✓ ${j[1][0]} ${j[0]}`); if (dir) rows.push([`${j[0]} · 四张在 2、3.5、5、6.5 秒到，第二张取不到`, r.L.map((x) => [`${x.t}`, x.buf])]); } await b.close(); }));
  if (dir) { fs.mkdirSync(dir, { recursive: true }); const b = await launch(); rows.sort((x, y) => LOOKS.indexOf(x[0].split(' ')[0]) - LOOKS.indexOf(y[0].split(' ')[0])); console.log(await strip(b, rows, path.join(dir, '等图.jpg'), 100), 'KB'); await b.close(); }
  console.log(no ? `错 ${no}` : '全过'); process.exitCode = no ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
