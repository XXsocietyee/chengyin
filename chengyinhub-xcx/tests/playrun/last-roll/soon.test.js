'use strict'
// 点得最急：走完停在看全程那一格，2 秒以内就开始收拢，等的时候线上的光、天气照样动。每格 50 毫秒，等于一秒二十格的手机。LAST_XCX=老代码那份 看改前
const test = require('node:test'), assert = require('node:assert/strict'), { open, launch, has } = require('./kit.js')
/** 两张截图差了多少像素，顶上宠物那块不算 */
const differ = async ([a, b]) => { const pix = async (u) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + u)).blob()), c = new OffscreenCanvas(390, 844), x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, 390, 844).data }, p = await pix(a), q = await pix(b); let n = 0; for (let i = 200 * 390 * 4; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n += 1; return n }
test('看全程那一格：停不久，也不定住', { skip: has ? false : '没有 playwright' }, async (t) => {
  const b = await launch(); t.after(() => b.close())
  await Promise.all(['paper', 'cyber', 'stardust', 'survival'].map((look) => t.test(look, async (q) => {
    const w = await open(b, { look, frame: 50 }); await w.call('roll'); await w.run(2600, 50); await w.call('cast'); let r = await w.look(), tapped = false
    for (let i = 0; i < 600 && !r.over; i += 1) { if (r.scene === 'ending' && r.step === 'last' && !tapped) { tapped = true; await w.tap() } await w.run(50, 50); r = await w.look() }
    assert.ok(r.over, '没走完'); const t0 = r.t, shot = async () => (await w.p.screenshot()).toString('base64')
    await w.p.evaluate(() => { window.DRAW = 1 }); await w.run(150, 50); const a = await shot(); await w.run(200, 50); const n = await w.p.evaluate(differ, [a, await shot()]); await w.p.evaluate(() => { window.DRAW = 0 })
    for (let i = 0; i < 200 && !(r.scene === 'passport' && r.step === 'out'); i += 1) { await w.run(50, 50); r = await w.look() }
    q.diagnostic(`停了 ${r.t - t0} 毫秒，200 毫秒里变了 ${n} 个像素`); assert.ok(r.t - t0 <= 2000, `停了 ${r.t - t0} 毫秒`); assert.ok(n > 400, `定住了，只变了 ${n} 个像素`); assert.deepEqual(w.errs, []); await w.close()
  })))
})
