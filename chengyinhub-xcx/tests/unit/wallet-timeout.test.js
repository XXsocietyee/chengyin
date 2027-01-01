'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const load = require('node:module').createRequire(require.resolve('../../subpackagePass/enter/wallet.js'))

// 实跑 short、beside 和 warm，只控制平台回调、画布和时钟。
function setup(t, block) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const calls = [], app = { globalData: {}, getUserID: () => '7' }
  const list = [31, 32].map(id => ({ id, wKey: String(id), ownerId: 4, kind: 'topic', wSoft: 'STARDUST', wGo: '继续游戏' }))
  const page = {
    _walletOwner: '7', _topic: { list }, data: { ticketList: list, currentSwiperTicket: 0 },
    setData(o) { Object.assign(this.data, o) },
    _enterLift() {}, _enterBar() {}, _enterDrop(retry) { if (retry) calls.push('retry') },
  }
  let resume
  const hold = (key, done) => {
    if (key === block) { block = null; resume = done } else done()
  }
  const q = { in: () => q, select: () => q, fields: () => q, exec: f => hold('query', () => f([])) }
  const canvas = { width: 390, getContext: () => ({
    drawImage() {}, fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8Array(32) }),
  }) }
  const wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createSelectorQuery: () => q, createOffscreenCanvas: () => canvas,
    canvasToTempFilePath: o => hold(o.fileType, () => o.success({ tempFilePath: o.fileType })),
    redirectTo: () => calls.push('redirect'),
  }
  const run = (file, req) => {
    const m = {}
    new Function('module', 'require', 'wx', 'getApp', readFileSync(load.resolve(file), 'utf8'))(m, req, wx, () => app)
    return m.exports
  }
  const req = key => load(key)
  req.async = path => new Promise(f => hold(path.endsWith('/warm.js') ? 'warm' : 'play', () => f([])))
  const ahead = run('./ahead.js', req)
  const mocks = { '../../utils/pet-choice.js': { current: () => 'peng' }, './ahead.js': ahead, './page-shot.js': { flat: async () => ({ canvas }) } }
  const wallet = run('./wallet.js', key => mocks[key] || load(key)).create(page)
  const tick = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate) }
  const go = async () => { wallet.go('play', () => calls.push('plain')); await tick(0) }
  return { app, page, wx, wallet, calls, tick, go, release: () => resume() }
}

test('正文包上次一直没回话：点重试发起新请求，不等旧回调；旧回调不能再开一次', async t => {
  const { app, page, calls, tick, go, release } = setup(t, 'play')
  await go(); await tick(20000)
  assert.deepEqual(calls, ['retry'])
  await go(); await tick(420)
  assert.deepEqual(calls, ['retry', 'redirect'])
  assert.equal(app.globalData.enterTicket.row.id, 31)
  release(); await tick(1000)
  assert.deepEqual(calls, ['retry', 'redirect'])
  assert.equal(page.data.currentSwiperTicket, 0)
})

// 跑故事页代码没回话：图已经盖上了，照样带着它换页（退回普通开页是「加载中」和黑屏）
test('票夹短版：warm 无回调，带着盖着的图换页，迟到不再开一次', async t => {
  const { app, page, calls, tick, go, release } = setup(t, 'warm')
  await go()
  assert.equal(!!page.data.enterDim, true)
  await tick(2999)
  assert.deepEqual(calls, [])
  await tick(1)
  assert.deepEqual(calls, ['redirect'])
  assert.equal(app.globalData.enterTicket.row.id, 31)
  assert.equal(page.data.enterDim, true, '换页以前图不撤')
  release()
  await tick(420)
  assert.deepEqual(calls, ['redirect'])
})

