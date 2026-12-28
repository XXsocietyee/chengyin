#!/usr/bin/env node
'use strict';
// 选图的圈线是连着的：node tests/playrun/cmp-image/ring.test.js（要浏览器，半分钟）
// 同一道圈画两遍：产品的场（两个像素一格）和原型的场（一个像素一格、原型那句取距离的话），沿着线取亮度，起伏不许比原型大出一截。
// node tests/playrun/cmp-image/ring.test.js --speed [另一份 chengyinhub-xcx]：量每一步多久，连小程序那种不编译的脚本引擎也量
const assert = require('node:assert/strict'), path = require('node:path');
const { chromium } = require('playwright');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], at = process.argv.indexOf('--speed');
const PLAIN = 'float SR(vec2 q,float r){return (1.-r)*56.-8.+TH;}';
const code = (dir) => { const f = path.join(__dirname, 'ring-page.js'); if (!dir) return bundle(f, 'RING'); const fs = require('node:fs'), to = path.join(path.resolve(dir), 'tests/playrun/cmp-image/ring-page.js'); fs.copyFileSync(f, to); try { return bundle(to, 'RING'); } finally { fs.unlinkSync(to); } };
const page = async (b, js, before) => { const p = await b.newPage(); await p.setContent('<body></body>'); if (before) await before(p); await p.addScriptTag({ content: js }); return p; };
const patchSr = (plain) => {
  const re = /float SR\(vec2 q,float r\)\{.*\}(?=\n)/, orig = WebGLRenderingContext.prototype.shaderSource;
  window.__ringSrPatched = 0;
  WebGLRenderingContext.prototype.shaderSource = function (shader, src) {
    if (typeof src === 'string' && re.test(src)) { window.__ringSrPatched += 1; src = src.replace(re, plain); }
    return orig.call(this, shader, src);
  };
};

(async () => {
  if (at > 0) {
    for (const [k, more] of [['照常', []], ['不编译（像苹果手机上的小程序）', ['--js-flags=--jitless']]]) for (const [who, dir] of [['改后', ''], ...(process.argv[at + 1] ? [['改前', process.argv[at + 1]]] : [])]) {
      const b = await chromium.launch({ args: GL.concat(more) }), p = await page(b, code(dir)); for (const l of LOOKS) console.log(k, who, l, JSON.stringify(await p.evaluate((x) => RING.speed(x), l))); await b.close();
    }
    return;
  }
  const js = code(), b = await chromium.launch({ args: GL }), [M, P] = await Promise.all([page(b, js), page(b, js, (p) => p.evaluate(patchSr, PLAIN))]);
  let bad = 0;
  for (const l of LOOKS) {
    assert.equal(await M.evaluate((x) => RING.low(x), l), false, '用了扩展');
    const [m, w] = await Promise.all([M.evaluate((x) => RING.look(x), l), P.evaluate((x) => RING.look(x, true), l)]);
    assert.ok(await P.evaluate(() => window.__ringSrPatched > 0), '原型 shader 的 SR 未被替换');
    for (const k of Object.keys(w)) {
      const ok = m[k].wave <= w[k].wave * 1.25 + 1.5 && Math.abs(m[k].mean - w[k].mean) < 6; if (!ok) bad += 1;
      console.log(ok ? '过' : '没过', l, k, `起伏 小程序 ${m[k].wave.toFixed(1)} 原型 ${w[k].wave.toFixed(1)}，平均 ${m[k].mean.toFixed(1)} 对 ${w[k].mean.toFixed(1)}`);
    }
  }
  await b.close(); assert.equal(bad, 0, `${bad} 处线不连着`); console.log('全过：低精度也编得过');
})().catch((e) => { console.error(e); process.exit(1); });
