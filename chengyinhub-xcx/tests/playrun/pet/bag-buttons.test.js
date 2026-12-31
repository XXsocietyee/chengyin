'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const panel = require('../../../pages/playrun/components/panel-items/index.js')

const run = { enabled: true, sessionId: '11', stateVersion: 1, road: { now: 1 }, items: [], zero: [], answers: [] }
const view = { topicId: 7, sessionId: 11, version: 1, status: 'ACTIVE', inventoryEnabled: true,
  contents: [{ kind: 'ITEM', id: 'sample', name: '△', quantity: 2, stat: 'HP', delta: 1 }] }
const prize = itemId => ({ ...view, status: 'COMPLETED', pending: { same: { itemId, name: '○', quantity: 1 } },
  allowedActions: [{ operation: 'RECEIVE', contentId: 'same' }] })

async function setup(initial = view, slow, plain) {
  const p = rig.page({ topicId: 7, themeBackpackOpen: true, dice: { on: !plain }, carol: plain === 'carol' })
  const posts = []
  const read = data => { p.reply = { code: 200, data }; return p.refreshThemeBackpack() }
  const req = (_, method, data) => {
    if (method === 'GET') return Promise.resolve(p.reply)
    posts.push(data)
    return Promise.resolve(p.result || { netFail: true })
  }
  Object.assign(p, rig.kit.methods(req), { _playOwner: 'a', _isPlayAccountCurrent: () => true,
    _routeState: { sessionId: '11', version: 1 }, _showGains() {} })
  const release = slow && delay(p, req)
  if (!plain) p._applyBagRun(run, panel)
  assert.ok(await read(initial))
  return { p, posts, read, release, use: () => p._themeCommand('USE', 'sample') }
}

// 在渲染时取出绑定和数据，点击时不再读页面。
function button(p, claim = false, index = 0) {
  const name = claim ? 'confirmThemePendingClaim' : 'retryThemeBagAction'
  const buttons = rig.bagTree(p).flat(Infinity).filter(x => x[claim ? 'bindtap' : 'bind:action'] === name)
  if (claim) assert.equal(buttons.length, 1)
  const a = buttons[index]
  assert.ok(a)
  const dataset = claim ? { claimEpoch: a['data-claim-epoch'] } : { retryEpoch: a['data-retry-epoch'] }
  const epoch = Object.values(dataset)[0]
  assert.match(epoch, /^[cr][0-9]+$/)
  return () => p[name]({ currentTarget: { dataset }, detail: {} })
}

function delay(p, req) {
  const file = rig.at('pages/play/utils/theme-backpack.js')
  const local = require('node:module').createRequire(file), mod = {}
  let release
  const wait = new Promise(resolve => { release = resolve })
  // 只让按钮动作晚到。库存读取和命令在独立分包，须先完成才能生成重试按钮。
  local.async = id => (id.endsWith('/theme-backpack-acts.js') ? wait : Promise.resolve()).then(() => local(id))
  new Function('require', 'module', require('node:fs').readFileSync(file, 'utf8'))(local, mod)
  Object.assign(p, mod.exports.methods(req))
  return release
}

test('分包晚到，同一物品的新操作拒绝旧重试', async () => {
  const { p, release, use, posts } = await setup(view, true)
  await use()
  const late = button(p)()
  await Promise.resolve()
  p.result = { code: 200, data: { ...view, version: 2 } }
  await use()
  assert.deepEqual(posts[1], posts[0])
  p.result = null
  await use()
  assert.notEqual(posts[2].actionId, posts[0].actionId)
  release()
  await late
  assert.equal(posts.length, 3)
  const retry = button(p)
  await Promise.all([retry(), retry()])
  await retry()
  assert.equal(posts.length, 4)
  assert.deepEqual(posts[3], posts[2])
})

for (const reopen of [false, true]) test('领取键相同但物品变了，旧确认失效，重开=' + reopen, async () => {
  const { p, read, posts } = await setup(prize('one'))
  await p.openThemePendingClaim('same')
  const old = button(p, true)
  await read(prize('two'))
  if (reopen) await p.openThemePendingClaim('same')
  await old()
  assert.equal(posts.length, 0)
  if (!reopen) await p.openThemePendingClaim('same')
  const confirm = button(p, true)
  await read(prize('two'))
  await Promise.all([confirm(), confirm()])
  assert.equal(posts.length, 1)
  assert.equal(posts[0].operation, 'RECEIVE')
  await confirm()
  assert.equal(posts.length, 1)
  const retry = button(p, false, 1)
  p.result = { code: 200, data: { ...prize('two'), version: 2, pending: {} } }
  await retry()
  await retry()
  assert.deepEqual(posts, [posts[0], posts[0]])
  assert.equal(p.data.themePendingClaim, null)
})

