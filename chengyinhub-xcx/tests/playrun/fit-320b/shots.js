#!/usr/bin/env node
'use strict';
// node tests/playrun/fit-320b/shots.js <order|spell> <出图目录> [--size 320x568] [--look paper,…] [--scene 名字,…]
// 每个主题一个浏览器，同时开；一种宽度一张大图：行 = 状态，列 = 主题。
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('../../../scripts/dice-shot/browser.js');
const { shoot, args } = require('../../../scripts/dice-shot/shot.js');

(async () => {
  const [kind, out, ...rest] = process.argv.slice(2);
  const o = args([path.join(__dirname, kind), '--out', out].concat(rest));
  const tag = o.w;
  const done = await Promise.all(o.looks.map(async (look) => {
    const b = await launch();
    try { return await shoot(b, Object.assign({}, o, { looks: [look], out: path.join(out, `${tag}-${look}`) })); } finally { await b.close(); }
  }));
  const bad = done.flatMap((r) => r.errors);
  const cols = done.map((r) => r.shots);
  const b = await launch();
  const p = await b.newPage({ viewport: { width: o.w * cols.length, height: o.h * cols[0].length } });
  const cell = (s) => `<img style="width:${o.w}px;height:${o.h}px;display:block" src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}">`;
  await p.setContent(`<body style="margin:0;display:flex">${cols.map((c) => `<div>${c.map(cell).join('')}</div>`).join('')}</body>`);
  await p.screenshot({ path: path.join(out, `${kind}-${tag}.jpg`), type: 'jpeg', quality: 72 });
  await b.close();
  console.log(cols[0].map((s) => `${s.scene} ${s.shot}`).join('\n'));
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
