'use strict'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { launch } = require('../../../scripts/dice-shot/browser')
const { page } = require('../q-quick/page')
const { KITS } = require('../m5-0/kits')
const look = process.argv[2]

// 只取仓内图片，覆盖真实解码、裁剪、贴图。题目与回执用已有样例。
const options = ['club', 'fog', 'shop', 'friends'].map((name, i) => ({
  ...KITS.image.kit.options[i],
  img: 'data:image/jpeg;base64,' + fs.readFileSync(__dirname + '/../../../images/home-hero-' + name + '.jpg', 'base64')
}))
async function run() {
  const b = await launch()
  fs.mkdirSync('p7-shots', { recursive: true })
  try {
    for (const w of [366, 320, 430]) {
      const q = await page(b, { name: 'image', look, w, h: 814, more: { entry: true, kit: { options } } })
      const shot = phase => q.p.screenshot({ path: 'p7-shots/' + [look, w, phase].join('-') + '.jpg', quality: 90 })
      await q.p.waitForFunction(() => P.kid()?.data.rows.length === 4 && P.s.data.pets)
      await q.p.waitForTimeout(1700)
      assert.ok(await q.p.evaluate(() => !!P.kid().st.gl))
      await shot('play')
      await q.p.evaluate(() => P.kid().onPick({ currentTarget: { dataset: { i: 2 } } }))
      await q.p.waitForFunction(() => P.acts.length)
      await q.p.evaluate(() => P.judge())
      await q.p.waitForFunction(() => P.s.data.st.read && P.s.data.st.ready)
      await shot('ready')
      await q.p.evaluate(() => P.s.onNext())
      await q.p.waitForFunction(() => !!P.done)
      assert.deepEqual(q.bad, [])
      await q.close()
    }
  } finally { await b.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
