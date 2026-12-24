#!/usr/bin/env node
'use strict';
// 其余四种配色拼一张：先各跑一遍 cmp.js <主题> <配色> --raw 目录，再 node pals.js <主题> 目录 [--out 目录]。每格左网页右小程序
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const [look, raw, , out = path.join(__dirname, 'shots')] = process.argv.slice(2), P = ['white', 'blue', 'red', 'yellow'], T = ['3b', '4f', '5d', '6e'];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1752, height: 1876 } });
  const im = (c, t, s) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(raw, `${look}-${c}-${t}-${s}.png`), 'base64')}">`;
  await p.setContent(`<style>body{margin:0;background:#8a8a8a;display:grid;grid-template-columns:repeat(4,432px);gap:8px}img{width:214px;height:463px;margin-right:2px;display:inline-block;vertical-align:top}div{width:432px;height:463px;font-size:0}</style>${T.map((t) => P.map((c) => `<div>${im(c, t, 'p')}${im(c, t, 'm')}</div>`).join('')).join('')}`);
  const f = path.join(out, `pals-${look}.jpg`); let q = 88; do { await p.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 6; } while (fs.statSync(f).size > 300 * 1024 && q > 34); console.log(f, fs.statSync(f).size >> 10, 'KB Q', q + 6); await b.close();
})();
