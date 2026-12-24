#!/usr/bin/env node
'use strict';
// 改了样子的几处，改前改后并排，390 和 320 两种宽。
// 用法：node tests/playrun/q-11/look.js --before 改以前那一份chengyinhub-xcx --out ../docs/dice-audit/q-11 [--only 剧情题宠物]
const fs = require('fs'), os = require('os'), path = require('path'), { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', HERE)), OUT = path.resolve(arg('--out', '.'));
const made = {}, errs = [], BLOCK = '<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048"><rect width="2048" height="2048" fill="#e0862f" fill-opacity="0.8"/></svg>';
const html = (root) => { if (!made[root]) { const own = path.join(root, 'tests/playrun/q-11'); fs.mkdirSync(own, { recursive: true }); if (root !== HERE) fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(own, 'demo.js')); made[root] = buildPage(own).html; } return made[root]; };
async function shell(b, root, scene, look, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/^https?:/, (r) => { const u = r.request().url(); if (u === 'https://never.test/p.html') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html(root) }); if (/pets5-1\//.test(u)) return r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: BLOCK }); return r.abort(); });   // 宠物图在线上、这里取不到：拿一整块色顶上，看它站哪、多大
  await p.goto('https://never.test/p.html');
  await p.evaluate((o) => { const s = o.h > 700 ? 34 : 0; window.CHROME_BOX = { bar: s ? 47 : 20, top: s ? 51 : 24, safe: s }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: false });
  const go = (ms) => p.evaluate(async (n) => { await window.SHOT.to(window.SHOT.t + n); }, ms);
  await go(3200);
  await p.evaluate(() => { window.SHOT.live.answer({ index: 1 }); }); await go(1200);
  await p.evaluate((body) => { const P = window.SHOT.live; P.set(Object.assign({}, P.kit, { version: P.kit.version + 1, ended: true, title: '', body, options: [] })); }, require('./demo.js').LONG);
  await go(1200); await p.evaluate(() => { const P = window.SHOT.live; P.settle({}); });
  await go(4500); await p.evaluate(() => document.getAnimations().forEach((a) => { if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })); await go(1500); await p.waitForTimeout(500); const s = await p.screenshot(); await p.close(); return s;
}
async function sheet(b, name, cells, cell) {
  const m = await b.newPage({ viewport: { width: cells.length * (cell + 8) + 8, height: 300 } });
  await m.setContent(`<style>body{margin:0;background:#777;font:13px/20px sans-serif;color:#fff}main{display:flex;gap:8px;padding:4px 8px}img{display:block;width:${cell}px}</style><main>${cells.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`);
  await m.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 80, fullPage: true }); await m.close();
}
(async () => {
  const b = await launch(), only = arg('--only', ''), scenes = { 剧情题宠物: 'storypet' };
  fs.mkdirSync(OUT, { recursive: true });
  try {
    for (const [name, scene] of Object.entries(scenes)) if (!only || only === name) for (const [w, h] of [[390, 844], [320, 568]].filter((x) => !arg('--w', '') || String(x[0]) === arg('--w', ''))) {
      const c = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) for (const look of ['stardust', 'paper']) c.push([`${say} ${look} ${w}×${h}`, await shell(b, root, scene, look, w, h)]);
      await sheet(b, `${name}-${w}`, c, w); console.log(name, w, 'ok');
    }
  } finally { await b.close(); }
  console.log(errs.length ? [...new Set(errs)].join('\n') : '没有报错'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