for (const back of ['11', '12']) test('局号缺失期间收到别局状态与迟到回执，恢复到' + back, async () => {
  const { p, posts, use } = await setup()
  let finish
  p.result = new Promise(resolve => { finish = resolve })
  const sent = use()
  p.setData({ themeItemDetail: p.data.themeBag.items[0] })
  p._routeState.sessionId = ''
  p._applyBagRun({ ...run, sessionId: '12' }, panel)
  assert.deepEqual(p.data.themeBag.items, [])
  assert.equal(p.data.themeItemDetail, null)
  finish({ code: 200, data: { ...view, version: 2 } })
  await sent
  assert.deepEqual(p.data.themeBag.items, [])
  assert.equal(await p.refreshThemeBackpack(), false)
  const retry = button(p)
  p._routeState.sessionId = back
  p._applyBagRun({ ...run, sessionId: back }, panel)
  await retry()
  assert.deepEqual(posts, back === '11' ? [posts[0], posts[0]] : [posts[0]])
  assert.equal(p._themePending, null)
})

test('缺局号时迟到的读取与别局投影都不能带回旧物品，断网后同局可重试', async () => {
  const { p, posts, use } = await setup()
  await use()
  const retry = button(p)
  let finish
  p.reply = new Promise(resolve => { finish = resolve })
  const read = p.refreshThemeBackpack()
  p._routeState.sessionId = ''
  p._applyThemeView({ ...view, sessionId: 12 })
  assert.deepEqual(p.data.themeBag.items, [])
  finish({ code: 200, data: view })
  assert.equal(await read, false)
  await retry()
  assert.equal(posts.length, 1)
  assert.deepEqual(p.data.themeBag.items, [])
  p._routeState.sessionId = '11'
  await retry()
  assert.deepEqual(posts, [posts[0], posts[0]])
})

test('缺少渲染代次或换登录后不执行', async () => {
  const { p, posts } = await setup(prize('one'))
  await p.openThemePendingClaim('same')
  const confirm = button(p, true)
  const empty = { currentTarget: { dataset: {} } }
  await p.confirmThemePendingClaim(empty)
  assert.equal(posts.length, 0)
  await confirm()
  const retry = button(p, false, 1)
  await p.retryThemeBagAction(empty)
  p._playLoginContext = { generation: 2 }
  await retry()
  assert.equal(posts.length, 1)
})

for (const method of ['GET', 'POST']) test('缺局号时' + method + '回了别局数据，只留本局操作', async () => {
  const { p, posts, use } = await setup()
  let finish
  const reply = new Promise(resolve => { finish = resolve })
  if (method === 'GET') { await use(); p.reply = reply }
  else p.result = reply
  const late = method === 'GET' ? p.refreshThemeBackpack() : use()
  p._routeState.sessionId = ''
  finish({ code: 200, data: { ...view, sessionId: 12 } })
  assert.equal(await late, false)
  assert.deepEqual(p.data.themeBag.items, [])
  p._routeState.sessionId = '11'
  p.result = null
  await button(p)()
  assert.deepEqual(posts, [posts[0], posts[0]])
})

for (const plain of [false, true]) for (const claim of [false, true]) {
  test((plain ? '普通转掷骰' : '掷骰转普通') + (claim ? '领取' : '重试') + '只认当时的入口', async () => {
    const { p, read, use, posts } = await setup(claim ? prize('one') : view, false, plain)
    const prepare = async mode => {
      p.result = null
      if (claim) await p.openThemePendingClaim('same')
      else await use()
      const n = posts.length
      const name = claim ? 'confirmThemePendingClaim' : 'retryThemeBagAction'
      if (!mode) await p[name]({ detail: {} })
      assert.equal(posts.length, n)
      return capture(p, claim)
    }
    const old = await prepare(plain)
    p.result = { code: 200, data: { ...view, version: 2 } }
    assert.ok(await old())
    if (!plain) p._applyBagRun(null)
    p.setData({ dice: { on: plain } })
    if (plain) p._applyBagRun(run, panel)
    assert.ok(await read({ ...(claim ? prize('two') : view), version: 3 }))
    const current = await prepare(!plain)
    const n = posts.length
    await old()
    assert.equal(posts.length, n)
    p.result = { code: 200, data: { ...view, version: 4 } }
    await Promise.all([current(), current()])
    assert.equal(posts.length, n + 1)
    if (!claim) assert.deepEqual(posts[n], posts[n - 1])
  })
}

test('同局两次领取之间换物，同键的旧按钮不能再领', async () => {
  const { p, posts, read } = await setup(prize('one'))
  await p.openThemePendingClaim('same')
  const old = button(p, true)
  p.result = { code: 200, data: { ...prize('two'), version: 2 } }
  assert.ok(await old())
  await p.openThemePendingClaim('same')
  const now = button(p, true)
  await read(p.result.data)
  await old()
  assert.equal(posts.length, 1)
  p.result = { code: 200, data: { ...view, version: 3 } }
  assert.ok(await now())
  assert.equal(posts.length, 2)
  assert.notEqual(posts[0].actionId, posts[1].actionId)
})

// 从模板捕获整份 dataset，重试还要经过原组件的 action 事件。
function capture(p, claim) {
  const a = rig.bagTree(p).flat(Infinity).find(x => claim ? x.bindtap === 'confirmThemePendingClaim'
    : x['bind:action'] === 'retryThemeBagAction')
  const dataset = Object.fromEntries(Object.entries(a).filter(([k]) => k.startsWith('data-'))
    .map(([k, v]) => [k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]))
  return () => {
    let name = a.bindtap
    if (!claim) {
      const c = rig.mount('components/cy/inline-error/index.js', { action: a.action })
      const tap = c.tree().flat(Infinity).find(x => x.bindtap === 'onAction')
      c[tap.bindtap]()
      name = a['bind:' + c.events[0][0]]
    }
    return p[name]({ type: claim ? 'tap' : 'action', currentTarget: { dataset }, detail: {} })
  }
}

