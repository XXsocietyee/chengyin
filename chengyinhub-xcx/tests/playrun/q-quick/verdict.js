#!/usr/bin/env node
'use strict';
// 交了、判回来、演完这一段，每一格我们自己的代码跑多久，处理器降到四分之一：node tests/playrun/q-quick/verdict.js [小程序目录] [题,题]
// 大包 setData、现做贴图、解图都会在这里冒出来。浏览器量的，不是真机。
const { launch } = require('../../../scripts/dice-shot/browser.js'), { page } = require('./page.js'), { ONE } = require('./hands.js');
const root = process.argv[2] ? require('path').resolve(process.argv[2]) : undefined, only = process.argv[3] ? process.argv[3].split(',') : Object.keys(ONE);
const run = async (name) => {
  const raf = window.requestAnimationFrame, js = []; let work = 0, tag = '交', t0 = performance.now();
  window.requestAnimationFrame = (f) => raf.call(window, (t) => { const a = performance.now(); f(t); work += performance.now() - a; });
  let on = true; const tick = () => { js.push([work, tag, Math.round(performance.now() - t0)]); work = 0; if (on) raf.call(window, tick); }; raf.call(window, tick);
  const wait = (ms) => new Promise((r) => { const end = performance.now() + ms, f = () => (performance.now() >= end ? r() : raf.call(window, f)); f(); }), time = (n, f) => { tag = n; t0 = performance.now(); const a = performance.now(); f(); work += performance.now() - a; };
  await LIVE.send(P, name); await wait(400); time('判', () => P.judge()); await wait(3500); on = false; window.requestAnimationFrame = raf;
  return js.sort((a, b) => b[0] - a[0]).slice(0, 4).map(([w, g, at]) => `${g}后 ${at}：${w.toFixed(0)}`);
};
(async () => {
  const b = await launch();
  for (const name of only) { const q = await page(b, { root, name, look: ONE[name] }); await q.p.waitForTimeout(3000); await q.cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await q.p.waitForTimeout(300); console.log(name, ONE[name], (await q.p.evaluate(`(${run})(${JSON.stringify(name)})`)).join('  '), q.bad.slice(0, 1).join()); await q.close(); }
  await b.close();
})();
