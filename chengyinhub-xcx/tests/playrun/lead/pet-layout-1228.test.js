'use strict'
// 真站卡、插槽和角宠。浏览器负责排版；模拟 Skyline 的离屏列表查询不回调，不模拟矩形。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('playwright')
const H = require('../../helpers/route-playthrough-page.js')
const { component } = require('../story-page/mount.js')
const draw = require('../story-page/film-draw.js')
const card = require.resolve('../../../pages/play/dice-card.wxml')
const stop = require.resolve('../../../pages/playrun/components/story-stop/index.js').slice(0, -3)
const corner = require.resolve('../../../pages/playrun/components/run-pet/index.js').slice(0, -3)
const source = fs.readFileSync(draw.PLAY + '.wxml', 'utf8')
const stage = source.match(/<run-stage id="diceStage"[^>]+/)[0]
const event = name => stage.match(new RegExp('bind:' + name + '="(\\w+)"'))[1]
const scroll = source.match(/worklet:onscrollupdate="(\w+)"/)[1]
draw.load(card).tree = draw.load(card).tpl.stopCard

let browser, tab
test.before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  tab = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const css = file => fs.readFileSync(file + '.wxss', 'utf8').replace(/([\d.]+)rpx/g, (_, n) => n * 390 / 750 + 'px')
  await tab.setContent('<style>body{margin:0;background:#888}#app{position:absolute;inset:0;overflow:hidden}' +
    '.play{height:100%;overflow:auto;scrollbar-width:none}.play:before,.play:after{content:"";display:block;height:100%}' +
    css(card.slice(0, -5)) + css(stop) + css(corner).replace(/@import[^;]+;/g, '') + '</style><div id="app"></div>')
  await tab.evaluate(draw.browser)
})
test.after(async () => { await browser?.close() })

async function setup(t, look, reduced = true) {
  H.installGlobals()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  wx.worklet = { runOnJS: fn => fn }
  const size = tab.viewportSize(), ticks = [], pending = []
  wx.getWindowInfo = () => ({ windowWidth: size.width, windowHeight: size.height })
  wx.nextTick = f => ticks.push(f)
  const p = H.loadPageConfig(), d = p.data
  const dice = { on: true, scene: 'story', pet: 'peng', look, page: {} }
  Object.assign(d, { dice, modern: true, carol: false, chapterFull: true, topicId: 1, chapter: { id: 1 },
    chrome: { contentTop: 94 }, chapterGate: { show: true }, reducedMotion: reduced })
  const pet = component(corner, { show: true, storyCard: true, pet: dice.pet, look, reduced })
  const block = component(stop, { show: true })
  const put = patch => Object.assign(dice, patch)
  Object.assign(p, { _sky: true, _diceSet: put, _diceHead: { view() {} }, _diceStage: { data: {}, selectComponent: id => id === '#pet' && pet },
    _airWake() {}, _taleLet() {}, _paperNote() {}, _resumeReveal() {}, _skyIO: {}, _skySeen: {},
    setData(patch) { for (const [key, value] of Object.entries(patch)) {
      const parts = key.split('.'), last = parts.pop()
      parts.reduce((a, k) => a[k], d)[last] = value
    } },
    createSelectorQuery() {
      const list = []
      return {
        select(s) { list.push({ s }); return this },
        selectAll(s) { list.push({ s, all: true }); return this },
        boundingClientRect() { return this },
        exec(cb) { pending.push({ list, cb }) }
      }
    } })
  global.getCurrentPages = () => [p]
  p._dicePet = require('../../../pages/play/utils/dice-pet.js').create(p, put, Promise.resolve(require('../../../pages/playrun/entry.js').petKit))
  t.after(() => { p._dicePet.free(); pet.gone(); block.gone(); delete global.getCurrentPages })
  pet.up()
  await Promise.resolve()
  p[event('view')]({ detail: { scene: 'story' } })
  async function flush(stall = false, hold = false) {
    const replies = []
    while (ticks.length) ticks.shift()()
    for (const { list, cb } of pending.splice(0)) {
      if (stall && list.some(q => q.all && q.s === '.dc-body')) continue
      const rows = await tab.evaluate(list => window.RECTS(list), list)
      replies.push(() => cb(rows))
    }
    const deliver = () => replies.forEach(reply => reply())
    if (hold) return deliver
    deliver()
  }
  function station(nodeId, chapterId) {
    const node = { nodeId, chapterId, name: '站 ' + nodeId, lat: 1, lng: 1 }
    Object.assign(d, { chapter: { id: chapterId }, nodes: [node], nextNode: node,
      chapterParas: [{ kind: 'text', i: 0 }, { kind: 'game', i: 1, nodeId }] })
    dice.seat = { id: nodeId, see: true }
    p[event('run')]({ detail: { run: { enabled: true, sessionId: '1', road: { now: nodeId } } } })
    block.setData({ data: dice.cards[nodeId] })
  }
  async function drawAt(bottom) {
    const m = block.data.data
    const anchor = draw.tree(stop, block.data, () => null)[0]
    anchor[3] = draw.tree(card, { m, look, mapOn: false }, () => null)[0][3]
    const rows = [['story', 'div', { class: 'play look-dice' }, [anchor]], ...draw.tree(corner, pet.data, () => null)]
    return tab.evaluate(({ rows, bottom }) => {
      window.PATCH(rows, {})
      const box = document.querySelector('.play'), card = document.querySelector('.dc')
      box.scrollTop += card.getBoundingClientRect().bottom - bottom
      return { detail: { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight } }
    }, { rows, bottom })
  }
  async function check(bottom, label) {
    await drawAt(bottom)
    const result = await tab.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect()
      const overlaps = []
      const parts = ['.rp__hit', '.rp__fold', '.rp__cv']
      if (document.querySelector('.rp__say')) parts.push('.rp__say')
      for (const part of parts) {
        const a = rect(part)
        for (const target of ['.dc-action', '.dc-go', '.dc-field']) {
          const b = rect(target)
          if (a.bottom > b.top && a.top < b.bottom && a.left < b.right && a.right > b.left) overlaps.push(part + ' × ' + target)
        }
      }
      return { overlaps, bottom: rect('.dc').bottom, height: rect('.dc-field').height, foot: rect('.rp__hit').bottom,
        visible: getComputedStyle(document.querySelector('.rp')).visibility }
    })
    assert.ok(Math.abs(result.bottom - bottom) < 1 && result.height > 0, JSON.stringify(result))
    assert.equal(result.visible, 'visible')
    assert.ok(result.foot > d.chrome.contentTop && result.foot < size.height)
    assert.deepEqual(result.overlaps, [], label + ' ' + JSON.stringify(result))
    return result.foot
  }
  return { station, flush, drawAt, check, scroll: e => p[scroll](e), tick: ms => t.mock.timers.tick(ms),
    enter() { d.chapterGate.show = false; t.mock.timers.tick(200) } }
}