function lifecycle(p) {
  const previous = global.Page
  let page
  global.Page = value => { page = value }
  try {
    const file = rig.at('pages/play/index.js')
    delete require.cache[file]
    require(file)
  } finally { global.Page = previous }
  for (const [name, fn] of Object.entries(page)) {
    if (['onHide', 'onShow', '_suspendForeground'].includes(name)) p[name] = fn
    else if (typeof fn === 'function' && !p[name]) p[name] = () => {}
  }
  p._playMember = () => p._playOwner
  p.data.chapStory = { show: false }
}

for (const claim of [true, false]) {
  const title = '掷骰' + (claim ? '领取' : '重试')
  for (const step of ['隐藏', '返回', '关闭', '重开', '重绘']) test(title + '等待分包期间' + step, async () => {
    const { p, posts, use, release } = await setup(claim ? prize('one') : view, true)
    const open = () => rig.kit.methods().openThemePendingClaim.call(p, 'same')
    if (claim) await open()
    else await use()
    const count = posts.length
    const late = capture(p, claim)()
    await Promise.resolve()
    if (step === '隐藏' || step === '返回') {
      lifecycle(p)
      p.onHide()
      assert.ok(p._themeHidden)
      if (step === '返回') p.onShow()
    } else if (step === '重绘') {
      p._applyThemeView(p._themeRaw)
    } else {
      if (claim) p.closeThemePendingClaim()
      else p.closeThemeBackpack()
      if (step === '重开') {
        if (claim) await open()
        else { p.reply = { netFail: true }; await p.openThemeBackpack() }
      }
    }
    release()
    await late
    if (step !== '重绘') {
      assert.equal(posts.length, count)
      if (step === '隐藏') p.onShow()
      if (step === '关闭') {
        if (claim) await open()
        else { p.reply = { netFail: true }; await p.openThemeBackpack() }
      }
      const current = capture(p, claim)
      await Promise.all([current(), current()])
    }
    assert.equal(posts.length, count + 1)
    if (claim) assert.equal(posts[0].operation, 'RECEIVE')
    else assert.equal(posts[1], posts[0])
  })
}

test('掷骰领取和两处重试只传各自的单个代次', async () => {
  const { p } = await setup(prize('one'))
  await p.openThemePendingClaim('same')
  const fields = () => rig.bagTree(p).flat(Infinity).filter(a => a.bindtap === 'confirmThemePendingClaim' ||
    a['bind:action'] === 'retryThemeBagAction').map(a => Object.keys(a).filter(k => k.startsWith('data-')))
  assert.deepEqual(fields(), [['data-claim-epoch']])
  await capture(p, true)()
  assert.deepEqual(fields(), [['data-retry-epoch'], ['data-retry-epoch'], ['data-claim-epoch']])
})

for (const claim of [false, true]) {
  const title = '掷骰' + (claim ? '确认' : '重试')
  for (const step of ['关闭中', '重开', '隐藏', '返回', '重绘']) test(title + '旧按钮首次送达：' + step, async () => {
    const { p, posts, use, release } = await setup(claim ? prize('one') : view, true)
    const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
    bag.selectOwnerComponent = () => p
    bag._attached = true
    const host = () => rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')[1]
    const draw = () => bag.setData({ show: host().show })
    draw()
    assert.ok(p._panelKey)
    const open = () => rig.kit.methods().openThemePendingClaim.call(p, 'same')
    if (claim) { await open(); draw() }
    else await use()
    const before = posts.length, old = capture(p, claim)
    const reopen = async () => {
      if (claim) await open()
      else { p.reply = { netFail: true }; await p.openThemeBackpack() }
      draw()
    }
    if (step === '关闭中' || step === '重开') {
      if (claim) p.closeThemePendingClaim()
      else {
        bag.onClose()
        p[host()['bind:' + bag.events.shift()[0]]]()
      }
      draw()
      if (!claim) assert.ok(bag.data.sheetOn && bag.data.sheetOut)
      if (step === '重开') await reopen()
    } else if (step === '重绘') p._applyThemeView(p._themeRaw)
    else {
      lifecycle(p)
      p.onHide()
      if (step === '返回') p.onShow()
    }
    const late = old()
    release()
    await late
    if (step !== '重绘') {
      assert.equal(posts.length, before)
      if (step === '关闭中') await reopen()
      if (step === '隐藏') p.onShow()
      const now = capture(p, claim)
      await Promise.all([now(), now()])
    }
    assert.equal(posts.length, before + 1)
    if (claim) assert.equal(posts[0].operation, 'RECEIVE')
    else assert.equal(posts[1], posts[0])
  })
}

