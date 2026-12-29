'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')
const H = require('../../helpers/route-playthrough-page')
const { component } = require('../story-page/mount')
const draw = require('../story-page/film-draw')
const petPath = require.resolve('../../../pages/playrun/components/run-pet/index.js').slice(0, -3)
const source = fs.readFileSync(draw.PLAY + '.wxml', 'utf8')
const scroll = source.match(/worklet:onscrollupdate="(\w+)"/)[1]
const view = source.match(/<run-stage id="diceStage"[^>]*bind:view="(\w+)"/)[1]
const grid = require('../../../pages/play/utils/story-grid')({ type: 'gallery', layout: 9,
  images: Array.from({ length: 9 }, (_, i) => ({ url: '/' + i })), altText: '图片说明'.repeat(5) })

test('滚过前章九宫格，角宠连收起钮一起让开图片和说明，滑走还原', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const css = fs.readFileSync(petPath + '.wxss', 'utf8')
  await tab.setContent('<style>' + draw.style([]) + css + '#app{position:absolute;inset:0;overflow:hidden}.reader{height:100%;overflow:auto}.reader:before,.reader:after{content:"";display:block;height:100%}</style><div id="app"></div>')
  await tab.evaluate(draw.browser)
  H.installGlobals()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const queue = [], ticks = [], size = tab.viewportSize()
  wx.worklet = { runOnJS: fn => fn }
  let inset = 0
  wx.getWindowInfo = () => ({ windowWidth: size.width, windowHeight: size.height, screenHeight: size.height,
    safeArea: { bottom: size.height - inset } })
  wx.nextTick = fn => ticks.push(fn)
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  const dice = { on: true, scene: 'story', pet: 'peng', look: 'paper', page: {} }
  const pet = component(petPath, { show: true, storyCard: true, pet: dice.pet, look: dice.look, reduced: true })
  const put = patch => Object.assign(dice, patch)
  Object.assign(p.data, { dice, modern: true, chapterFull: true, chapter: { id: 2 }, chapterPrior: [{ id: 1, items: [grid] }],
    chrome: { contentTop: 94 }, reducedMotion: true })
  Object.assign(p, { _sky: true, _skySeen: {}, _skyIO: {}, _diceSet: put, _diceHead: { view() {} },
    _airWake() {}, _taleLet() {}, _paperNote() {}, _resumeReveal() {},
    _diceStage: { data: {}, selectComponent: id => id === '#pet' && pet },
    createSelectorQuery() {
      const list = []
      return { select(s) { list.push({ s }); return this }, selectAll(s) { list.push({ s, all: true }); return this },
        boundingClientRect() { return this }, exec(cb) { queue.push({ list, cb }) } }
    } })
  global.getCurrentPages = () => [p]
  p._dicePet = require('../../../pages/play/utils/dice-pet').create(p, put, Promise.resolve(require('../../../pages/playrun/entry').petKit))
  t.after(() => { p._dicePet.free(); pet.gone(); delete global.getCurrentPages })
  pet.up()
  await Promise.resolve()
  p[view]({ detail: { scene: 'story' } })
  const file = draw.load(draw.PLAY)
  const original = file.tree
  file.tree = file.tpl.photoGrid
  const media = draw.tree(draw.PLAY, { item: grid }, () => null)
  file.tree = original
  const paint = () => tab.evaluate(rows => window.PATCH(rows, {}), [
    ['reader', 'div', { class: 'reader chfull is-proto' }, media], ...draw.tree(petPath, pet.data, () => null)])
  for (const target of ['.story-grid', '.story-grid__caption', 'safe', 'away']) {
    inset = target === 'safe' ? 34 : 0
    await paint()
    const event = await tab.evaluate(sel => {
      const box = document.querySelector('.reader')
      if (sel === 'away' || sel === 'safe') box.scrollTop = box.scrollHeight
      else box.scrollTop += document.querySelector(sel).getBoundingClientRect().top - document.querySelector('.rp__hit').getBoundingClientRect().top
      return { detail: { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight } }
    }, target)
    p[scroll](event)
    t.mock.timers.tick(40)
    while (ticks.length) ticks.shift()()
    for (const { list, cb } of queue.splice(0)) {
      if (!list.some(q => q.s === '.dc-body')) cb(await tab.evaluate(queries => window.RECTS(queries), list))
    }
    await paint()
    const state = await tab.evaluate(() => {
      const conflicts = []
      for (const el of document.querySelectorAll('.rp__fold,.rp__hit,.rp__cv')) {
        const a = el.getBoundingClientRect()
        for (const other of document.querySelectorAll('.story-grid,.story-grid__caption')) {
          const b = other.getBoundingClientRect()
          if (a.top < b.bottom && a.bottom > b.top && a.right > b.left && a.left < b.right) conflicts.push(other.className)
        }
      }
      return [document.querySelectorAll('.story-grid__square').length, getComputedStyle(document.querySelector('.rp')).visibility, conflicts]
    })
    assert.deepEqual(state, [9, 'visible', []], target + JSON.stringify(state))
    if (inset) {
      const hit = await tab.locator('.rp__hit').boundingBox()
      assert.ok(hit.y + hit.height <= size.height - inset, JSON.stringify(hit))
    }
    if (target === 'away') assert.equal(pet.data.clearance, '')
  }
})
