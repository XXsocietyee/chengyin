#!/usr/bin/env node
'use strict';
// 选完以后还晃不晃：每种题 × 四套外观，逐帧量。用法：
//   node tests/playrun/q-still/table.js 量.json… > 表        把量出来的写成表
//   node tests/playrun/q-still/measure.js [--name choice,multi] [--look paper] [--how right,wrong] [--wait 100,3000] [--n 3] [--out 量.json]
const fs = require('fs'), http = require('http'), path = require('path');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const NAMES = ['choice', 'multi', 'image', 'pics', 'spell', 'order', 'match', 'sorting', 'story', 'table'], LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const FONT = path.resolve(__dirname, '../../../assets/fonts');
// 画布没重画的那一帧也要读得到上一帧，不然空对空会量出假的 0；准备那几秒不真画，省时间
const FAST = () => { const C = HTMLCanvasElement.prototype, get = C.getContext; C.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; const G = WebGLRenderingContext.prototype, d = G.drawArrays; window.FAST = true; G.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); }; };
async function pages(n) {
  const built = buildPage(__dirname), html = built.html || built, s = await new Promise((ok) => { const x = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); }).listen(0, '127.0.0.1', () => ok(x)); });
  const b = await Promise.all(Array.from({ length: n }, () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })));
  const url = `http://127.0.0.1:${s.address().port}/`;
  return { open: async (i, scale) => { const p = await b[i].newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: scale || 1 }); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.addInitScript(FAST); await p.goto(url); return p; }, close: async () => { await Promise.all(b.map((x) => x.close())); s.close(); } };
}
async function measure(jobs, n = 3) {
  const S = await pages(n), todo = jobs.slice(), out = [];
  await Promise.all(Array.from({ length: n }, async (_, i) => { for (let j = todo.shift(); j; j = todo.shift()) { const p = await S.open(i); let r; try { r = await p.evaluate((o) => window.STILL(o), j); } catch (e) { r = Object.assign({}, j, { err: e.message.split('\n')[0] }); } r.errs = p.errs; out.push(r); await p.close(); } }));
  await S.close(); return out;
}
module.exports = { measure, pages, NAMES, LOOKS, FONT };
if (require.main === module) (async () => {
  const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, list = (k, d) => (opt(k) ? opt(k).split(',') : d);
  const jobs = list('--name', NAMES).flatMap((name) => list('--look', LOOKS).flatMap((look) => list('--how', ['right', 'wrong']).filter((h) => name !== 'story' || h === 'right').flatMap((how) => list('--wait', ['100', '3000']).map((w) => ({ name, look, how, wait: +w })))));
  const t = Date.now(), R = await measure(jobs, +opt('--n', 3)), f = (v) => (v == null ? '-' : v.toFixed(2));
  if (opt('--out')) fs.writeFileSync(opt('--out'), JSON.stringify(R));
  R.forEach((r) => console.log(r.err ? `✗ ${r.name} ${r.look} ${r.how} ${r.wait} ${r.err} ${r.errs}` : `${r.name} ${r.look} ${r.how} ${r.wait}：停死 ${r.stop} 毫秒，以后选中的横 ${f(r.waitX)} 竖 ${f(r.waitY)} 整块横 ${f(r.allX)} 竖 ${f(r.allY)}；回执后横着来回 ${r.after.swingX} 次、宽 ${f(r.after.wideX)}，外壳横移 ${f(r.after.side)}，末半秒 ${r.tail.map(f)}${r.errs.length ? ` 页面报错 ${r.errs[0]}` : ''}`));
  console.log(`${R.length} 趟 ${Math.round((Date.now() - t) / 1000)} 秒`); if (R.some((r) => r.err)) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