test('掷骰领取层收起时不能借背包的新代次重试', async () => {
  const { p, posts } = await setup(prize('one'))
  await p.openThemePendingClaim('same')
  await capture(p, true)()
  const old = button(p, false, 1)
  p.closeThemePendingClaim()
  await old()
  const sheet = rig.bagTree(p).flat(Infinity).filter(a => a['bind:action'] === 'retryThemeBagAction')[1]
  const dataset = { retryEpoch: sheet['data-retry-epoch'] }
  await p[sheet['bind:action']]({ currentTarget: { dataset }, detail: {} })
  assert.equal(posts.length, 1)
  const now = capture(p, false)
  await Promise.all([now(), now()])
  assert.deepEqual(posts, [posts[0], posts[0]])
})

for (const plain of [true, 'carol']) for (const claim of [false, true]) {
  test((plain === true ? '普通' : '圣诞') + (claim ? '确认' : '重试') + '保留原按钮与转发', async () => {
    const { p, posts, use, release } = await setup(claim ? prize('one') : view, true, plain)
    if (claim) await rig.kit.methods().openThemePendingClaim.call(p, 'same')
    else await use()
    const buttons = rig.bagTree(p).flat(Infinity).filter(a => a.bindtap === 'confirmThemePendingClaim' ||
      a['bind:action'] === 'retryThemeBagAction')
    assert.ok(buttons.length)
    for (const a of buttons) assert.deepEqual(Object.keys(a).filter(k => k.startsWith('data-')), [])
    const tap = capture(p, claim)
    const delayed = tap()
    release()
    await delayed
    await tap()
    assert.equal(posts.length, claim ? 2 : 3)
    assert.ok(posts.every(x => x === posts[0]))
    assert.doesNotMatch(JSON.stringify(p.sets), /epoch/i)
  })
}

for (const plain of [true, false]) for (const method of ['GET', 'POST']) {
  test((plain ? '普通转掷骰' : '掷骰转普通') + method + '旧回包不能更新新背包', async () => {
    const { p, posts, use, read } = await setup(view, false, plain)
    let finish
    const wait = new Promise(resolve => { finish = resolve })
    p.result = p.reply = wait
    const late = method === 'GET' ? p.refreshThemeBackpack() : use()
    if (!plain) p._applyBagRun(null)
    p.setData({ dice: { on: plain } })
    if (plain) p._applyBagRun(run, panel)
    assert.ok(await read({ ...view, version: 2 }))
    finish({ code: 200, data: { ...view, version: 3, contents: [] } })
    assert.equal(await late, false)
    assert.equal(p.data.themeBag.version, 2)
    assert.equal(p.data.themeBag.items.length, 1)
    assert.equal(posts.length, method === 'GET' ? 0 : 1)
    assert.ok(!p._themePending && !p.data.themeBagBusy)
  })
}

for (const carol of [false, true]) for (const plain of [false, true]) for (const claim of [false, true]) {
  test((carol ? '圣诞' : '普通') + (plain ? '切入掷骰' : '从掷骰返回') + (claim ? '确认' : '重试') + '等分包', async () => {
    const { p, posts, read, use, release } = await setup(claim ? prize('a') : view, true, plain && (carol ? 'carol' : true))
    const prepare = () => claim ? rig.kit.methods().openThemePendingClaim.call(p, 'same') : use()
    await prepare()
    const old = capture(p, claim)
    const late = old()
    await Promise.resolve()
    if (!plain) p._applyBagRun(null)
    p.setData({ dice: { on: plain } })
    p.setData({ carol: !plain && carol })
    if (plain) p._applyBagRun(run, panel)
    assert.ok(await read(claim ? prize('b') : view))
    await prepare()
    const count = posts.length
    const now = capture(p, claim)
    release()
    await late
    await old()
    assert.equal(posts.length, count)
    await Promise.all([now(), now()])
    assert.equal(posts.length, count + 1)
    if (!claim) assert.equal(posts[count], posts[count - 1])
  })
}

test('缺号时已挂载背包关闭，恢复后重开只能用新按钮重试原号', async () => {
  const { p, use, posts } = await setup()
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p
  bag._attached = true
  const draw = () => {
    const props = rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')[1]
    bag.setData({ show: props.show, bag: props.bag })
  }
  draw()
  await use()
  const old = capture(p, false)
  p._routeState.sessionId = ''
  p._applyBagRun({ ...run, sessionId: '12' }, panel)
  draw()
  assert.deepEqual(p.data.themeBag.items, [])
  await old()
  draw()
  assert.equal(p.data.themeBackpackOpen, false)
  p._routeState.sessionId = '11'
  p._applyBagRun(run, panel)
  p.reply = { netFail: true }
  await p.openThemeBackpack()
  draw()
  await old()
  assert.equal(posts.length, 1)
  const current = capture(p, false)
  await Promise.all([current(), current()])
  assert.deepEqual(posts, [posts[0], posts[0]])
})

