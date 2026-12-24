#!/usr/bin/env node
'use strict';
// 把几张截图拼成一张 jpg，不超过 200 KB： node sheet.js 出.jpg 一行几张 图.png…
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const [out, cols, ...files] = process.argv.slice(2);
  const b = await chromium.launch();
  const img = files.map((f) => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`).join('');
  let buf;
  for (const [scale, quality] of [[1, 86], [1, 74], [0.8, 78], [0.65, 76], [0.5, 74], [0.4, 70]]) {
    const p = await b.newPage({ viewport: { width: 4000, height: 900 }, deviceScaleFactor: scale });
    await p.setContent(`<style>body{margin:0}#s{display:grid;grid-template-columns:repeat(${cols},auto);gap:10px;padding:10px;width:max-content;background:#888}img{height:844px;display:block}</style><div id="s">${img}</div>`);
    buf = await p.locator('#s').screenshot({ type: 'jpeg', quality });
    await p.close();
    if (buf.length <= 200 * 1024) break;
  }
  fs.writeFileSync(out, buf);
  await b.close();
  console.log(out, `${Math.round(buf.length / 1024)} KB`);
})();
