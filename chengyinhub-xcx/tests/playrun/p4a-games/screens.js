'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { names, props } = require('./cases')
const { build } = require('./build')
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser')
const groups = [
  ['mixer', 'pricepair', 'streetseq', 'testimony', 'sort'],
  ['qa', 'typein', 'profile', 'note', 'predict', 'random'],
  ['objectcard', 'photocheck', 'scan', 'steps', 'walk', 'timewindow'],
  ['reaction', 'stopwatch', 'quiethold', 'shout'],
]
assert.deepEqual(groups.flat().sort(), names)
const group = Number(process.argv[2])
const out = 'p4a-shots'
const checks = {
  mixer: ['.sbtn2.pri', '.tape'],
  pricepair: ['.pp__go', '.pp__i'],
  streetseq: ['.sbtn2.pri', '.dk__chip', '.dk__chip', '.dk__chip'],
  testimony: ['.sbtn2.pri', '.dk__chip'],
}

async function exercise(page, name) {
  const [confirm, ...picks] = checks[name]
  const count = () => page.evaluate(() => SHOT.report().events.filter(e => e.name === 'kitaction' && e.detail.action === 'submit').length)
  const tap = selector => page.evaluate(s => SHOT.live.step({ tap: s }), selector)
  assert.equal(await page.locator(confirm).count(), 1)
  const box = await page.locator(confirm).boundingBox()
  assert.ok(box && box.y + box.height <= 814 - 34, JSON.stringify(box))
  await tap(confirm)
  assert.equal(await count(), 0)
  for (const pick of picks) await tap(pick)
  assert.equal(await count(), 0)
  await tap(confirm)
  assert.equal(await count(), 1)
  for (const passed of [false, true]) {
    const reply = props(name, { attempts: passed ? 2 : 1, passed, lastCorrect: passed,
      lastFeedback: passed ? '' : '再仔细看一遍', lastTrackId: passed ? 'c1' : 'c0', lastPickId: passed ? 'b' : 'a', finished: passed })
    await page.evaluate(async p => { await SHOT.live.step({ props: p }); await SHOT.run(1400) }, reply)
    await page.screenshot({ path: path.join(out, name + '-' + page.viewportSize().width + (passed ? '-right.png' : '-wrong.png')) })
    if (!passed) {
      if (name === 'streetseq') await tap('.undo')
      if (name === 'mixer' || name === 'pricepair') await tap(picks[0] + ':nth-child(2)')
      else await tap(picks[0])
      await tap(confirm)
      assert.equal(await count(), 2)
    }
  }
}

async function run() {
  fs.mkdirSync(out, { recursive: true })
  const html = build()
  const browser = await launch()
  const failures = []
  try {
    for (const w of [366, 320, 430]) {
      const v = await openPage(browser, { w, h: 814, scale: 1, mounts: { '/play': html, '/fs': '/' } })
      const page = v.page
      try {
        await page.goto(SITE + '/play')
        for (const name of groups[group]) for (const reduced of [false, true]) {
          const scene = name + (reduced ? '-still' : '')
          try {
            await page.evaluate(async cfg => { await SHOT.open(cfg); await SHOT.to(2400) },
              { scene, w, h: 814, look: 'stardust', pal: 'default', reduced })
            await page.screenshot({ path: path.join(out, scene + '-' + w + '.png') })
            assert.ok(await page.evaluate(n => [...document.querySelectorAll('wx-host')].some(e =>
              e.inst?.def.name.endsWith('playkit-' + n + '/index')), name), '组件未挂载')
            if (checks[name] && !reduced) await exercise(page, name)
            await page.evaluate(async () => {
              await SHOT.live.step({ page: 'hide' })
              await SHOT.live.step({ props: { show: false } })
              await SHOT.live.step({ page: 'show' })
              await SHOT.live.step({ props: { show: true } })
              await SHOT.run(600)
            })
            const errors = await page.evaluate(() => SHOT.report().errors)
            assert.deepEqual([...new Set(errors)], [])
          } catch (e) { failures.push([w, scene, e.message.slice(0, 750)]) }
        }
        for (const error of new Set(v.errors)) failures.push([w, error.slice(0, 500)])
      } finally { await v.close() }
    }
  } finally { await browser.close() }
  fs.writeFileSync(path.join(out, 'checks.json'), JSON.stringify(failures, null, 2))
  if (failures.length) throw new Error(JSON.stringify(failures))
}
run().catch(e => { console.error(e); process.exitCode = 1 })