for (const on of [false, true]) {
  test('首次读取未回包，未开包切换后返回，初始掷骰=' + on, async t => {
    const file = rig.at('pages/play/utils/dice-run.js')
    const local = require('node:module').createRequire(file), mod = {}
    local.async = async () => ({ loadFonts() {} })
    new Function('require', 'module', require('node:fs').readFileSync(file, 'utf8'))(local, mod)
    const app = global.getApp, info = wx.getWindowInfo
    t.after(() => { global.getApp = app; wx.getWindowInfo = info })
    global.getApp = () => ({ globalData: {}, getAuthorization: () => false })
    wx.getWindowInfo = () => ({ windowHeight: 750, windowWidth: 375 })
    for (const change of [true, false]) {
      let finish, reads = 0
      const p = rig.page({ dice: { on: false }, themeBackpackOpen: false })
      Object.assign(p, mod.exports.methods(assert.fail, {}), rig.kit.methods((_, method) => {
        assert.equal(method, 'GET')
        reads++
        return new Promise(resolve => { finish = resolve })
      }), { _plainStop() {}, _taleCame() {}, _diceFetch() {}, _diceStopped() {}, _quizMove() {}, _quizQuit: require('../../../pages/playrun/story/quiz').methods({})._quizQuit, _orderDone() {}, _applyRunPanels() {} })
      const boot = enabled => p._diceBoot({ diceRun: { enabled } })
      boot(on)
      const old = p.refreshThemeBackpack()
      boot(change ? !on : on)
      boot(on)
      assert.equal(p.data.themeBackpackOpen, false)
      assert.equal(reads, 1)
      finish({ code: 200, data: view })
      assert.equal(await old, !change)
      assert.equal(p.data.themeBag.items.length, change ? 0 : 1)
    }
  })

  for (const accepted of [true, false]) test('写后刷新期间换模式不阻塞或清除新操作，初始掷骰=' + on + '，成功=' + accepted, async () => {
    const { p, posts, use, read } = await setup(view, false, !on)
    let finish, complete
    p.reply = new Promise(resolve => { finish = resolve })
    p.refreshRouteState = () => p.reply
    p.result = accepted ? { code: 200, data: { ...view, version: 2 } } : { code: 409 }
    const old = use()
    await new Promise(setImmediate)
    assert.ok(!p._themePending && p._themeSending && p.data.themeBagBusy)
    if (on) p._applyBagRun(null)
    p.setData({ dice: { on: !on } })
    if (!on) p._applyBagRun(run, panel)
    assert.ok(await read({ ...view, version: 3 }))
    p.result = new Promise(resolve => { complete = resolve })
    const next = use(), command = p._themePending
    assert.equal(posts.length, 2)
    finish(accepted ? true : { code: 200, data: { ...view, version: 5, contents: [] } })
    await old
    assert.equal(p.data.themeBag.version, 3)
    assert.ok(command && p._themePending === command && p._themeSending && p.data.themeBagBusy)
    complete({ code: 200, data: { ...view, version: 4 } })
    assert.ok(await next)
    assert.ok(!p._themePending && !p._themeSending && !p.data.themeBagBusy)
  })
}

function bagRequest(send) {
  const file = require('node:fs').readFileSync(rig.at('pages/play/index.js'), 'utf8')
  const req = file.slice(file.indexOf('function req('), file.indexOf('function isScanCancelled('))
  const lane = require('../../../pages/play/utils/net-lane').createLane(() => 1, {})
  return new Function('app', 'lane', 'dicePlain', 'diceRun', 'playNetOk', req + '\nreturn req')(
    { sendRequest: send }, lane, { patient() {} }, { heard() {} }, null)
}

test('同页切换后不复用旧物品回包，同模式仍合并读取', async t => {
  const request = wx.request
  t.after(() => { wx.request = request })
  for (const seq of ['PD', 'DP', 'PDP', 'DPD', 'PP', 'CC', 'DD']) {
    const sent = []
    wx.request = r => sent.push(r)
    const p = rig.page({ dice: { on: seq[0] === 'D' }, carol: seq[0] === 'C' })
    Object.assign(p, rig.kit.methods(bagRequest(r => wx.request(r))))
    const old = p.refreshThemeBackpack()
    for (const m of seq.slice(1)) p.setData({ dice: { on: m === 'D' } })
    const changed = seq[0] !== seq[1]
    const now = p.refreshThemeBackpack()
    assert.equal(sent.length, changed ? 2 : 1, seq)
    if (changed) {
      sent[1].success({ code: 200, data: view })
      assert.ok(await now)
      const again = p.refreshThemeBackpack()
      assert.equal(sent.length, 3)
      sent[2].success({ code: 200, data: view })
      assert.ok(await again)
    }
    sent[0].success({ code: 200, data: { ...view, contents: [] } })
    assert.equal(await old, !changed)
    assert.ok(await now)
    assert.equal(p.data.themeBag.items.length, changed ? 1 : 0)
  }
})