for (const stage of ['query', 'jpg', 'png', 'play']) {
  test('票夹短版：' + stage + ' 无回调能退出，迟到不重开，重试仍是原票', async t => {
    const { app, page, wallet, calls, tick, go, release } = setup(t, stage)
    const expected = stage === 'play' ? ['retry'] : ['plain']
    await go()
    assert.equal(!!page.data.enterDim, false)
    await tick(stage === 'play' ? 19999 : 2999)
    assert.deepEqual(calls, [])
    await tick(1)
    assert.deepEqual(calls, expected)
    assert.ok(!wallet.busy && !page.data.enterDim && !app.globalData.enterTicket)
    release()
    await tick(0)
    await tick(420)
    assert.deepEqual(calls, expected)
    await go()
    await tick(419)
    assert.deepEqual(calls, expected)
    await tick(1)
    assert.deepEqual(calls, [...expected, 'redirect'])
    assert.equal(app.globalData.enterTicket.row.id, 31)
    assert.equal(app.globalData.enterTicket.near, 'png')
  })
}

for (const stage of ['jpg', 'png', 'warm']) {
  for (const cancel of ['换票再切回', '换人', '离页']) {
    test('票夹短版：' + stage + ' 时' + cancel + '，超时和迟到都不开页', async t => {
      const { app, page, wallet, calls, tick, go, release } = setup(t, stage)
      await go()
      if (cancel === '换票再切回') { page.data.currentSwiperTicket = 1; wallet.check(); page.data.currentSwiperTicket = 0 }
      if (cancel === '换人') app.getUserID = () => '8'
      if (cancel === '离页') { page._hidden = true; wallet.off(); page._hidden = false }
      await tick(3000)
      release()
      await tick(0)
      await tick(420)
      assert.deepEqual(calls, [])
      assert.ok(!wallet.busy && !page.data.enterDim && !app.globalData.enterTicket)
    })
  }
}

for (const [platform, renderer, label, dark] of [
  ['android', '', '继续游戏', true], ['ohos', '', '继续游戏', true],
  ['android', 'webview', '继续游戏', true], ['ios', 'skyline', '继续游戏', false],
  ['android', 'skyline', '继续游戏', false], ['android', 'webview', '查看记录', false],
  ['android', 'webview', '开始游戏', false],
]) test([platform, renderer || '冷开', label, dark ? '淡黑交接' : '原票交接'].join(' '), async t => {
  const { app, page, wx, calls, tick, go } = setup(t)
  const run = load('./run.js')
  app._playRenderer = renderer
  wx.getDeviceInfo = () => ({ platform })
  page.data.ticketList[0].wGo = label
  await go()
  assert.ok(page.data.enterCut && page.data.enterDim)
  assert.equal(!!page.data.enterPic, !dark)
  await tick(399)
  assert.deepEqual(calls, [])
  await tick(21)
  assert.deepEqual(calls, ['redirect'])
  const note = run.take()
  assert.equal(!!app.globalData.enter.pic, !dark)
  assert.equal(!!note.pic, !dark)
  if (dark) assert.ok(!note.card && !note.tint)
  assert.equal(app.globalData.enterTicket.row.id, 31)
})

test('续玩淡黑中换账号，不跳转，不留黑罩', async t => {
  const { app, page, calls, tick, go } = setup(t)
  app._playRenderer = 'webview'
  await go()
  app.getUserID = () => '8'
  await tick(420)
  assert.deepEqual(calls, [])
  assert.ok(!page.data.enterDim && !app.globalData.enterTicket)
})

test('单张续玩不依赖票面截图，换页失败撤黑罩并清交接', async t => {
  const { app, page, wx, calls, tick, go } = setup(t)
  app._playRenderer = 'webview'
  page.data.ticketList.length = 1
  wx.createOffscreenCanvas = () => calls.push('canvas')
  wx.canvasToTempFilePath = () => calls.push('file')
  wx.redirectTo = o => { calls.push('redirect'); o.fail() }
  await go()
  await tick(420)
  assert.deepEqual(calls, ['redirect'])
  assert.ok(!page.data.enterDim && !app.globalData.enter && !app.globalData.enterTicket)
  assert.equal(load('./run.js').take(), null)
})

