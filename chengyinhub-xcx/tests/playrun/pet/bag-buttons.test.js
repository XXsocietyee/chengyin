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
  const p = rig.page({ topicId: 7, themeBackpackOpen: true })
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
function button(p, claim = false, index = 0, plain = false) {
  const name = claim ? 'confirmThemePendingClaim' : 'retryThemeBagAction'
  const buttons = rig.bagTree(p).flat(Infinity).filter(x => x[claim ? 'bindtap' : 'bind:action'] === name)
  if (claim) assert.equal(buttons.length, 1)
  const a = buttons[index]
  assert.ok(a)
  const dataset = claim ? { claimEpoch: a['data-claim-epoch'] } : { retryEpoch: a['data-retry-epoch'] }
  if (a['data-plain-epoch']) dataset.plainEpoch = a['data-plain-epoch']
  const epoch = Object.values(dataset)[0]
  if (plain) assert.equal(epoch, 'plain')
  else assert.match(epoch, /^[cr][0-9]+$/)
  return () => p[name]({ currentTarget: { dataset }, detail: {} })
}

function delay(p, req) {
  const file = rig.at('pages/play/utils/theme-backpack.js')
  const local = require('node:module').createRequire(file), mod = {}
  let release
  const wait = new Promise(resolve => { release = resolve })
  local.async = id => wait.then(() => local(id))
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
      await p[name]({ detail: {} })
      assert.equal(posts.length, n)
      return button(p, claim, 0, mode)
    }
    const old = await prepare(plain)
    p.result = { code: 200, data: { ...view, version: 2 } }
    assert.ok(await old())
    if (plain) p._applyBagRun(run, panel)
    else p._applyBagRun(null)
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
function capture(p, claim, omit = false) {
  const a = rig.bagTree(p).flat(Infinity).find(x => claim ? x.bindtap === 'confirmThemePendingClaim'
    : x['bind:action'] === 'retryThemeBagAction')
  const dataset = Object.fromEntries(Object.entries(a).filter(([k]) => k.startsWith('data-'))
    .map(([k, v]) => [k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]))
  if (omit) delete dataset.plainEpoch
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

test('普通分包晚到，同物品不能重试另一笔', async () => {
  const { p, posts, use, release } = await setup(view, true, true)
  await use()
  const late = capture(p, false)()
  await Promise.resolve()
  p.result = { code: 200, data: { ...view, version: 2 } }
  assert.ok(await use())
  p.result = null
  await use()
  assert.notEqual(posts[0].actionId, posts[2].actionId)
  release()
  await late
  assert.equal(posts.length, 3)
  const now = capture(p, false)
  await Promise.all([now(), now()])
  await now()
  assert.deepEqual(posts.slice(3), [posts[2]])
})

for (const reopen of [false, true]) test('普通分包晚到，同键换物，重开=' + reopen, async () => {
  const { p, read, posts, release } = await setup(prize('one'), true, true)
  const open = rig.kit.methods().openThemePendingClaim
  assert.ok(await open.call(p, 'same'))
  const late = capture(p, true)()
  await Promise.resolve()
  await read(prize('two'))
  if (reopen) assert.ok(await open.call(p, 'same'))
  release()
  await late
  assert.equal(posts.length, 0)
  if (!reopen) await p.openThemePendingClaim('same')
  const now = capture(p, true)
  await read(prize('two'))
  p.result = { code: 200, data: { ...view, version: 2 } }
  await Promise.all([now(), now()])
  assert.equal(posts.length, 1)
})

test('普通同键两次领取，第一笔成功后不能借旧按钮领取第二笔', async () => {
  const { p, posts } = await setup(prize('one'), false, true)
  await p.openThemePendingClaim('same')
  const first = capture(p, true)
  p.result = { code: 200, data: { ...prize('two'), version: 2 } }
  assert.ok(await first())
  await p.openThemePendingClaim('same')
  const next = capture(p, true)
  p.result = { code: 200, data: { ...view, version: 3 } }
  await first()
  assert.equal(posts.length, 1)
  assert.ok(await next())
  assert.equal(posts.length, 2)
  assert.notEqual(posts[0].actionId, posts[1].actionId)
})

for (const claim of [false, true]) for (const [label, change] of Object.entries({
  缺代次: null, 换账号: p => { p._playOwner = 'b' }, 换登录: p => { p._playLoginContext = { generation: 2 } },
  换主题: p => { p.data.topicId++ }, 换活动: p => { p.data.activityId = 2 }, 换局: p => { p._routeState.sessionId = '12' }
})) test('普通' + (claim ? '领取' : '重试') + '拒绝' + label, async () => {
  const { p, posts, use } = await setup(claim ? prize('one') : view, false, true)
  if (claim) await p.openThemePendingClaim('same')
  else await use()
  const tap = capture(p, claim, !change)
  if (change) change(p)
  await tap()
  assert.equal(posts.length, claim ? 0 : 1)
})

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

for (const plain of [true, false]) for (const claim of [true, false]) {
  const title = (plain ? '普通' : '掷骰') + (claim ? '领取' : '重试')
  for (const step of ['隐藏', '返回', '关闭', '重开', '重绘']) test(title + '等待分包期间' + step, async () => {
    const { p, posts, use, release } = await setup(claim ? prize('one') : view, true, plain)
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

for (const plain of [true, false]) for (const claim of [false, true]) {
  const title = (plain ? '普通' : '掷骰') + (claim ? '确认' : '重试')
  for (const step of ['关闭中', '重开', '隐藏', '返回', '重绘']) test(title + '旧按钮首次送达：' + step, async () => {
    const { p, posts, use, release } = await setup(claim ? prize('one') : view, true, plain)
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

test('普通背包重开读成功，原重试按钮消失后迟到不能写', async () => {
  const { p, posts, use } = await setup(view, false, true)
  await use()
  const old = capture(p, false)
  p.closeThemeBackpack()
  await p.openThemeBackpack()
  assert.equal(p.data.themeBagError, '')
  await old()
  assert.equal(posts.length, 1)
})

for (const plain of [true, false]) test((plain ? '普通' : '掷骰') + '领取层收起时不能借背包的新代次重试', async () => {
  const { p, posts } = await setup(prize('one'), false, plain)
  await p.openThemePendingClaim('same')
  await capture(p, true)()
  const old = button(p, false, 1, plain)
  p.closeThemePendingClaim()
  await old()
  const sheet = rig.bagTree(p).flat(Infinity).filter(a => a['bind:action'] === 'retryThemeBagAction')[1]
  const dataset = { retryEpoch: sheet['data-retry-epoch'], plainEpoch: sheet['data-plain-epoch'] }
  await p[sheet['bind:action']]({ currentTarget: { dataset }, detail: {} })
  assert.equal(posts.length, 1)
  const now = capture(p, false)
  await Promise.all([now(), now()])
  assert.deepEqual(posts, [posts[0], posts[0]])
})