function firstInventory(sessionId) {
  const { find, flat } = require('../m7-f/wxml-tree.js')
  const p = rig.page({ topicId: 7, dice: { on: true }, sheet: {}, themeBackpackOpen: true })
  Object.assign(p, { _playOwner: 'a', _isPlayAccountCurrent: () => true, _routeState: { sessionId, version: 1 } })
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p
  bag._attached = true
  const draw = () => {
    const props = rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')[1]
    bag.setData({ show: props.show, bag: props.bag, tab: 'items' })
    return props
  }
  const grid = () => {
    const props = draw()
    assert.ok(props.show)
    const slots = find(bag.tree(), 'pb-slot').filter(([, a]) => a.bindtap)
    assert.equal(slots.length, props.bag.items.length)
    assert.equal(bag.data.detail, null)
    return slots.map(([, a]) => {
      bag[a.bindtap]({ currentTarget: { dataset: { id: a['data-id'] } } })
      assert.equal(flat(find(bag.tree(), 'pb-det__b')[0]), view.contents[0].name)
      const [, use] = find(bag.tree(), 'pb-sbtn').find(([, b]) => b['data-operation'] === 'USE')
      bag[use.bindtap]({ currentTarget: { dataset: { id: use['data-id'], operation: use['data-operation'] } } })
      const [name, detail] = bag.events.shift()
      assert.equal(name, 'action')
      assert.equal(detail.operation, 'USE')
      return detail.id
    })
  }
  const before = global.Page, file = rig.at('pages/play/index.js')
  let complete
  global.Page = def => { complete = def.onComplete }
  try { delete require.cache[file]; require(file) } finally { global.Page = before }
  Object.assign(p, { _hasGenericProofFlow: () => false, stopNav() {}, clearGameNetworkError() {},
    rebuild() {}, diegetic() {}, _readGenericProof() {} })
  return { p, bag, draw, grid, complete: data => complete.call(p, 1, { themeRuntime: data }) }
}

for (const sessionId of ['11', '']) test('首次读取早于掷骰局绑定，缺号后完成事件不能展示别局物品，初始局号=' + sessionId, async () => {
  const { p, grid, complete } = firstInventory(sessionId)
  const read = () => { rig.answers.push({ code: 200, data: view }); return p.refreshThemeBackpack() }
  assert.ok(await read())
  assert.deepEqual(grid(), ['sample'])
  p.setData({ themeItemDetail: p.data.themeBag.items[0] })
  p._routeState = {}
  for (let i = 0; i < 2; i++) {
    complete({ ...view, sessionId: 12, contents: [{ ...view.contents[0], id: 'other' }] })
    assert.deepEqual(grid(), [])
    assert.equal(p.data.themeItemDetail, null)
  }
  p._routeState.sessionId = '11'
  p._applyBagRun(run, panel)
  assert.ok(await read())
  assert.deepEqual(grid(), ['sample'])
})

test('首读未回就绑定掷骰局，缺号期间反复完成不能带入别局物品', async () => {
  const { p, draw, grid, complete } = firstInventory('21')
  let finish
  rig.answers.push(new Promise(resolve => { finish = resolve }))
  const first = p.refreshThemeBackpack()
  Object.assign(p, require('../../../pages/play/utils/dice-run.js').methods(assert.fail, {}),
    { _diceKit: { panelItems: panel }, _applyRunPanels() {}, _taleRun() {} })
  const bind = sessionId => p.onDiceRun({ detail: { run: { ...run, sessionId } } })
  bind('21')
  p._routeState = {}
  const other = { ...view, sessionId: 22, contents: [{ ...view.contents[0], id: 'other' }] }
  for (let i = 0; i < 2; i++) {
    complete(other)
    assert.deepEqual(grid(), [])
    assert.equal(p.data.themeItemDetail, null)
  }
  finish({ code: 200, data: { ...view, sessionId: 21 } })
  assert.equal(await first, false)
  assert.deepEqual(grid(), [])
  complete({ ...view, sessionId: 21 })
  assert.deepEqual(grid(), ['sample'])
  p._applyBagRun(p._bagRun.run)
  assert.deepEqual(grid(), ['sample'])
  complete(other)
  assert.deepEqual(grid(), ['sample'])
  bind('21')
  assert.deepEqual(grid(), ['sample'])
  complete(other)
  assert.deepEqual(grid(), ['sample'])
  p.closeThemeBackpack()
  assert.equal(draw().show, false)
  p._routeState.sessionId = '22'
  bind('22')
  rig.answers.push({ code: 200, data: other })
  assert.ok(await p.openThemeBackpack())
  assert.deepEqual(grid(), ['other'])
})

for (const stage of ['未读', '在途', '失败']) test('绑定掷骰局前不采信无归属的完成回包：' + stage, async () => {
  const { p, grid, complete } = firstInventory(stage === '未读' ? '' : '21')
  let finish, read
  if (stage !== '未读') {
    rig.answers.push(new Promise(resolve => { finish = resolve }))
    read = p.refreshThemeBackpack()
    if (stage === '失败') {
      finish({ netFail: true })
      assert.equal(await read, false)
    }
  }
  p._routeState = {}
  const other = { ...view, sessionId: 22, contents: [{ ...view.contents[0], id: 'other' }] }
  for (let i = 0; i < 2; i++) {
    complete(other)
    assert.deepEqual(grid(), [])
    assert.equal(p.data.themeItemDetail, null)
  }
  if (stage !== '未读') {
    const before = rig.calls.length
    assert.equal(await p.refreshThemeBackpack(), false)
    assert.equal(rig.calls.length, before)
  }
  if (stage === '在途') {
    finish({ code: 200, data: { ...view, sessionId: 21 } })
    assert.equal(await read, false)
    assert.deepEqual(grid(), [])
  }
  p._routeState.sessionId = '21'
  rig.answers.push({ code: 200, data: { ...view, sessionId: 21 } })
  assert.ok(await p.refreshThemeBackpack())
  complete(other)
  assert.deepEqual(grid(), ['sample'])
})

