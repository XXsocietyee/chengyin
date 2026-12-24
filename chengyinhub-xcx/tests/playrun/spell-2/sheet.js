#!/usr/bin/env node
'use strict';
// 把 side.js 的原图拼成一张：每个时刻左网页右小程序（只有小程序的就一格）。不超过 200 KB。
//   node tests/playrun/spell-2/sheet.js 出.jpg <原图目录…> [--cols 4]
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const A = process.argv.slice(2), k = A.indexOf('--cols'), COLS = k < 0 ? 4 : Number(A.splice(k, 2)[1]), W = 250, [out, ...dirs] = A;
(async () => {
  const cells = dirs.flatMap((d) => [...new Set(fs.readdirSync(d).filter((f) => f.endsWith('.png')).map((f) => f.replace(/-(proto|xcx)\.png$/, '')))].sort().map((t) => ({ t: `${path.basename(d)} ${t}`, f: ['proto', 'xcx'].map((s) => path.join(d, `${t}-${s}.png`)).filter((f) => fs.existsSync(f)) })));
  const n = Math.max(...cells.map((c) => c.f.length)), b = await chromium.launch(), p = await b.newPage({ viewport: { width: COLS * (n * (W + 2) + 8), height: 600 } });
  await p.setContent(`<style>body{margin:0;background:#777;color:#fff;font:14px/22px sans-serif;display:flex;flex-wrap:wrap}div{width:${n * (W + 2)}px;margin:0 4px 6px;white-space:nowrap}img{width:${W}px;margin-right:2px;vertical-align:top}</style>${cells.map((c) => `<div>${c.t}${c.f.length > 1 ? '　左网页　右小程序' : '　小程序'}<br>${c.f.map((f) => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`).join('')}</div>`).join('')}`);
  let q = 90, s; do { await p.screenshot({ path: out, type: 'jpeg', quality: q, fullPage: true }); s = fs.statSync(out).size; q -= 5; } while (s > 200 * 1024 && q > 20);
  await b.close(); console.log(out, `${Math.round(s / 1024)} KB Q${q + 5}`);
})();
