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
const petView = fs.readFileSync(corner + '.wxml', 'utf8')
const source = fs.readFileSync(draw.PLAY + '.wxml', 'utf8')
const stage = source.match(/<run-stage id="diceStage"[^>]+/)[0]
const event = name => stage.match(new RegExp('bind:' + name + '="(\\w+)"'))[1]
const scroll = source.match(/worklet:onscrollupdate="(\w+)"/)[1]
draw.load(card).tree = draw.load(card).tpl.stopCard

let browser, tab
test.before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  tab = await browser.newPage({ viewport: { width: 390, height: 844 } })
})
async function viewport(width, height) {
  await tab.setViewportSize({ width, height })
  const para = fs.readFileSync(draw.PLAY + '.wxss', 'utf8').match(/\.chprior__p, \.chfull__para\{[^}]+\}/)[0]
  const css = file => (file ? fs.readFileSync(file + '.wxss', 'utf8') : para).replace(/([\d.]+)rpx/g, (_, n) => n * width / 750 + 'px')
  await tab.setContent('<style>body{margin:0;background:#888}#app{position:absolute;inset:0;overflow:hidden}' +
    '.play{height:100%;overflow:auto;scrollbar-width:none}.play:before,.play:after{content:"";display:block;height:100%}' +
    css() + css(card.slice(0, -5)) + css(stop) + css(corner).replace(/@import[^;]+;/g, css(require.resolve('../../../pages/playrun/skins/bubble.wxss').slice(0, -5))) + '</style><div id="app"></div>')
  await tab.evaluate(draw.browser)
}
test.after(async () => { await browser?.close() })