test('首读早于局号，同局绑定保留个人物品，换局后不能用旧物品', async () => {
  const { p, grid } = firstInventory('')
  rig.answers.push({ code: 200, data: view })
  assert.ok(await p.refreshThemeBackpack())
  p._routeState.sessionId = '11'
  p._applyBagRun(run, panel)
  assert.deepEqual(grid(), ['sample'])
  p._routeState.sessionId = '12'
  const before = rig.calls.length
  assert.equal(await p._themeCommand('USE', 'sample'), false)
  assert.equal(rig.calls.length, before)
  assert.deepEqual(grid(), [])
})

for (const result of ['成功', '同局重试', '换局', '刷新中换局']) test('个人库存先于开局：领取后' + result, async () => {
  const { p, bag, draw } = firstInventory('')
  const start = rig.calls.length
  const posts = () => rig.calls.slice(start).filter(c => c[1] === 'POST').map(c => c[2])
  const read = async data => {
    rig.answers.push({ code: 200, data })
    assert.ok(await p.refreshThemeBackpack())
  }
  const buttons = () => {
    draw()
    return require('../m7-f/wxml-tree.js').find(bag.tree(), 'pb-btn').filter(([, a]) => a['data-operation'] === 'RECEIVE')
  }
  const claim = async () => {
    const [, a] = buttons()[0]
    bag[a.bindtap]({ currentTarget: { dataset: { id: a['data-id'], operation: 'RECEIVE' } } })
    const [name, detail] = bag.events.shift()
    assert.ok(await p[draw()['bind:' + name]]({ type: name, detail }))
    return capture(p, true)
  }
  const received = { code: 200, data: { ...view, version: 2 } }
  await read(prize('one'))
  const old = await claim()
  const late = result === '刷新中换局'
  p.data.act = {}
  let finish, applied = 0, requests = 0
  const file = require('node:fs').readFileSync(rig.at('pages/play/index.js'), 'utf8')
  const route = file.slice(file.indexOf('  refreshRouteState() {'), file.indexOf('  retryRouteState() {'))
  const delayed = new Promise(resolve => { finish = resolve })
  const request = () => late && ++requests === 1 ? delayed : Promise.resolve({ netFail: true })
  Object.assign(p, new Function('req', 'return ({' + route + '})')(request),
    { _sessionKey: () => 't', _applyRouteState: () => ++applied })
  rig.answers.push(result === '成功' || late ? received : { netFail: true })
  const first = old()
  if (late) await new Promise(setImmediate)
  else await first
  assert.equal(posts().length, 1)
  if (result === '成功') {
    assert.equal(p.data.themeBag.version, 2)
    rig.answers.push({ code: 200, data: prize('one') })
    assert.equal(await p.refreshThemeBackpack(), false)
    assert.equal(p.data.themeBag.version, 2)
    assert.equal(buttons().length, 0)
    await old()
    assert.equal(posts().length, 1)
    return
  }
  const retry = !late && capture(p, false)
  if (result === '同局重试') {
    p._routeState.sessionId = '11'
    p._applyBagRun(run, panel)
    rig.answers.push(received)
    await Promise.all([retry(), retry()])
    assert.deepEqual(posts(), [posts()[0], posts()[0]])
    assert.equal(buttons().length, 0)
    return
  }
  p.closeThemeBackpack()
  draw()
  p._routeState.sessionId = '12'
  await read({ ...prize('two'), sessionId: 12 })
  p.setData({ themeBackpackOpen: true })
  const now = await claim()
  if (retry) await retry()
  await old()
  assert.equal(posts().length, 1)
  rig.answers.push({ code: 200, data: { ...received.data, sessionId: 12 } })
  if (late) {
    assert.equal(requests, 1)
    finish({ code: 200, data: { sessionId: '11', version: 2 } })
    await first
    assert.equal(applied, 0)
  }
  assert.ok(await now())
  assert.deepEqual(posts().map(c => c.sessionId), [11, 12])
  assert.notEqual(posts()[0].actionId, posts()[1].actionId)
})

for (const retry of [false, true]) test('新局领取不受旧路线回包影响：' + (retry ? '路线重试' : '完成后并读'), async () => {
  const file = rig.at('pages/play/index.js'), app = global.getApp, page = global.Page, cached = require.cache[file]
  const requests = []
  let host
  global.getApp = () => ({ globalData: {}, sendRequest: r => requests.push(r) })
  global.Page = def => { host = def }
  try { delete require.cache[file]; require(file) } finally {
    global.Page = page
    global.getApp = app
    if (cached) require.cache[file] = cached
    else delete require.cache[file]
  }
  const { p, posts, read } = await setup(prize('one'))
  for (const key of ['refreshRouteState', 'retryRouteState', '_sessionKey', '_readGenericProof', '_showRouteRetry']) p[key] = host[key]
  p._nodeById = () => null
  let applied = 0
  p._applyRouteState = () => ++applied
  p.data.routeNotice = '重试'
  const proof = retry ? p.retryRouteState() : p._readGenericProof(1)
  assert.equal(requests.length, 1)
  p._routeState = { sessionId: '12', version: 1 }
  p._applyBagRun({ ...run, sessionId: '12' }, panel)
  assert.ok(await read({ ...prize('two'), sessionId: 12 }))
  assert.ok(await p.openThemePendingClaim('same'))
  await capture(p, true)()
  assert.equal(posts.length, 1)
  p.data.routeNotice = ''
  requests[0].success(retry ? { code: 500 } : { code: 200, data: { sessionId: 11, version: 2 } })
  await proof
  await new Promise(setImmediate)
  assert.equal(applied, 0)
  assert.equal(p.data.routeNotice, '')
  const again = capture(p, false)
  await Promise.all([again(), again()])
  assert.equal(posts[0].sessionId, 12)
  assert.deepEqual(posts, [posts[0], posts[0]])
})