test('WebView 点继续后仍在原票等节点和局状态，按钮有进度，换页只交接本局一次', async t => {
  const { app, page, calls, tick, go, wallet } = setup(t)
  app._playRenderer = 'webview'
  const asks = [], bar = []
  page._enterBar = n => bar.push(n)
  app.sendRequest = o => asks.push(o)
  wallet.peek()
  await tick(0)
  assert.equal(asks.length,0)
  await go()
  assert.equal(asks[0]?.url,'/api/play/nodes')
  assert.ok(!page.data.enterDim)
  await tick(700)
  assert.deepEqual(calls,[])
  asks[0].success({code:200,data:{routeState:{sessionId:63}}})
  await tick(0)
  assert.equal(asks[1].url,'/api/play/check/run/state')
  assert.equal(asks[1].data.sessionId,63)
  assert.ok(!page.data.enterDim && bar.at(-1)>20)
  asks[1].success({code:200,data:{sessionId:63}})
  await tick(0)
  assert.ok(page.data.enterDim && page.data.enterBack)
  await tick(420)
  assert.deepEqual(calls,['redirect'])
  const g = app.globalData
  assert.equal((await g.recordSoon.state).data.sessionId,63)
  assert.ok(g.enter.back && !g.enter.pic)
  assert.equal(asks.length,2)
  load('./run.js').take()
})

test('续玩等进度时切换登录代次，旧结果不换页不留下交接', async t => {
  const { app, page, calls, tick, go } = setup(t)
  app._playRenderer = 'webview'
  let reply
  app.sendRequest = o => { reply = o.success }
  await go()
  app._loginEpoch = 1
  reply({code:200,data:{routeState:{sessionId:63}}})
  await tick(0); await tick(420)
  assert.deepEqual(calls,[])
  assert.ok(!page.data.enterDim && !app.globalData.recordSoon)
})

test('交接只用当前章的静态底图，慢字体不挡先画底图，城市沿用实底', async () => {
  const req = key => load(key)
  const fonts = [], images = [], seen = []
  let release
  req.async = async key => {
    if (key.endsWith('/fonts.js')) return { loadFonts(style) {
      fonts.push(style)
      return new Promise(resolve=>{release=resolve})
    } }
    if (key.endsWith('/look.js')) return { prepare(world, look, weather) {
      images.push([look.style,look.palette,weather])
      return 'wxfile://tmp/background.jpg'
    } }
    return load(key)
  }
  const m = {}
  new Function('module','require',readFileSync(load.resolve('./ahead.js'),'utf8'))(m,req)
  for (const style of ['SURVIVAL','PAPER','STARDUST','CYBER']) {
    const record = {
      nodes:Promise.resolve({data:{look:{style,weathers:['','RAIN']},chapters:[{id:1},{id:2,atmospherePreset:'BLUE'}]}}),
      state:Promise.resolve({data:{road:{chapterId:2}}})
    }
    const job = m.exports.prepare(style,record,()=>true,()=>{},bg=>seen.push(bg))
    await new Promise(setImmediate)
    assert.equal(fonts.at(-1),style.toLowerCase())
    assert.ok(seen.at(-1)?.startsWith(m.exports.color(style,'BLUE')))
    if (style === 'CYBER') assert.doesNotMatch(seen.at(-1),/url/)
    else {
      assert.match(seen.at(-1),/wxfile:.*background.jpg/)
      assert.deepEqual(images.at(-1).slice(0,2),[style,'BLUE'])
    }
    let ready = false
    job.then(() => { ready = true })
    await new Promise(setImmediate)
    assert.ok(ready, '手写字没回来也该放行')
    release()
    await job
  }
  assert.equal(images.length,3)
  assert.equal(images[0][2],'RAIN')
})

test('预取没回调，交接主题底色但不把未完成请求交给正文等', async t => {
  const { app, page, calls, tick, go } = setup(t)
  app._playRenderer = 'webview'
  let late
  app.sendRequest = o => { late = o.success }
  await go()
  assert.equal(typeof late,'function')
  await tick(3000)
  await tick(420)
  assert.deepEqual(calls,['redirect'])
  assert.match(app.globalData.enter.back,/^#[0-9a-f]{6}/i)
  assert.ok(!app.globalData.recordSoon?.nodes)
  late({code:200,data:{routeState:{sessionId:7}}})
  await tick(0)
  assert.ok(!app.globalData.recordSoon?.state)
  assert.equal(page.data.enterBack,app.globalData.enter.back)
  load('./run.js').take()
})