async function setup(t, look, reduced = true, screen, photo) {
  await viewport(...(screen || [390, 844]))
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
  // mount 默认按 390×844 回报组件尺寸。这里连角宠根节点也交给浏览器量。
  if (screen) pet.createSelectorQuery = () => { const q = p.createSelectorQuery(); q.node = () => q; return q }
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
  function station(nodeId, chapterId, guide = false) {
    if (screen) {
      p._skySeen['chapter-block-0'] = 1
      d.gpsOk = guide
      p._loc = guide ? { latitude: 1.002, longitude: 1, accuracy: 5, capturedAt: Date.now() } : null
    }
    if (photo) {
      const rf = require('../../../pages/play/utils/route-fly.js')
      const q = rf.mercPx(17, 1, 1)
      p._flyFor = '1'
      p._flyLocal = 'local.jpg'
      p._flyLayout = rf.layoutFromManifest({ W: 1200, H: 1200, x0: q.x - 600, y0: q.y - 600,
        path: [[600, 600], [650, 650]], stops: [[600, 600, 0]], img: { dark: 'base.jpg' } })
      p._flyLayout.dll = [0, 0]
    }
    const node = { nodeId, chapterId, name: (screen ? '测试站名'.repeat(4) : '站 ') + nodeId, lat: 1, lng: 1 }
    Object.assign(d, { chapter: { id: chapterId }, nodes: [node], nextNode: node,
      chapterParas: [{ kind: 'text', i: 0 }, { kind: 'game', i: 1, nodeId }] })
    dice.seat = { id: nodeId, see: true }
    p[event('run')]({ detail: { run: { enabled: true, sessionId: '1', road: { now: nodeId } } } })
    if (guide) { p._diceKit = { petKit: require('../../../pages/playrun/entry.js').petKit }; p._leadLay() }
    block.setData({ data: dice.cards[nodeId] })
  }
  async function drawAt(bottom) {
    const data = block.data.data
    // 用入口算出的站卡和宽度，只代入已导出的图片路径。
    const m = photo && data.picture ? { ...data, picture: { ...data.picture, src: 'station.png' } } : data
    const anchor = draw.tree(stop, block.data, () => null)[0]
    anchor[3] = draw.tree(card, { m, look, mapOn: false }, () => null)[0][3]
    const content = [anchor]
    if (screen) {
      const id = require('../../../pages/play/utils/story-rows.js').rowId(d.chapterParas[0], 0, true)
      content.unshift(['para', 'div', { id, class: 'chfull__para st-line dc-body' }, [['line', '#', '正文'.repeat(28)]]])
    }
    const rows = [['story', 'div', { class: 'play look-dice' }, content], ...draw.tree(corner, pet.data, () => null)]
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
    fold() { pet[petView.match(/class="rp__fold"[^>]*catchtap="(\w+)"/)[1]]() },
    recall() { pet[petView.match(/class="rp__body"[^>]*bindtap="(\w+)"/)[1]]() },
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

// 老用例保留 390 宽三种卡底位置。这里再量真实正文、长站名和已出现的带路宠物。
for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  for (const screen of [[320, 568], [320, 568, true], [360, 780], [390, 844], [430, 932]]) {
    test(look + ' ' + screen[0] + (screen[2] ? ' 有图' : '') + '：正文、长站名、两颗按钮和带路宠物', async t => {
      const r = await setup(t, look, true, screen.slice(0, 2), screen[2])
      const h = screen[1]
      r.station(4, 1)
      r.enter()
      async function measure(bottom, stall) {
        r.scroll(await r.drawAt(bottom))
        r.tick(220)
        await r.flush(stall)
        await r.drawAt(bottom)
        return tab.evaluate(() => {
          const all = s => [...document.querySelectorAll(s)]
          const rect = n => n.getBoundingClientRect()
          const visible = n => getComputedStyle(n).visibility !== 'hidden' && rect(n).bottom > 0 && rect(n).top < innerHeight
          const targets = all('.dc-picture,.dc-title,.dc-sub,.dc-result,.dc-go,.dc-body')
          const hits = []
          for (const a of all('.rp__hit,.rp__fold,.rp__cv,.rp__say').filter(visible)) {
            for (const b of targets.filter(visible)) {
              const p = rect(a), q = rect(b)
              if (p.bottom > q.top && p.top < q.bottom && p.right > q.left && p.left < q.right) hits.push(a.className + ' × ' + b.className)
            }
          }
          return { hits, foldHeight: all('.rp__fold').map(n => rect(n).height), pictures: all('.dc-picture').length, buttonHeights: all('.dc-go').map(n => rect(n).height), guide: all('.dc-pose').filter(visible).length, corner: all('.rp__cv').filter(visible).length,
            bubbles: all('.rp__say').filter(visible).length, fold: all('.rp__fold').length,
            text: all('.dc-body').filter(visible).length, buttons: all('.dc-go').length, title: rect(all('.dc-title')[0]).height,
            height: rect(all('.dc')[0]).height }
        })
      }
      for (const bottom of [h - 48, h, h + 60]) {
        for (const stall of [true, false]) {
          const q = await measure(bottom, stall)
          assert.ok(q.title > 0 && q.buttons === 2 && q.text === 1, JSON.stringify(q))
          if (screen[2]) {
            assert.equal(q.pictures, 1)
            assert.deepEqual(q.buttonHeights, [44, 44])
          }
          assert.deepEqual(q.hits, [], JSON.stringify({ bottom, stall, q }))
          if (bottom === h + 60 || screen[0] === 320) {
            assert.equal(q.corner, 1)
            assert.ok(Math.round(q.foldHeight[0]) >= 44, '正文挤窄时收起键也能点')
          }
        }
      }
      r.fold()
      assert.equal((await measure(h + 60, false)).fold, 0)
      r.recall()
      const back = await measure(h + 60, true)
      assert.equal(back.bubbles, 1)
      assert.equal(back.fold, 1)
      assert.deepEqual(back.hits, [])
      r.station(5, 2, true)
      const card = await measure(h, false)
      assert.equal(card.guide, 1)
      for (const q of [card, await measure(h + card.height * .70, true)]) {
        assert.equal(q.guide, 1)
        assert.equal(q.corner, 0, '卡上那只露出来时角落不能有第二只')
      }
      assert.equal((await measure(0, false)).corner, 1)
    })
  }
}
