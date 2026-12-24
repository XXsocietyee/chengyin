'use strict';
// 真的护照组件：路线卡那页停稳了的两颗按钮、走到一半翻开的那一页、点开的照片。node 真件.js 外观 输出目录 [390x844]
const { start } = require('./kit.js'), fs = require('fs'), [, , look, out, wh = '390x844'] = process.argv, size = wh.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
(async () => { const on = (k, s) => k.page.evaluate((c) => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && e.className.split(/\s+/).includes(c)), s), until = async (k, f, what) => { for (let t = 0; t < 400; t += 1) { if (await f()) return; await k.adv(48, 16); } throw new Error(`等不到${what} ${JSON.stringify((await k.report()).errors).slice(0, 300)}`); };
  const ready = (k) => k.page.evaluate(() => { const e = [...document.querySelectorAll('#phone *')].find((q) => /rp__scene/.test(q.className || '')); return !!e && !/is-off/.test(e.className); });
  const flick = async (k, up) => { const x = size[0] * .6, c = size[1] * .56, a = c + (up ? 100 : -100), b = c - (up ? 130 : -130); await k.act({ drag: [x, a, x, b], ms: 160 }); };
  for (const [name, turns] of [['全有', 1], ['半路', 0]]) { const k = await start({ look, size, scene: name, scale: 1.5 }); await until(k, () => ready(k), '第一格'); await k.adv(900, 16);
    if (turns) { for (let i = 0; i < 6 && !(await on(k, 'rp__pair')); i += 1) { await flick(k, true); await k.adv(1100, 32); } if (!(await on(k, 'rp__pair'))) throw new Error('没有按钮'); }
    await k.adv(300, 32); await k.shot(`${out}/${look}-${turns ? '按钮' : '走到一半'}-${size[0]}.png`); if (k.errors.length) console.log(k.errors.slice(0, 3)); await k.close(); }
  console.log(look, wh, '好'); })().catch((e) => { console.error(look, wh, e.message); process.exit(1); });
