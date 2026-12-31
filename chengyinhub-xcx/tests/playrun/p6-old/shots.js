'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { render, current } = require('./render')
const roots = { master: path.resolve('baseline/chengyinhub-xcx'), branch: current }
const part = process.argv[2]
const output = 'shots'
const report = []

// 预览按行排场景，每组三种宽度各自左 master 右分支。原尺寸 PNG 留在 artifact。
async function preview(page, rows) {
  const jpg = await page.evaluate(async rows => {
    const canvas = document.createElement('canvas')
    canvas.width = 1116
    canvas.height = 427 * rows.length
    const ctx = canvas.getContext('2d')
    for (const [i, row] of rows.entries()) {
      const y = i * 427
      ctx.fillStyle = 'white'
      ctx.fillRect(0, y, canvas.width, 427)
      ctx.fillStyle = 'black'
      ctx.font = '14px sans-serif'
      ctx.fillText(row.name, 4, y + 15)
      let x = 0
      for (const src of row.images) {
        const img = new Image()
        img.src = src
        await img.decode()
        ctx.drawImage(img, x, y + 20, img.width / 2, 407)
        x += img.width / 2
      }
    }
    return canvas.toDataURL('image/jpeg', 0.86).split(',')[1]
  }, rows)
  fs.writeFileSync(output + '/' + rows[0].name + '-pairs.jpg', Buffer.from(jpg, 'base64'))
  for (const line of jpg.match(/.{1,8000}/g)) console.log('P6PREVIEW ' + rows[0].name + ' ' + line)
}

async function question(browser, input, width, errors) {
  const page = await browser.newPage({ viewport: { width, height: 814 } })
  page.on('pageerror', e => errors.push(String(e)))
  await page.route('**/*', route => route.abort())
  try {
    const { buildPage } = require('../../../scripts/dice-shot/page')
    assert.ok(require('../m5-0/gen').fresh(), '题壳快照未更新')
    await page.setContent(buildPage(__dirname).html)
    const state = await page.evaluate(async ({ input, width }) => {
      const { kind, show, look, pal, modern, pet, reduced, data, run } = input
      window.questionInput = { kind, props: { show, look, pal, modern, pet, reduced, data, run } }
      await window.SHOT.open({ scene: 'question', w: width, h: 814, look, pal, pet, reduced })
      await window.SHOT.to(2400)
      const live = window.SHOT.live
      return { dice: live.s.data.dice, kind: live.s.data.kind, mounted: !!live.kid() }
    }, { input, width })
    assert.deepEqual(state, { dice: false, kind: input.kind, mounted: true })
    return await page.screenshot()
  } finally { await page.close() }
}

async function delta(page, images) {
  return page.evaluate(async images => {
    const frames = await Promise.all(images.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, img.width, img.height).data
    }))
    let pixels = 0, peak = 0
    for (let i = 0; i < frames[0].length; i += 4) {
      const d = Math.max(...[0, 1, 2].map(j => Math.abs(frames[0][i + j] - frames[1][i + j])))
      if (d) pixels++
      peak = Math.max(peak, d)
    }
    return { pixels, peak }
  }, images)
}

