#!/usr/bin/env node
'use strict';
// 选图圈的接头和原型一样：node tests/playrun/cmp-image/joint.test.js [另一份 chengyinhub-xcx]（要浏览器，十几秒）
// 起点和终点接上的地方，G（走到圈的哪里）从 1 跳回 0。同一道圈画两遍：产品的场（两个像素一格），和原型的场（一个像素一格、直接取样），
// 比缝那一条（两倍屏 16×56 个点）：差得多的点（亮度差 24 以上）不许多。没合上的圈里没有这一跳，补不补都要一个点不差。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], dir = process.argv[2];
const code = () => { const f = path.join(__dirname, 'ring-page.js'); if (!dir) return bundle(f, 'RING'); const to = path.join(path.resolve(dir), 'tests/playrun/cmp-image/ring-page-joint.js'); fs.copyFileSync(f, to); try { return bundle(to, 'RING'); } finally { fs.unlinkSync(to); } };
const G0 = 'float GP(vec2 q,vec2 f){return f.y;}', bare = (js) => js.replace(/float GP\(vec2 q,vec2 f\)\{.*\}(?=\n)/, G0);
const SEE = [['cyber', 'win', 1.2], ['cyber', 'win', 3], ['cyber', 'wrong', 0.4], ['survival', 'win', 0.05], ['paper', 'win', 0.2], ['stardust', 'wait', 0.7], ['paper', 'wait', 0.7], ['cyber', 'multi', 0.7], ['paper', 'multi', 0.2]];

(async () => {
  const js = code(), web = bare(js).replace(/float SR\(vec2 q,float r\)\{.*\}(?=\n)/, 'float SR(vec2 q,float r){return (1.-r)*56.-8.+TH;}'), b = await chromium.launch({ args: GL });
  const [M, P, N] = await Promise.all([js, web, bare(js)].map(async (c) => { const p = await b.newPage(); await p.setContent('<body></body>'); await p.addScriptTag({ content: c }); return p; }));
  const far = (x, y, d) => x.out.filter((v, i) => Math.abs(v - y.out[i]) > d).length; let bad = 0;
  for (const [l, k, s] of SEE) {
    const [m, w, n] = await Promise.all([[M, false], [P, true], [N, false]].map(([p, f]) => p.evaluate(([a, c, d, e]) => RING.joint(a, c, d, e), [l, f, k, s]))), a = far(m, w, 24), c = far(n, w, 24), ok = a <= 6; if (!ok) bad += 1;
    console.log(ok ? '过' : '没过', l, k, `${s} 秒：和原型差得多的点 ${a}，不补是 ${c}`);
  }
  for (const l of ['paper', 'cyber']) { const [m, n] = await Promise.all([M, N].map((p) => p.evaluate((x) => RING.joint(x, false, 'gap', 1.5), l))); const d = far(m, n, 0); if (d || m.ph !== 'off') bad += 1; console.log(d || m.ph !== 'off' ? '没过' : '过', l, '没合上的口子', m.ph, `变了的点 ${d}`); }
  await b.close(); assert.equal(bad, 0, `${bad} 处接头和原型不一样`); console.log('全过');
})().catch((e) => { console.error(e); process.exit(1); });
