'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createNetworkStatus } = require('../../utils/network-status')
const { GlassDeck } = require('../../subpackageMember/signup/glass-deck')
let page
const app = { globalData: {}, getUserID: () => 7, getImgUrl: s => s }
global.getApp = () => app
global.wx = { getStorageSync: () => '' }
global.Page = p => { page = p }
require('../../subpackageMember/signup/index')
const template = require('node:fs').readFileSync(require.resolve('../../subpackageMember/signup/index.wxml'), 'utf8')
const [mirror, front] = template.match(/<image [^>]*binderror="onCardImgErr"[^>]*>/g)
const loads = [...template.matchAll(/bindload="(\w+)" binderror="onCardImgErr"/g)].map(m => m[1])
assert.deepEqual(loads, [loads[0], loads[0]])

function setup(t, glass, shared = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const tick = ms => t.mock.timers.tick(ms)
  let emit, listeners = 0
  const net = createNetworkStatus({ onNetworkStatusChange(fn) { emit = isConnected => fn({ isConnected }) } })
  app.networkStatus = { subscribe(fn) {
    const off = net.subscribe(fn)
    listeners++
    return () => { listeners--; off() }
  } }
  const list = ['A', shared ? 'A' : 'B'].map((wImg, i) => ({ wKey: 'topic-' + (i + 31), wImg }))
  const initial = shared ? ['A'] : ['A', 'B']
  const asks = [], pending = []
  const deck = Object.assign(Object.create(GlassDeck.prototype), {
    imgs: {}, res: {}, pending: 0, index: 0, target: 0, scroll: 0,
    o: { now: Date.now, loadImage(src, cb) { asks.push(src); pending.push(cb) } },
    kick() {}, setFlipped() {}, attachImage(r) { r.hasImg = true }, destroy() { this.dead = true }
  })
  const p = { ...page, _walletOwner: '7', _glass: glass ? deck : null,
    data: { ...structuredClone(page.data), walletState: 'ready', ticketList: list, glassWant: glass, glassOn: glass },
    setData(patch) {
      for (const [path, value] of Object.entries(patch)) {
        const [a, b] = path.split('.')
        if (b) this.data[a][b] = value
        else this.data[a] = value
        if (a === 'imgBad' && !value) asks.push(list.find(x => x.wKey === b).wImg)
      }
    }
  }
  const dataset = ({ wKey, wImg }, tag = front) => ({
    fadeKey: wKey,
    coverId: tag.includes('data-cover-id="{{coverAttempt[item.wKey]}}"') ? p.data.coverAttempt?.[wKey] : undefined,
    coverSrc: tag.includes('data-cover-src="{{item.wImg}}"') ? wImg : undefined
  })
  const done = (ok, cards = list.slice(0, initial.length)) => {
    for (const card of cards) {
      if (glass) pending.shift()(ok ? { width: 4 } : null)
      else p[ok ? loads[0] : 'onCardImgErr']({ currentTarget: { dataset: dataset(card) } })
    }
    tick(0)
  }
  p.onShow()
  emit(false)
  if (glass) deck.setCards(list, 0)
  else asks.push('A', 'B')
  function exhaust() {
    done(false)
    for (const ms of [1000, 3000, 8000]) {
      emit(true); emit(false)
      tick(ms - 1)
      assert.deepEqual(asks.splice(0), initial)
      tick(1)
      done(false)
    }
    assert.deepEqual(asks.splice(0), initial)
  }
  return { p, asks, emit, tick, exhaust, done, dataset, listeners: () => listeners,
    finish: (ok, i = 0) => done(ok, [list[i]]),
    loaded: () => list.map(x => !!(glass ? deck.imgs[x.wImg].hasImg : p.data.imgOn[x.wKey]))
  }
}

for (const origin of ['旧镜面', '旧正面', '不同图源']) {
  test('普通卡带：' + origin + '的错误不能抢走正面补取', t => {
    const h = setup(t, false), card = h.p.data.ticketList[0]
    h.exhaust()
    const old = h.dataset(card)
    h.emit(true)
    const dataset = origin === '旧镜面' ? h.dataset(card, mirror) :
      origin === '旧正面' ? old : { ...h.dataset(card), coverSrc: 'B' }
    h.p.onCardImgErr({ currentTarget: { dataset } })
    h.finish(true); h.tick(90000)
    assert.deepEqual(h.loaded(), [true, false])
    assert.equal(h.p.data.imgBad[card.wKey], false)
    assert.deepEqual(h.asks, ['A'])
  })
}

