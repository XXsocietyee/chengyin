'use strict'
// 四本护照收成那台手机的样子，从结局讲完走到票升上来：没退成平页、没报错、每一格都不是黑的也不是一个颜色。
// 用法：node pass.js 外观 [phone|bare] [出图目录]
const fs = require('fs'), path = require('path'), HAVE = require('./have.js'), { start } = require('../../artifacts-passport/all/kit.js'), [look, kind = 'phone', out] = process.argv.slice(2)
;(async () => {
  const k = await start({ look, scene: '全', patch: (s) => s.replace('<style>', () => `<script>${HAVE.patch(kind)}</script><style>`) }), { page } = k, warn = [], bad = []; let n = 0
  page.on('console', (m) => { if (/run-passport/.test(m.text())) warn.push(m.text()) })
  const eye = await page.context().newPage(), snap = async (what) => {
    const b = await k.shot(); if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, `${look}-${String(n).padStart(2, '0')}.png`), b) } n++
    const [max, dev] = await eye.evaluate(async (s) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(97, 211), x = c.getContext('2d'); x.drawImage(im, 0, 0, 97, 211); const d = x.getImageData(0, 0, 97, 211).data; let m = 0, s1 = 0, q = 0, t = d.length / 4; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; m = Math.max(m, l); s1 += l; q += l * l } return [m, Math.sqrt(Math.max(0, q / t - s1 * s1 / t / t))] }, b.toString('base64'))
    if (max < 12) bad.push('全黑 ' + what); else if (dev < 0.8) bad.push('一个颜色 ' + what) }
  const on = (s) => page.evaluate((q) => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && q.every((c) => e.className.split(/\s+/).includes(c))), s)
  const until = async (fn, what) => { for (let t = 0; t < 9000; t += 50) { if (await fn()) return; await k.adv(50) } throw new Error('等不到' + what + ' ' + warn.join(' ')) }
  await k.step(0); await k.adv(7500); await k.act({ tap: '.se__go' }); await k.act({ call: ['tell', 'passport'] })
  await until(async () => await on(['rp__scene']) && !(await on(['rp__scene', 'is-off'])), '第一格')
  for (const d of [700, 1250, 1050, 1500]) { await k.adv(d); await snap('翻开 ' + d) }
  const btn = () => on(['rp__btn', 'is-on']); await until(btn, '盖章'); await k.act({ tap: '.rp__btn' }); for (const d of [650, 1950]) { await k.adv(d); await snap('盖章 ' + d) }
  await until(btn, '回票夹'); await k.act({ tap: '.rp__btn' }); for (const d of [750, 1650, 2200]) { await k.adv(d); await snap('合上 ' + d) }
  const err = (await k.report()).errors.concat(k.errors).filter((x) => !/Skyline 不认/.test(x));   // 别的部件样式里写了 em，和显卡无关
  if (warn.length) bad.push(warn[0]); if (err.length) bad.push('报错 ' + err[0].slice(0, 200)); if (!(await on(['rp__scene']))) bad.push('退成平页了')
  console.log(bad.length ? '不过' : '过', '护照', look, kind, n + ' 格', '问过没有的：' + (await page.evaluate(() => window.ASKED)).join(' '), bad.join('；')); await k.close(); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('不过 护照', look, kind, e.message.slice(0, 300)); process.exit(1) })
