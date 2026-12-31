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
  streetseq: ['.sbtn2.pri', '.directions .dk__chip', '.directions .dk__chip:nth-child(2)', '.directions .dk__chip'],
  testimony: ['.sbtn2.pri', '.dk__chip'],
}

async function scanSheet(page, scene, w) {
  for (const close of ['.sc__x', [w / 2, 120]]) {
    await page.evaluate(async () => { await SHOT.live.step({ tap: '.sc__go' }); await SHOT.run(700) })
    const sheet = page.locator('.sc__sheet')
    assert.equal(await sheet.count(), 1)
    const positions = await sheet.evaluate(el => ['.sc__cam', '.sc__mask'].map(s => getComputedStyle(el.querySelector(s)).position))
    assert.deepEqual(positions, ['absolute', 'absolute'])
    if (typeof close === 'string') await page.screenshot({ path: path.join(out, scene + '-' + w + '-sheet.png') })
    await page.evaluate(async target => { await SHOT.live.step({ tap: target }); await SHOT.run(600) }, close)
    assert.equal(await sheet.count(), 0)
  }
}

async function swipeCard(page, w) {
  const deck = page.locator('.deck')
  const first = await deck.getAttribute('class')
  const box = await page.locator('.deck__stack').boundingBox()
  await page.evaluate(async end => {
    await SHOT.live.step({ drag: ['.deck__stack', end], ms: 210 })
    await SHOT.run(1200)
  }, [w * .14, box.y + box.height / 2])
  const paper = c => c.match(/deck--[012]/)?.[0]
  assert.ok(paper(first))
  const next = paper(await deck.getAttribute('class'))
  assert.ok(next)
  assert.notEqual(next, paper(first))
  const count = () => page.evaluate(() => SHOT.report().events.filter(e => e.name === 'kitaction' && e.detail.action === 'draw').length)
  assert.equal(await count(), 0)
  await page.evaluate(() => SHOT.live.step({ tap: '.deck__action:last-child' }))
  assert.equal(await count(), 1)
}

async function exercise(page, name) {
  const [confirm, ...picks] = checks[name]
  const count = () => page.evaluate(() => SHOT.report().events.filter(e => e.name === 'kitaction' && e.detail.action === 'submit').length)
  const tap = selector => page.evaluate(s => SHOT.live.step({ tap: s }), selector)
  async function reachable() {
    assert.equal(await page.locator(confirm).count(), 1)
    const box = await page.locator(confirm).boundingBox()
    assert.ok(box && box.y >= 0 && box.y + box.height <= 814 - 34, JSON.stringify(box))
    assert.ok(await page.locator(confirm).evaluate(el => {
      const b = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    }), '确认键被遮住')
  }
  await reachable()
  await tap(confirm)
  assert.equal(await count(), 0)
  for (const pick of picks) await tap(pick)
  assert.equal(await count(), 0)
  await page.evaluate(async selector => {
    await SHOT.live.step({ down: selector })
    await SHOT.run(100)
  }, confirm)
  const pressed = name === 'pricepair' ? 'sbtn2--press' : 'pressed'
  assert.ok(await page.locator(confirm).evaluate((el, cls) => el.classList.contains(cls), pressed), '按下无反馈')
  assert.equal(await count(), 0)
  await page.evaluate(() => SHOT.live.step({ up: true }))
  assert.equal(await count(), 1)
  for (const passed of [false, true]) {
    const reply = props(name, { attempts: passed ? 2 : 1, passed, lastCorrect: passed,
      lastFeedback: passed ? '' : '再仔细看一遍', lastTrackId: passed ? 'c1' : 'c0', lastPickId: passed ? 'b' : 'a', finished: passed })
    await page.evaluate(async p => { await SHOT.live.step({ props: p }); await SHOT.run(1400) }, reply)
    await page.screenshot({ path: path.join(out, name + '-' + page.viewportSize().width + (passed ? '-right.png' : '-wrong.png')) })
    if (passed && name !== 'pricepair') {
      // 与台面测量使用同一块宠物活动区，校验勾、结果文案和音轨。
      const overlap = await page.evaluate(() => {
        const edge = document.querySelector('.st__stack').getBoundingClientRect().bottom - 128
        return [...document.querySelectorAll('.gres__t, .gres__m, .trail, .recording')]
          .map(e => [e.className, Math.round(e.getBoundingClientRect().bottom), edge])
          .filter(([, bottom, top]) => bottom > top)
      })
      assert.deepEqual(overlap, [])
    }
    if (!passed) {
      await reachable()
      if (name === 'streetseq') {
        await tap('.undo')
        await tap('.directions .dk__chip:nth-child(3)')
      } else await tap(picks[0] + ':nth-child(2)')
      await tap(confirm)
      assert.equal(await count(), 2)
    }
  }
}

