'use strict';
// 把一个目录里的截图按文件名排好拼成一张：node 拼.js 目录 输出.jpg [列数] [每格宽]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), [, , dir, out, cols = '6', w = '260'] = process.argv;
(async () => { const L = fs.readdirSync(dir).filter((f) => /\.png$/.test(f)).sort(), b = await chromium.launch(), p = await b.newPage({ viewport: { width: cols * w, height: 300 } }), img = (f) => `data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  await p.setContent(`<body style="margin:0;background:#222;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:3px">${L.map((f) => `<div>${f.replace('.png', '')}<img style="width:100%;display:block" src="${img(f)}"></div>`).join('')}`); await p.waitForTimeout(200); await p.screenshot({ path: out, type: 'jpeg', quality: 84, fullPage: true }); await b.close(); })();
