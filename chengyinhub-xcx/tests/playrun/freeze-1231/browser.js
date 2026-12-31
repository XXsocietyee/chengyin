'use strict'
const { chromium } = require('playwright')
const { buildPage } = require('../../../scripts/dice-shot/page')
const { execFileSync } = require('node:child_process')
const { mkdirSync, readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const look = process.argv[2]
const viewport = '<meta name="viewport" content="width=device-width,initial-scale=1">'
const html = buildPage(__dirname).html.replace('<style>', viewport + '<style>')
const bag = 'data:image/png;base64,' + readFileSync(require.resolve('../../../pages/play/images/dice/bag.png')).toString('base64')
const picture = readFileSync(require.resolve('../../../subpackagePass/play/utils/station-picture'), 'utf8')

// 合成明暗纹理走实际站卡裁图和着色，不拉取地图瓦片。
async function station(page, width) {
  return page.evaluate(async ({ source, look, width }) => {
    const base = document.createElement('canvas')
    base.width = base.height = 760
    const ctx = base.getContext('2d')
    ctx.fillStyle = '#202738'
    ctx.fillRect(0, 0, 760, 760)
    ctx.rotate(-0.25)
    ctx.fillStyle = '#626874'
    for (let n = 0; n < 1000; n += 70) {
      ctx.fillRect(-200, n, 1200, 4)
      ctx.fillRect(n, 0, 5, 1000)
    }
    window.wx = {
      createOffscreenCanvas: o => Object.assign(document.createElement('canvas'), o, { createImage: () => new Image() }),
      canvasToTempFilePath: o => o.success({ tempFilePath: o.canvas.toDataURL() })
    }
    const m = {}
    new Function('module', source)(m)
    return m.exports.render({ L: { W: 760, H: 760 }, src: base.toDataURL(), point: { x: 380, y: 380 },
      span: 620, look, colors: { a: '#73e0df' }, live: () => true, within: promise => promise, narrow: width === 320 })
  }, { source: picture, look, width })
}

async function check(browser, mode, props, { width, tree, patch, css }) {
  const page = await browser.newPage({ viewport: { width, height: 814 }, hasTouch: true, isMobile: true })
  const errors = [], name = 'freeze-shots/' + look + '-' + mode + '-' + width
  page.on('pageerror', err => errors.push(err.message))
  try {
    await page.route('**/*', r => r.abort())
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main id="app"></main>')
    const src = await station(page, width)
    assert.match(src, /^data:image\/png/)
    await page.addStyleTag({ content: css })
    await page.evaluate('(' + patch + ')()')
    await page.evaluate(({ tree, src, bag }) => {
      window.PATCH(tree, {})
      document.querySelector('.dc-picture').src = src
      for (const img of document.querySelectorAll('img[src="/pages/play/images/dice/bag.png"]')) img.src = bag
    }, { tree, src, bag })
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [width, 814])
    await page.locator('.dc-picture').evaluate(e => e.decode())
    assert.equal(await page.locator('.rp').evaluate(el => getComputedStyle(el).pointerEvents), 'none')
    assert.equal(await page.locator('.rp__hit').evaluate(el => getComputedStyle(el).pointerEvents), 'auto')
    assert.equal(await page.locator('.rs__shade').count(), 0)
    const body = page.locator('.chfull__scroll')
    await body.evaluate(e => { e.scrollTop = e.scrollHeight })
    await page.waitForTimeout(700)
    await page.screenshot({ path: name + '-story.png' })
    const back = page.locator('.rd-back'), card = page.locator('.dc-action[data-nodeid="9004"]')
    assert.equal(await card.innerText(), '已到达')
    await back.tap()
    await page.locator('.gpill-hit').tap()
    const y = await body.evaluate(e => e.scrollTop)
    await page.mouse.move(width / 2, 360)
    await page.mouse.wheel(0, -100)
    await page.waitForFunction(y => document.querySelector('.chfull__scroll').scrollTop < y, y)
    await body.evaluate(e => { e.scrollTop = e.scrollHeight })
    await card.tap()
    assert.equal(await page.locator('map,free-map').count(), 0)
    // 题壳使用同一次页面进题送出的参数。单独推进画布时钟，验证首帧、进场幕撤下和提示、返回命中。
    await page.goto('about:blank')
    await page.setContent(html)
    const state = await page.evaluate(async ({ props, width }) => {
      window.fourth = props
      await SHOT.open({ scene: 'fourth', look: props.look, pal: props.pal, w: width, h: 814 })
      await SHOT.to(300)
      const ink = !!document.querySelector('.qs__entry')
      SHOT.live.s.onTouch()
      await SHOT.to(3200)
      const s = SHOT.live.s
      return [ink, s._m.view().ph, !!s._drawn, !!document.querySelector('.qs__entry'), SHOT.live.acts.map(a => a.type)]
    }, { props, width })
    console.log(mode, width, state)
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [width, 814])
    assert.deepEqual(await page.locator('.qs').boundingBox(), { x: 0, y: 0, width, height: 814 })
    await page.screenshot({ path: name + '-quiz.png' })
    assert.deepEqual(state.slice(0, 4), [true, 'play', true, false])
    assert.ok(state[4].includes('up') && !state[4].includes('fallback'))
    await page.locator('.qs__hint').tap()
    await page.locator('.qs__back').tap()
    assert.deepEqual(errors, [])
  } catch (err) {
    console.error(mode, width, errors)
    await page.screenshot({ path: name + '-failure.png' })
    throw err
  } finally { await page.close() }
}

async function run() {
  mkdirSync('freeze-shots', { recursive: true })
  // Playwright headless 默认启动随包安装的 chrome-headless-shell。
  const browser = await chromium.launch({ headless: true })
  try {
    for (const mode of ['desk', 'field']) for (const width of [366, 320, 430]) {
      const { props, story } = JSON.parse(execFileSync(process.execPath,
        [require.resolve('./frames'), look, mode, String(width)], { maxBuffer: 8 * 1024 * 1024 }))
      await check(browser, mode, props, story)
    }
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