for (const path of ['开骰', '开骰再关', '关骰再开']) test('路线读取期间' + path + '，旧成功和失败都不写页面', async t => {
  const file = rig.at('pages/play/index.js'), cached = require.cache[file], app = global.getApp, page = global.Page
  const info = wx.getWindowInfo, requests = []
  let host
  global.getApp = () => ({ globalData: {}, getAuthorization: () => false, sendRequest: r => requests.push(r) })
  global.Page = def => { host = def }
  wx.getWindowInfo = () => ({ windowHeight: 750, windowWidth: 375 })
  t.after(() => {
    global.getApp = app
    global.Page = page
    wx.getWindowInfo = info
    if (cached) require.cache[file] = cached
    else delete require.cache[file]
  })
  delete require.cache[file]
  require(file)
  const source = rig.at('pages/play/utils/dice-run.js')
  const local = require('node:module').createRequire(source), mod = {}
  local.async = async () => ({ loadFonts() {} })
  new Function('require', 'module', require('node:fs').readFileSync(source, 'utf8'))(local, mod)
  for (const code of [200, 500]) {
    let applied = 0
    const again = path === '关骰再开'
    const p = again ? rig.page({ dice: { on: false } }) : (await setup(view, null, true)).p
    Object.assign(p, mod.exports.methods(assert.fail, {}), { _isPlayAccountCurrent: () => true,
      _routeState: { sessionId: '11', version: 1 }, _sessionKey: host._sessionKey, _showRouteRetry: host._showRouteRetry,
      _applyRouteState: () => ++applied, _plainStop() {}, _taleCame() {}, _diceFetch() {}, _quizMove() {}, _quizQuit: require('../../../pages/playrun/story/quiz').methods({})._quizQuit, _orderDone() {}, _applyRunPanels() {} })
    const boot = () => p._diceBoot({ diceRun: { enabled: true } })
    if (again) boot()
    const old = host.refreshRouteState.call(p)
    if (again) p._dicePage().off()
    boot()
    if (path === '开骰再关') p._dicePage().off()
    p.setData({ routeNotice: '' })
    requests.shift().success({ code, data: { sessionId: 11, version: 2 } })
    assert.equal(await old, false)
    assert.equal(applied, 0)
    assert.equal(p.data.routeNotice, '')
  }
})

test('首次读背包前分包两次失败退回普通，路线重试的旧回包失效', async t => {
  const fs = require('node:fs'), source = rig.at('pages/play/utils/dice-run.js')
  const local = require('node:module').createRequire(source), mod = {}
  const plain = require('../../../pages/play/utils/dice-plain.js')
  const file = fs.readFileSync(rig.at('pages/play/index.js'), 'utf8')
  const route = file.slice(file.indexOf('  refreshRouteState() {'), file.indexOf('  _handleRouteConflict('))
  const info = wx.getWindowInfo, app = global.getApp
  t.after(() => { wx.getWindowInfo = info; global.getApp = app })
  wx.getWindowInfo = () => ({ windowHeight: 750, windowWidth: 375 })
  global.getApp = () => ({ globalData: {}, getAuthorization: () => false })
  local.async = async path => {
    if (path.endsWith('/entry.js')) throw Error('加载失败')
    return { loadFonts() {} }
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  new Function('require', 'module', fs.readFileSync(source, 'utf8'))(local, mod)
  for (const code of [200, 500]) {
    const p = rig.page({ dice: { on: false }, routeNotice: '重试' }), requests = []
    let applied = 0
    const req = bagRequest(r => requests.push(r))
    Object.assign(p, mod.exports.methods(req, {}), plain.methods(req, {}),
      new Function('req', 'return ({' + route + '})')(req), { _isPlayAccountCurrent: () => true,
        _sessionKey: () => 't', _applyRouteState: () => ++applied, _applyRunPanels() {}, _quizMove() {}, _quizQuit: require('../../../pages/playrun/story/quiz').methods({})._quizQuit, _orderDone() {} })
    p.retryRouteState()
    p._diceBoot({ diceRun: { enabled: true } })
    await new Promise(setImmediate)
    assert.equal(requests.length, 1)
    t.mock.timers.tick(1000)
    await new Promise(setImmediate)
    assert.equal(requests[1].url, plain.STATE)
    requests[1].success({ code: 200, data: { enabled: false } })
    await new Promise(setImmediate)
    assert.equal(p.data.dice.on, false)
    p.setData({ routeNotice: '' })
    requests[0].success({ code, data: { sessionId: 21, version: 2 } })
    await new Promise(setImmediate)
    assert.equal(applied, 0)
    assert.equal(p.data.routeNotice, '')
    assert.equal(requests.length, 2)
  }
})
