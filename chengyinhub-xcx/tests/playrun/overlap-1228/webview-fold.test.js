'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { component } = require('../story-page/mount')
const draw = require('../story-page/film-draw')
const H = require('../../helpers/route-playthrough-page')

test('WebView 已答站折成一行，角宠的收起键也让开右侧怀表，滑走后还原', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const size = { width: 390, height: 844 }
  const tab = await browser.newPage({ viewport: size })
  const base = draw.X + '/pages/playrun/components/'
  const petFile = base + 'run-pet/index', stopFile = base + 'story-stop/index'
  await tab.setContent('<style>' + draw.BASE + draw.style([stopFile]) + require('node:fs').readFileSync(petFile + '.wxss', 'utf8') + '</style><div id="app"></div>')
  await tab.evaluate(draw.browser)
  H.installGlobals()
  const queue = [], ticks = []
  wx.nextTick = f => ticks.push(f)
  wx.getWindowInfo = () => ({ windowWidth: size.width, windowHeight: size.height })
  const m = { id: 7, card: true, done: true, name: '柜台', result: '怀表' }
  const p = {
    renderer: 'webview', data: { chapterFull: true, chapter: { id: 1 }, modern: true,
      dice: { scene: 'story', on: true, cards: { 7: m } }, chapterParas: [{ kind: 'stopdone', nodeId: 7 }] },
    createSelectorQuery() {
      const list = []
      return { select(s) { list.push({ s }); return this }, selectAll(s) { list.push({ s, all: true }); return this },
        boundingClientRect() { return this }, exec(cb) { queue.push({ list, cb }) } }
    }
  }
  global.getCurrentPages = () => [p]
  const pet = component(petFile, { show: true, storyCard: true, pet: 'peng', look: 'cyber', reduced: true })
  const stop = component(stopFile, { show: true, data: m, reduced: true })
  t.after(() => { pet.gone(); stop.gone(); delete global.getCurrentPages })
  stop.up(); pet.up()
  const file = draw.X + '/pages/play/dice-card', src = draw.load(file)
  const original = src.tree
  src.tree = src.tpl.stopCard
  const [host] = draw.tree(file, { m, reducedMotion: true }, () => null).filter(v => v[2].id === 'echo-7')
  src.tree = original
  assert.ok(stop.data.compact)
  host[2].class += ' wxc s-pages-playrun-components-story-stop-index'
  host[3] = draw.tree(stopFile, stop.data, () => null)
  const paint = y => tab.evaluate(rows => window.PATCH(rows, {}), [
    ['row', 'div', { style: 'position:absolute;left:0;right:0;top:' + y + 'px' }, [host]], ...draw.tree(petFile, pet.data, () => null)])
  const hits = () => tab.evaluate(() => {
    const rect = s => document.querySelector(s).getBoundingClientRect()
    const a = rect('.rp__fold'), b = rect('.stop-line__summary')
    return a.top < b.bottom && a.bottom > b.top && a.right > b.left && a.left < b.right
  })
  await paint(700)
  assert.equal(await hits(), true, '先把文字摆在收起按钮下')
  for (const y of [700, 20]) {
    await paint(y)
    pet.avoid()
    while (ticks.length) ticks.shift()()
    for (const { list, cb } of queue.splice(0)) cb(await tab.evaluate(q => window.RECTS(q), list))
    await paint(y)
    const button = await tab.locator('.rp__fold').boundingBox()
    assert.ok(button.width >= 43 && button.height >= 43)
    assert.equal(await hits(), false)
    assert.ok(await tab.locator('.rp__fold').isVisible())
  }
  assert.equal(pet.data.clearance, '')
})