for (const look of ['cyber', 'stardust', 'paper', 'survival']) {
  test(look + '：进门、滚停、换站、换章，卡底在屏内、齐底、屏外', async t => {
    const r = await setup(t, look)
    r.station(4, 1)
    await r.drawAt(550)
    r.tick(800) // 门还在，等挂载和换站的补量都过了再揭开。
    await r.flush()
    await r.drawAt(760)
    r.enter()
    await r.flush()
    const first = await r.check(760, '刚进门')
    let previous = Infinity
    for (const bottom of [960, 844, 760]) {
      r.scroll(await r.drawAt(bottom))
      const stale = await r.flush(true, true) // 滚动中那次晚到，必须由滚停接上。
      r.tick(30)
      await r.flush(true)
      const foot = await r.check(bottom, '滚停')
      if (bottom === 960) assert.ok(foot > first, '跟着卡下移')
      assert.ok(foot < previous, '跟着卡上移')
      stale()
      previous = foot
    }
    for (const [id, chapter, bottom] of [[5, 1, 844], [6, 2, 960]]) {
      r.station(id, chapter)
      await r.drawAt(550)
      await r.flush(true)
      await r.drawAt(bottom)
      r.tick(200) // 早于 350ms 的欢呼，不能借它触发避让。
      await r.flush(true)
      await r.check(bottom, '换站或换章')
    }
  })
}

test('正常动效：上一站迟回不能盖过下一站，卡滚走后回到角落', async t => {
  const r = await setup(t, 'cyber', false)
  r.station(4, 1)
  r.enter()
  await r.drawAt(550)
  await r.flush()
  const home = await r.check(550, '初始')
  r.scroll(await r.drawAt(960))
  const late = await r.flush(false, true)
  r.station(5, 2)
  await r.drawAt(550)
  await r.flush()
  await r.drawAt(844)
  r.tick(600)
  await r.flush(true)
  late()
  assert.ok(await r.check(844, '换章后') < home)
  r.scroll(await r.drawAt(550))
  r.tick(30)
  await r.flush()
  assert.equal(await r.check(550, '滚走'), home)
})