async function main() {
  const cases = part === 'plain' ? [...await require('./plain')(), ...await require('./old').frames(roots.master)] : require('./cases')[part]
  assert.ok(cases.length)
  fs.mkdirSync(output, { recursive: true })
  assert.equal(path.basename(process.env.CHROME), 'chrome-headless-shell')
  const browser = await chromium.launch({ executablePath: process.env.CHROME })
  const errors = []
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 })
    await page.route('**/*', route => route.abort())
    page.on('pageerror', err => errors.push(String(err)))
    const rows = []
    for (const test of cases) {
      const name = test[0], images = []
      for (const width of [320, 366, 430]) {
        try {
          await page.setViewportSize({ width, height: 814 })
          const buffers = []
          for (const [version, root] of Object.entries(roots)) {
            const frame = version === 'master' && test[4] ? [name, test[1], test[4]] : test
            await page.setContent(render(root, frame, width, roots.master))
            if (name === 'old-8' && version === 'branch') await require('./old').passport(page, test[2].pass.data)
            await page.evaluate(async () => {
              await document.fonts.ready
              for (const a of document.getAnimations()) {
                a.pause()
                a.currentTime = Math.min(4000, a.effect.getComputedTiming().endTime)
              }
            })
            if (name.startsWith('bag-')) {
              await page.locator('.sh.is-ready.shm-in .sh__b').evaluate(el => { el.style.overflowY = 'auto' })
              const active = await page.locator('.pb-tab.on').innerText()
              assert.equal(active.trim(), { 'bag-items': '物品', 'bag-clues': '线索', 'bag-game': '任务' }[name])
              const pane = await page.locator('.pb-pane.on').evaluate(el => {
                const box = el.getBoundingClientRect()
                const visible = el.checkVisibility({ opacityProperty: true }) && box.top < innerHeight && box.bottom > 0
                return { visible, top: box.top, bottom: box.bottom, text: el.innerText }
              })
              if (!pane.visible) await page.screenshot({ path: output + '/' + name + '-' + width + '-' + version + '-hidden.png' })
              assert.ok(pane.visible, JSON.stringify([name, version, pane]))
              assert.ok(pane.text.includes({ 'bag-items': '胶片相机', 'bag-clues': '还没有线索', 'bag-game': '圣诞树' }[name]))
            }
            if (name.startsWith('sheet') || name.startsWith('notice')) {
              const sheet = name.startsWith('sheet')
              if (sheet) await page.locator('.ss__body').evaluate(el => { el.style.overflowY = 'auto' })
              const meta = page.locator(sheet ? '.agr-sheet__meta' : '.agr-meta')
              if (name.endsWith('-footer')) {
                await meta.evaluate(el => el.scrollIntoView({ block: 'end' }))
                assert.ok(await meta.evaluate(el => {
                  const b = el.getBoundingClientRect()
                  return b.top >= 0 && b.bottom <= innerHeight + 1 && el.checkVisibility({ opacityProperty: true })
                }))
              }
              if (version === 'branch') {
                const doc = await page.locator(sheet ? '.agr-sheet' : '.agr-page').innerText()
                assert.match(doc, /15 个工作日/)
                if (!sheet) assert.match(doc, /版本 v?2\.2/)
              }
            }
            const q = version === 'branch' && test[3]?.['q-shell']
            const buffer = q ? await question(browser, q, width, errors) : await page.screenshot()
            fs.writeFileSync(output + '/' + name + '-' + width + '-' + version + '.png', buffer)
            images.push('data:image/png;base64,' + buffer.toString('base64'))
            buffers.push(buffer)
            const visible = (await page.locator('body').innerText()).trim()
            if (/undefined|NaN/.test(visible)) errors.push([name, width, version, '字段缺失'])
            if (name === 'old-0' || name === 'old-2') {
              const reading = await page.locator('.chfull').evaluateAll(items => items.some(el =>
                !el.classList.contains('is-gated') && el.checkVisibility({ opacityProperty: true }) && el.innerText.includes('开头')))
              if (!reading) errors.push([name, width, version, '旧局正文未显现'])
            }
            if (name === 'dialogue' && (await page.locator('.play-loading').count() || !visible.includes('准备好了吗'))) errors.push([name, width, version, '对白未就绪'])
            if (!visible) errors.push([name, width, version, '没有正文'])
          }
          const same = buffers[0].equals(buffers[1])
          const diff = same ? { pixels: 0, peak: 0 } : await delta(page, images.slice(-2))
          report.push({ name, width, same, ...diff })
          console.log('P6DIFF', name, width, diff.pixels, diff.peak)
          console.log(name, width, same ? '相同' : '不同')
        } catch (e) { errors.push([name, width, e.stack]) }
      }
      if (images.length === 6) rows.push({ name, images })
      if (rows.length === 3) await preview(page, rows.splice(0))
    }
    if (rows.length) await preview(page, rows)
  } finally {
    await browser.close()
    fs.writeFileSync(output + '/result.json', JSON.stringify({ report, errors }, null, 2))
  }
  assert.deepEqual(errors, [])
  assert.equal(report.length, cases.length * 3)
}
main().catch(e => { console.error(e); process.exitCode = 1 })