// 原图与索引同包上传。另为无法打开 ZIP 的只读日志客户端输出分片预览。
async function preview(browser) {
  const files = fs.readdirSync(out).filter(n => n.endsWith('.png')).sort()
  const page = await browser.newPage()
  for (let i = 0; i < files.length; i += 12) {
    const batch = files.slice(i, i + 12)
    const jpg = await page.evaluate(async images => {
      const canvas = document.createElement('canvas')
      canvas.width = 4 * 226
      canvas.height = Math.ceil(images.length / 4) * 428
      const ctx = canvas.getContext('2d')
      ctx.font = '14px sans-serif'
      ctx.fillStyle = 'white'
      for (const [i, [name, data]] of images.entries()) {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const x = i % 4 * 226, y = Math.floor(i / 4) * 428
        ctx.fillText(name, x + 5, y + 16)
        ctx.drawImage(image, x + 4, y + 20, image.width / 2, image.height / 2)
      }
      return canvas.toDataURL('image/jpeg', .85).split(',')[1]
    }, batch.map(n => [n.slice(0, -4), fs.readFileSync(path.join(out, n), 'base64')]))
    fs.writeFileSync(path.join(out, 'preview-' + i + '.jpg'), Buffer.from(jpg, 'base64'))
    for (const line of jpg.match(/.{1,6000}/g)) console.log('P4A-' + i + ' ' + line)
  }
  await page.close()
}

async function run() {
  fs.mkdirSync(out, { recursive: true })
  const html = build()
  const browser = await launch()
  const failures = []
  try {
    for (const w of [366, 320, 430]) for (const reduced of [false, true]) {
      const v = await openPage(browser, { w, h: 814, scale: 1, mounts: { '/play': html, '/fs': '/' } })
      const page = v.page
      try {
        let pending
        await page.route('**/images/cards/*.svg', async route => {
          await pending
          await route.fallback()
        })
        await page.goto(SITE + '/play')
        for (const name of groups[group]) {
          const scene = name + (reduced ? '-still' : '')
          try {
            const cfg = { scene, w, h: 814, look: 'stardust', pal: 'default', reduced }
            if (name === 'pricepair') {
              // open 内部首帧就等图片。并行观察挂载，在同一帧量取解码前后的按钮。
              let release, before
              pending = new Promise(resolve => { release = resolve })
              const pictures = page.locator('.pp__img img')
              await page.evaluate(cfg => { window.opening = SHOT.open(cfg) }, cfg)
              try {
                await pictures.nth(1).waitFor({ state: 'attached' })
                await page.evaluate(async () => { await document.fonts.ready })
                await new Promise(resolve => setTimeout(resolve, 800))
                assert.deepEqual(await pictures.evaluateAll(els => els.map(im => im.complete)), [false, false])
                before = await page.locator('.pp__go').boundingBox()
                await page.screenshot({ path: path.join(out, scene + '-' + w + '-loading.png') })
              } finally {
                release()
                await page.evaluate(() => window.opening)
              }
              await pictures.evaluateAll(els => Promise.all(els.map(im => im.decode())))
              assert.deepEqual(await page.locator('.pp__go').boundingBox(), before)
              await page.evaluate(() => SHOT.to(2400))
            } else await page.evaluate(async cfg => { await SHOT.open(cfg); await SHOT.to(2400) }, cfg)
            await page.screenshot({ path: path.join(out, scene + '-' + w + '.png') })
            assert.ok(await page.evaluate(n => [...document.querySelectorAll('wx-host')].some(e =>
              e.inst?.def.name.endsWith('playkit-' + n + '/index')), name), '组件未挂载')
            if (name === 'random') await swipeCard(page, w)
            if (name === 'scan') await scanSheet(page, scene, w)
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
    await preview(browser)
  } finally { await browser.close() }
  fs.writeFileSync(path.join(out, 'checks.json'), JSON.stringify(failures, null, 2))
  if (failures.length) throw new Error(JSON.stringify(failures))
}
run().catch(e => { console.error(e); process.exitCode = 1 })