for (const late of [false, true]) {
  test('画布：同图换票取消补取，旧回调在再次联网' + (late ? '后' : '前') + '到达', t => {
    const h = setup(t, true, true)
    h.exhaust(); h.emit(true)
    h.p._glass.jump(1); h.p.onDeckIndex({ index: 1 })
    if (!late) h.finish(true)
    assert.deepEqual(h.asks, ['A'])
    h.emit(false); h.emit(true)
    assert.deepEqual(h.asks, ['A', 'A'])
    if (late) h.finish(true)
    assert.deepEqual(h.loaded(), [false, false])
    h.finish(true, 1); h.emit(false); h.emit(true)
    assert.equal(h.loaded()[1], true)
    assert.equal(h.p.data.currentSwiperTicket, 1)
    assert.deepEqual(h.asks, ['A', 'A'])
  })
}

for (const glass of [true, false]) {
  const mode = glass ? '画布' : '普通卡带'
  test(mode + '：原重试耗尽后，恢复在线只补当前票一次', t => {
    const h = setup(t, glass)
    h.exhaust()
    h.emit(true); h.emit(true); h.emit(false); h.emit(true)
    assert.deepEqual(h.asks, ['A'])
    h.finish(true)
    h.tick(90000)
    h.emit(false); h.emit(true)
    assert.deepEqual(h.loaded(), [true, false])
    assert.deepEqual(h.asks, ['A'])
    assert.equal(h.p.data.currentSwiperTicket, 0)
  })
  test(mode + '：补取失败不循环，下一次断网恢复再补一次', t => {
    const h = setup(t, glass)
    h.exhaust(); h.emit(true)
    h.finish(false)
    h.emit(true); h.tick(90000)
    assert.deepEqual(h.asks, ['A'])
    assert.deepEqual(h.loaded(), [false, false])
    h.emit(false); h.emit(true)
    assert.deepEqual(h.asks, ['A', 'A'])
    h.finish(true)
    assert.deepEqual(h.loaded(), [true, false])
  })
  test(mode + '：补取途中换票再换回，下一次恢复仍能补', t => {
    const h = setup(t, glass)
    h.exhaust(); h.emit(true)
    h.p.onDeckIndex({ index: 1 }); h.p.onDeckIndex({ index: 0 })
    h.finish(false)
    h.asks.length = 0
    h.emit(false); h.emit(true)
    assert.deepEqual(h.asks, ['A'])
  })
  test(mode + '：恢复前已换票，只补新的当前票', t => {
    const h = setup(t, glass)
    h.exhaust()
    if (glass) h.p._glass.jump(1)
    h.p.onDeckIndex({ index: 1 })
    h.emit(true)
    assert.deepEqual(h.asks, ['B'])
    h.finish(true, 1)
    assert.deepEqual(h.loaded(), [false, true])
    assert.equal(h.p.data.currentSwiperTicket, 1)
  })
  test(mode + '：账号不符或没有封面不补取', t => {
    const h = setup(t, glass)
    h.exhaust()
    h.p._walletOwner = '8'
    h.emit(true); h.emit(false)
    h.p._walletOwner = '7'
    h.p.data.ticketList[0].wImg = ''
    h.emit(true)
    assert.deepEqual(h.asks, [])
  })
  test(mode + '：已成功不重取', t => {
    const h = setup(t, glass)
    h.done(true); h.emit(true); h.tick(90000)
    assert.deepEqual(h.loaded(), [true, true])
    assert.deepEqual(h.asks, ['A', 'B'])
  })
  test(mode + '：隐藏退订，重显回放在线不触发', t => {
    const h = setup(t, glass)
    h.exhaust(); h.p.onHide(); h.emit(true)
    assert.equal(h.listeners(), 0)
    h.p._refreshOnShow = false
    h.p.onShow(); h.p.onShow()
    assert.equal(h.listeners(), 1)
    assert.deepEqual(h.asks, [])
    h.p.onUnload()
    assert.equal(h.listeners(), 0)
  })
  for (const action of ['隐藏', '退出', '换票再换回', '换账号']) {
    test(mode + '：' + action + '后拒绝迟到的封面', t => {
      const h = setup(t, glass)
      h.exhaust(); h.emit(true)
      assert.deepEqual(h.asks, ['A'])
      if (action === '隐藏') h.p.onHide()
      else if (action === '退出') h.p.onUnload()
      else if (action === '换账号') h.p._walletOwner = '8'
      else { h.p.onDeckIndex({ index: 1 }); h.p.onDeckIndex({ index: 0 }) }
      h.finish(true)
      assert.deepEqual(h.loaded(), [false, false])
    })
  }
}
