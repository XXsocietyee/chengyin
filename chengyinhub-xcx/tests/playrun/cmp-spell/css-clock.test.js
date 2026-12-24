#!/usr/bin/env node
'use strict';
// 拍图用的 CSS 时钟：真时间过去多久都不动，只跟着 PUMP 走。node tests/playrun/cmp-spell/css-clock.test.js（要浏览器，两三秒）
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { freeze, PUMP_INIT } = require('./css-clock.js');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined }), p = await b.newPage();
  await p.setContent('<div class="jn"><i id="a" style="opacity:0;transition:opacity .3s linear">a</i><i id="b" style="transition:transform .045s linear">b</i></div>');
  await freeze(p); await p.evaluate(PUMP_INIT);
  const at = () => p.evaluate(() => [Number(getComputedStyle(a).opacity), new DOMMatrix(getComputedStyle(document.getElementById('b')).transform).e]);
  await at(); await p.evaluate(() => { a.style.opacity = 1; document.getElementById('b').style.transform = 'translateX(90px)'; });
  await p.waitForTimeout(400);
  assert.deepEqual(await at(), [0, 0], '还没推，真时间过了 400 毫秒，一点不许动');
  await p.evaluate(() => PUMP(16)); assert.deepEqual(await at(), [0, 0], '这一拍刚看见，从 0 起');
  await p.evaluate(() => PUMP(15)); await p.waitForTimeout(200);
  { const [o, x] = await at(); assert.ok(Math.abs(o - 0.05) < 0.002 && Math.abs(x - 30) < 0.1, `${o} ${x}`); }
  await p.evaluate(() => { PUMP(30); PUMP(105); });
  { const [o, x] = await at(); assert.ok(Math.abs(o - 0.5) < 0.002 && x === 90, `${o} ${x}`); }
  await b.close(); console.log('过：CSS 只跟着假时钟走');
})().catch((e) => { console.error(e); process.exit(1); });
