'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')

// 真票夹和进场控制器，平台、分包到达时间和画布用合成数据。
function setup(t, action, late = false) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] })
  const row = { id: 31, ownerId: 4, ownerType: 1, registrationStatus: 2, paymentStatus: 2, cmsTopic: { id: 4, diceOn: true } }
  const g = { enter: { pic: 'back' }, enterTicket: { key: '_topic', row, topicId: 4, owner: '7' } }
  const sent = [], nav = [], homes = []
  const app = { globalData: g, getUserID: () => '7', getImgUrl: s => s,
    getPageSize: () => 10, getTotalPage: () => 1, sendRequest: o => sent.push(o) }
  const q = { in: () => q, select: () => q, fields: () => q, exec: f => f([]) }
  const canvas = { getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(32) }) }) }
  const wx = {
    getStorageSync: k => k === 'cy_run_progress' && action === '继续游戏' ? { 31: 2 } : '',
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas: () => canvas, createSelectorQuery: () => q,
    canvasToTempFilePath: o => o.success({ tempFilePath: 'cut' }), redirectTo: o => nav.push(o),
  }
  let def, release
  const run = (file, mocks, ask) => {
    const src = require.resolve(file), real = createRequire(src), m = {}
    const req = key => mocks[key] || real(key)
    req.async = ask
    new Function('module', 'require', 'getApp', 'Page', 'wx', readFileSync(src, 'utf8'))(m, req, () => app, p => { def = p }, wx)
    return m.exports
  }
  const wallet = run('../../subpackagePass/enter/wallet.js', {
    './ahead.js': { has: () => true, pack: async () => true, warm: async () => {} },
    './stuff.js': { early() {}, palOf: () => '' }, '../../utils/pet-choice.js': { current: () => 'peng' },
    './page-shot.js': { shot: async () => ({ canvas }), flat: async () => ({ canvas }) },
  })
  const mod = { create(p) {
    const w = wallet.create(p), home = w.home
    w.home = () => { homes.push(true); home() }
    return w
  } }
  run('../../subpackageMember/signup/index.js', {}, () => late ? new Promise(f => { release = () => f(mod) }) : Promise.resolve(mod))
  const page = { ...def, data: structuredClone(def.data), _prefetchPlay() {},
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb() } }
  const reply = completed => {
    const rows = [{ ...row, id: 32 }, { ...row, topicCompleted: completed }]
    sent.findLast(o => o.data?.owner_type === 1).success({ code: 200, data: { rows, total: 2 } })
  }
  page.onLoad({ enterBack: '1', topicId: '4' })
  reply(action === '查看记录')
  page._glass = { setCards() {}, setFlipped() {}, interrupt() {}, resume() {}, destroy() {} }
  page._glassSync()
  const tick = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate) }
  const tap = () => page.goTicket({ currentTarget: { dataset: { index: page.data.currentSwiperTicket, go: '1' } } })
  return { page, nav, homes, g, q, reply, tick, tap, release: () => release() }
}

for (const lost of [false, true]) {
  test('返场缺画布，后续查询' + (lost ? '不回调' : '仍为空') + '，首击沿用 420ms 短版', async t => {
    const { page, nav, homes, g, q, tick, tap } = setup(t, '开始游戏')
    await tick(0); await tick(500); await tick(2000)
    assert.deepEqual([homes.length, page._enterBad, page.data.enterDim], [1, 'enter 没有画布', false])
    let selector, queries = 0
    q.select = s => { selector = s; return q }
    q.exec = cb => {
      if (selector === '#enter') { queries++; if (lost) return }
      cb([])
    }
    tap(); await tick(0); await tick(419)
    assert.equal(nav.length, 0)
    await tick(1)
    const at420 = nav.length
    await tick(80); await tick(420)
    const at920 = nav.length
    await tick(19080)
    assert.deepEqual([at420, at920, nav.length, !!page.data.enterAgain, queries], [1, 1, 1, false, 0])
    assert.equal(g.enterTicket.row.id, 31)
  })
}

for (const action of ['继续游戏', '查看记录']) {
  test(action + '预取不接管返场，原票首次点击只跳一次，失败可重试', async t => {
    const { page, nav, homes, g, tick, tap } = setup(t, action)
    await tick(0)
    assert.ok(page._enter)
    await tick(2499)
    assert.ok(page.data.enterDim)
    await tick(1)
    assert.equal(page.data.enterDim, false)
    await tick(53000)
    const ticket = page.data.ticketList[page.data.currentSwiperTicket]
    assert.deepEqual([ticket.id, ticket.wGo, homes.length, nav.length], [31, action, 0, 0])
    tap(); await tick(0)
    assert.ok(page.data.enterDim && page.data.enterCut)
    tap(); await tick(420)
    assert.equal(nav.length, 1)
    assert.deepEqual([g.enterTicket.row.id, g.enterTicket.record], [31, action === '查看记录'])
    nav[0].fail()
    assert.equal(page.data.enterDim, false)
    tap(); await tick(0); await tick(420)
    assert.equal(nav.length, 2)
  })
}

for (const stop of ['超时', '隐藏', '卸载']) {
  test(stop + '后分包迟到不能重播或误撤后来的遮层', async t => {
    const { page, homes, tick, release } = setup(t, '开始游戏', true)
    if (stop === '超时') await tick(2500)
    else if (stop === '隐藏') page.onHide()
    else page.onUnload()
    assert.ok(!page._enterHome)
    if (stop !== '卸载') assert.equal(page.data.enterDim, false)
    const updates = t.mock.method(page, 'setData')
    release(); await tick(0); await tick(3000)
    assert.equal(homes.length, 0)
    if (stop === '卸载') assert.equal(updates.mock.callCount(), 0)
  })
}

test('开始游戏接管后沿用倒放自己的期限，原计时不提前撤图', async t => {
  const { page, homes, tick, release } = setup(t, '开始游戏', true)
  await tick(1000)
  release(); await tick(0)
  assert.equal(homes.length, 1)
  await tick(1500)
  assert.ok(page.data.enterDim)
  await tick(1000)
  assert.equal(page.data.enterDim, false)
})

test('倒放接管后隐藏再进，旧计时不撤查看记录的新短渐隐', async t => {
  const { page, homes, tick, reply, tap, nav } = setup(t, '开始游戏')
  await tick(0)
  assert.equal(homes.length, 1)
  await tick(2300)
  page.onHide(); page.onShow(); reply(true); await tick(0)
  tap(); await tick(0); await tick(200)
  assert.ok(page.data.enterDim && page.data.enterCut)
  await tick(220)
  assert.equal(nav.length, 1)
})

test('分包到达前手选另一张票，不能拿新票倒放', async t => {
  const { page, homes, tick, release } = setup(t, '开始游戏', true)
  page.onDeckIndex({ index: page.data.ticketList.findIndex(x => x.id === 32) })
  release(); await tick(0); await tick(2500)
  assert.equal(page.data.ticketList[page.data.currentSwiperTicket].id, 32)
  assert.equal(page.data.enterDim, false)
  assert.equal(homes.length, 0)
})

test('未接管的旧计时不能撤新短渐隐', async t => {
  const { page, tick, tap, nav, reply } = setup(t, '继续游戏')
  await tick(0); await tick(2300)
  page.onHide(); page.onShow(); reply(false)
  tap(); await tick(0); await tick(200)
  assert.ok(page.data.enterDim && page.data.enterCut)
  await tick(220)
  assert.equal(nav.length, 1)
})
