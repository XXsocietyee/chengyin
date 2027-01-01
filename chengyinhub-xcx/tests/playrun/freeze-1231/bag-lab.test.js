'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { component } = require('../story-page/mount')
const root = path.resolve(__dirname, '../../..')
const lab = require('../../../subpackagePass/play/utils/bag-lab')
const read = f => fs.readFileSync(path.join(root, f), 'utf8')
const tick = () => new Promise(resolve => setImmediate(resolve))

test('长按选项互斥，每次短按仍通过原来的背包页和底卡，正式版无实验', async t => {
  const wx0 = global.wx, pages = global.getCurrentPages
  t.after(() => { global.wx = wx0; global.getCurrentPages = pages })
  let env = 'develop', menu
  global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }),
    showActionSheet(m) { menu = m }, showToast() {} }
  const api = require('../../../subpackagePass/play/utils/theme-backpack-ops').methods({ tabsForPage: () => [] })
  const p = { data: { dice: { on: true, look: 'survival' }, themeBag: {} }, renderer: 'webview',
    setData(v) { Object.assign(this.data, v) }, refreshThemeBackpack(q) { return q } }
  global.getCurrentPages = () => [p]
  const tag = read('pages/play/index.wxml').match(/id="storyBag"[^>]*?catchlongpress="(\w+)"/)[1]
  const choose = (...choices) => {
    api[tag].call(p)
    for (const tapIndex of choices) {
      assert.ok(menu.itemList.length <= 6)
      menu.success({ tapIndex })
    }
  }
  assert.equal(api.openThemeBackpack.call(p).n, 0)
  for (const [n, keys] of [[1,[1]], [8,[5,3]], [10,[5,5,0]], [12,[5,5,2]], [0,[0]]]) {
    choose(...keys)
    assert.equal(api.openThemeBackpack.call(p).n, n)
    assert.equal(p.data.themeBackpackTab, 'items')
    const c = component(root + '/components/proto-pop/sheet/index', { maskId: 'bagMask', look: 'look--survival look-dice' })
    c.draw = () => {}
    c._origin = cb => cb({ left: 10, top: 20, width: 32, height: 32 })
    c._open()
    await tick()
    assert.equal(c.data._lab, 'q' + n)
    assert.match(c.data._cmd, /^flat\|/)
    c.gone()
  }
  const other = component(root + '/components/proto-pop/sheet/index', { maskId: 'bagMask', look: 'look--paper look-dice' })
  other.draw = () => {}
  other._origin = () => {}
  other._open()
  await tick()
  const target = { dataset: { tick: 'mask' } }
  assert.equal(other.data._lab, '')
  other.bagTick({ target, currentTarget: target })
  other.gone()
  for (const [v, renderer, look] of [['release','webview','survival'], ['trial','skyline','survival'], ['develop','webview','paper']]) {
    env = v; p.renderer = renderer; p.data.dice.look = look; menu = null
    choose()
    assert.equal(menu, null)
    assert.equal(lab.open(p), null)
  }
})

test('只延后选中的回包，仍交回同一份结果', async t => {
  const before = global.wx
  t.after(() => { global.wx = before })
  global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }) }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const n of [10, 11]) {
    const q = lab.open({ data: { dice: { on: true, look: 'survival' }, bagLab: n }, renderer: 'webview' })
    const a = {}, done = []
    const pending = [10, 11].map(i => q.reply(i, Promise.resolve(a)).then(r => { assert.equal(r, a); done.push(i) }))
    await tick()
    t.mock.timers.tick(1199)
    await tick()
    assert.deepEqual(done, [21 - n])
    t.mock.timers.tick(1)
    await Promise.all(pending)
    assert.deepEqual(done, [21 - n, n])
  }
})

test('只有 12 延后加 shm-in，原样仍等 120 毫秒', () => {
  let time, next
  const m = {}
  new Function('module', 'getDate', read('components/proto-pop/morph.wxs'))(m, () => new Date(time))
  for (const n of [0, 1, 12]) {
    const marks = [], state = {}
    time = 1000
    const inst = { getDataset: () => ({ lab: 'q' + n }), getState: () => state,
      requestAnimationFrame(f) { next = f }, addClass(k) { marks.push(k) } }
    m.exports.sheetCmd('flat|1|1,2,3,4', '', { callMethod(k, d) { marks.push(d.at) } }, inst)
    time += n === 12 ? 619 : 119
    next(); assert.deepEqual(marks, []); time++; next()
    assert.deepEqual(marks, ['shm-in', n === 12 ? 1620 : 1120])
  }
})

test('只停选中项，收起重回同一场雨、云电和渐隐', () => {
  const xml = read('pages/play/index.wxml')
  const expr = re => new Function('d', 'with(d){return (' + xml.match(re)[1] + ')}')
  const rain = expr(/change:kind="{{slines.drift}}" kind="{{([^}]+)}}"/)
  const air = expr(/<story-air [^>]*?stop="{{([^}]+)}}"/)
  const edge = expr(/class="chfull {{([^}]+)}}/)
  for (const bagLab of [0,8,9,13]) for (const themeBackpackOpen of [false, true]) {
    const d = { bagLab, themeBackpackOpen, wfxKind: 'pour', reducedMotion: false, screen: 'read',
      album: {}, playKit: {}, advancedPlay: {}, dice: {}, quiz: {}, chapterGate: {} }
    assert.equal(rain(d), themeBackpackOpen && bagLab === 8 ? '' : 'pour')
    assert.equal(!!air(d), themeBackpackOpen && bagLab === 9)
    assert.equal(!!edge(d), themeBackpackOpen && bagLab === 13)
  }
})
