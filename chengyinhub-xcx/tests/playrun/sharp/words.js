#!/usr/bin/env node
'use strict';
// 停稳以后换成系统的字，换之前和换之后叠着比：node tests/playrun/sharp/words.js [放图的目录]
// 每套外观一行：盖了几句、字最多错开几像素（屏幕像素，3 倍屏）、字心的颜色差多少。
const fs = require('fs'), path = require('path'), { LOOKS, launch, open } = require('./open.js');
const OUT = process.argv[2] || '';
/* 在页面里比：同一块里两张图各自字的重量落在哪一列、哪一行，错开多少就是差多少 */
const COMPARE = async ([a, b, L, k]) => {
  const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x; };
  const A = await px(a), B = await px(b), out = [];
  L.forEach((r) => {
    const x = Math.round(r.x * k), y = Math.round(r.y * k), w = Math.round(r.w * k), h = Math.round(r.h * k), p = A.getImageData(x, y, w, h).data, q = B.getImageData(x, y, w, h).data, g = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
    const med = (d) => { const v = []; for (let i = 0; i < d.length; i += 4) v.push(g(d, i)); return v.sort((m, n) => m - n)[v.length >> 1]; }, bp = med(p), bq = med(q);
    // 在正负 3 像素里每次挪 0.25，看挪多少两张最像
    const P = new Float32Array(w * h), Q = new Float32Array(w * h); for (let i = 0; i < w * h; i += 1) { P[i] = Math.abs(g(p, i * 4) - bp); Q[i] = Math.abs(g(q, i * 4) - bq); }
    const at = (d, u, v) => { const x0 = Math.floor(u), y0 = Math.floor(v), s = u - x0, t = v - y0, f = (m, n) => (m < 0 || n < 0 || m >= w || n >= h ? 0 : d[n * w + m]); return (f(x0, y0) * (1 - s) + f(x0 + 1, y0) * s) * (1 - t) + (f(x0, y0 + 1) * (1 - s) + f(x0 + 1, y0 + 1) * s) * t; };
    let best = null; const go = (cx, cy, step, far) => { for (let dy = -far; dy <= far; dy += 1) for (let dx = -far; dx <= far; dx += 1) { const X = cx + dx * step, Y = cy + dy * step; let e = 0; for (let n = 4; n < h - 4; n += 1) for (let m = 4; m < w - 4; m += 2) { const z = at(P, m + X, n + Y) - Q[n * w + m]; e += z * z; } if (!best || e < best[0]) best = [e, X, Y]; } }; go(0, 0, 1, 3); go(best[1], best[2], 0.25, 3);
    const top = P.reduce((m, v) => Math.max(m, v), 0), core = [[0, 0, 0], [0, 0, 0]]; let n = 0; for (let i = 0; i < w * h; i += 1) if (P[i] > top * 0.8 && Q[i] > top * 0.7) { n += 1; for (let c = 0; c < 3; c += 1) { core[0][c] += p[i * 4 + c]; core[1][c] += q[i * 4 + c]; } }
    out.push({ t: r.t, dx: best[1], dy: best[2], a: core[0].map((v) => Math.round(v / n)), b: core[1].map((v) => Math.round(v / n)) });
  });
  return out;
};
async function pair(b, kind, look, o) {
  const S = await open(b, Object.assign({ kind, look }, o)); await S.rest(); const dot = S.name === 'choice-dot';
  if (dot) for (let i = 0; i < 25 && !(await S.ask(() => SHOT.live.kid().selectComponent('#words').has())); i += 1) await S.go(200);   // 圆形句号的示范多演一遍
  const read = () => S.ask(() => { const w = SHOT.live.kid().selectComponent('#words'), q = document.querySelectorAll('.qw.is-on .qw__line'), o0 = document.querySelector('#phone').getBoundingClientRect(); return w && w.has() ? [...q].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.left - o0.left, y: r.top - o0.top, w: r.width, h: r.height }; }) : []; });
  const L = await read(), after = await S.pic();
  await S.ask(() => document.querySelectorAll('.qw').forEach((e) => { e.style.display = 'none'; })); const bare = await S.pic(); await S.ask(() => document.querySelectorAll('.qw').forEach((e) => { e.style.display = ''; }));
  if (!L.length) { await S.page.close(); return { S, L, after }; }
  await S.ask(() => { const k = SHOT.live.kid(); const w = k.selectComponent('#words'); w.lift(); w.put = () => {}; if (k.scene) { k.scene.g.moving = true; k.scene.cancel(); } }); if (!dot) await S.kick(); await S.go(80);
  const before = await S.pic(), rows = await S.page.evaluate(COMPARE, [before.toString('base64'), after.toString('base64'), L, S.dpr]); await S.page.close();
  return { S, L, before, after, bare, rows };
}
module.exports = { pair, COMPARE };
if (require.main === module) (async () => {
  const jobs = ['choice', 'order', 'match', 'sorting'].flatMap((k) => LOOKS.map((l) => [k, l])), say = {}; let bad = 0;
  await Promise.all([0, 1, 2].map(async () => { const b = await launch(); for (let j; (j = jobs.shift());) { const [k, l] = j, r = await pair(b, k, l, { pal: process.env.PAL || 'default' }); if (OUT && r.before) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${k}-${l}-画布.png`), r.before); fs.writeFileSync(path.join(OUT, `${k}-${l}-页面.png`), r.after); }
    if (!r.rows) { say[`${k} ${l}`] = '留在画布里'; continue; } const far = Math.max(...r.rows.map((x) => Math.max(Math.abs(x.dx), Math.abs(x.dy)))), col = Math.max(...r.rows.map((x) => Math.max(...x.a.map((v, i) => Math.abs(v - x.b[i]))))); if (far > 0.5 || col > 12) bad += 1; say[`${k} ${l}`] = `盖 ${r.rows.length} 句，最多错开 ${far} 像素，颜色最多差 ${col}/255` + (process.env.MORE ? ' ' + JSON.stringify(r.rows) : ''); } await b.close(); }));
  Object.keys(say).sort().forEach((k) => console.log(k, say[k])); process.exitCode = bad ? 1 : 0;
})();
