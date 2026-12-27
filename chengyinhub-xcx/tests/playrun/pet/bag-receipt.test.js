'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const panel = require('../../../pages/playrun/components/panel-items/index.js')
const pet = require('../../../pages/play/utils/dice-pet.js')

async function open(t, early) {
  const calls = []
  const p = rig.page({ topicId: 7, dice: { page: {} }, walkPill: {}, flowCompass: { state: 'here' },
    nextNode: { nodeId: 3, lat: 1, lng: 1 } })
  const run = { enabled: true, sessionId: '11', stateVersion: 1, leg: { play: 'ask', stop: 2 },
    road: { now: 2, nodeId: '3' }, items: [], zero: [], answers: [] }
  const view = { topicId: 7, sessionId: 11, version: 1, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true,
    allowDiscard: true, contents: [{ kind: 'ITEM', id: 'sample', name: '△', quantity: 1, stat: 'HP', delta: 1 }] }
  const api = rig.kit.methods((_, method, data) => new Promise(resolve => calls.push({ method, data, resolve })))
  Object.assign(p, api, { _playOwner: 'a', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '11', version: 1 },
    _loc: { latitude: 1, longitude: 1, accuracy: 5 }, _diceKit: { panelItems: panel } })
  const c = p._dicePet = pet.create(p, patch => Object.assign(p.data.dice, patch), Promise.resolve(null))
  t.after(() => c.free())
  if (early) {
    const read = p.refreshThemeBackpack()
    early(p)
    p._applyBagRun({ ...run, sessionId: p._routeState.sessionId }, panel)
    calls.shift().resolve({ code: 200, data: view })
    assert.equal(await read, false)
    assert.deepEqual(p.data.themeBag.items, [])
    return
  }
  p._applyBagRun(run, panel)
  c.run(run)
  c.view({ scene: 'pet' })
  const offered = () => p.data.dice.page.petMode.offer?.items.length || 0
  assert.equal(offered(), 0)
  calls.shift().resolve({ code: 200, data: view })
  await p._themeLoading
  assert.equal(offered(), 1)
  const write = operation => p.onThemeBagAction({ detail: { operation, id: 'sample' } })
  return { p, c, run, write, calls, offered, view, removed: { ...view, contents: [], version: 2 } }
}

test('离开问话后确认丢弃，重进不再出示', async t => {
  const { p, c, write, calls, offered, removed } = await open(t)
  const sent = write('DISCARD')
  assert.equal(offered(), 0)
  c.view({ scene: 'story' })
  calls.shift().resolve({ code: 200, data: removed })
  await sent
  assert.equal(p.data.themeBag.items.length, 0)
  c.view({ scene: 'pet' })
  calls.shift().resolve({ code: 200, data: removed })
  await p._themeLoading
  assert.equal(offered(), 0)
})

test('消耗结果未知，重开背包保留重试，沿用原动作且能恢复刷新', async t => {
  const { p, c, write, calls, offered, removed } = await open(t)
  const sent = write('USE'), first = calls.shift()
  assert.equal(offered(), 0)
  c.view({ scene: 'story' })
  first.resolve({ netFail: true })
  await sent
  assert.equal(p.data.themeBagUnknown, true)
  await refresh(p, calls, removed)
  assert.equal(p.data.themeBag.items.length, 0)
  assert.equal(p.data.themeBagUnknown, true)
  assert.ok(p.data.themeBagError)
  const retry = p.retryThemeBagAction(), again = calls.shift()
  assert.equal(again.method, 'POST')
  assert.ok(first.data.actionId)
  assert.deepEqual(again.data, first.data)
  again.resolve({ code: 200, data: removed })
  await retry
  assert.equal(p.data.themeBagUnknown, false)
  const read = p.refreshThemeBackpack()
  calls.shift().resolve({ code: 200, data: removed })
  assert.equal(await read, true)
})

for (const [name, early] of [['丢弃没确认以后局号短暂消失', false], ['等丢弃回话的时候局号短暂消失', true]]) test(name + '，回来沿用原操作号重试；换了局不带过去', async t => {
  for (const back of ['11', '12']) {
    const { p, write, calls, removed } = await open(t)
    const sent = write('DISCARD'), first = calls.shift()
    if (!early) { first.resolve({ netFail: true }); await sent }
    p._routeState = { sessionId: '', version: 0 }
    await p.refreshThemeBackpack()
    assert.equal(await write('DISCARD'), false)
    if (early) { first.resolve({ netFail: true }); await sent }
    assert.equal(calls.length, 0, '没有局号的时候不读不写')
    assert.equal(p.data.themeBagUnknown, true)
    p._routeState = { sessionId: back, version: 1 }
    const again = p.retryThemeBagAction ? p.retryThemeBagAction() : write('DISCARD')
    await new Promise(setImmediate)
    const sends = calls.filter((c) => c.method === 'POST')
    if (back === '12') { assert.equal(sends.length, 0); assert.equal(p._themePending, null); continue }
    assert.equal(sends.length, 1); assert.deepEqual(sends[0].data, first.data)
    sends[0].resolve({ code: 200, data: removed }); await new Promise(setImmediate)
    assert.equal(p.data.themeBag.items.length, 0)
  }
})

const gap = {
  开背包: p => { p.closeThemeBackpack(); p.openThemeBackpack() },
  来新状态: (p, run) => p._applyBagRun({ ...run }, panel),
  开背包和来新状态: (p, run) => { gap.来新状态(p, run); gap.开背包(p) }
}
const lose = p => { p._routeState = { sessionId: '', version: 0 } }

for (const [name, during] of Object.entries(gap)) for (const early of [false, true]) test((early ? '在路上' : '断网以后') + '局号缺着时' + name + '，回来仍用原操作号点重试，只发一次', async t => {
  const { p, run, write, calls, removed } = await open(t)
  const sent = write('DISCARD'), first = calls.shift()
  if (!early) { first.resolve({ netFail: true }); await sent }
  lose(p)
  during(p, run)
  if (early) { first.resolve({ netFail: true }); await sent }
  for (let i = 0; i < 2; i++) {
    during(p, run)
    assert.equal(await write('DISCARD'), false)
    assert.equal(await p.refreshThemeBackpack(), false)
    assert.equal(p.data.themeBagError, '操作结果未确认，点击重试')
  }
  assert.equal(calls.length, 0, '没有局号的时候不读不写')
  p._routeState = { sessionId: '11', version: 1 }
  during(p, run)
  while (calls.length) { assert.equal(calls[0].method, 'GET'); calls.shift().resolve({ netFail: true }) }
  await new Promise(setImmediate)
  const retry = p.retryThemeBagAction()
  p.retryThemeBagAction()
  assert.deepEqual(calls.map(x => x.method), ['POST'])
  const post = calls.shift()
  assert.deepEqual(post.data, first.data)
  post.resolve({ code: 200, data: removed })
  assert.equal(await retry, true)
  assert.ok(!p._themePending && !p.data.themeBagUnknown && !p.data.themeBagBusy)
})

for (const name of ['账号', '登录代次', '主题', '局号']) test('局号缺着时开过背包、来过状态，再换' + name + '照旧清掉', async t => {
  const ctx = await open(t), { p, run, calls } = ctx
  await unknown(ctx)
  lose(p)
  gap.开背包和来新状态(p, run)
  p._routeState = { sessionId: '11', version: 1 }
  changes[name](p)
  const retry = p.retryThemeBagAction()
  while (calls.length) { assert.equal(calls[0].method, 'GET'); calls.shift().resolve({ netFail: true }) }
  assert.equal(await retry, false)
  assert.ok(!p._themePending && !p.data.themeBagUnknown && !p.data.themeBagError)
})

test('未知操作换局后不能重发，旧物品也不能再用', async t => {
  const { p, write, calls } = await open(t)
  const sent = write('DISCARD')
  calls.shift().resolve({ netFail: true })
  await sent
  p._routeState.sessionId = '12'
  const retry = p.retryThemeBagAction()
  assert.equal(calls.length, 0)
  assert.equal(await retry, false)
  const use = write('USE')
  assert.equal(calls.length, 0)
  assert.equal(await use, false)
  assert.ok(!p._themePending && !p.data.themeBagUnknown)
})

test('同局号的异主题回包不能恢复出示', async t => {
  const { p, offered, calls, view } = await open(t)
  const read = p.refreshThemeBackpack()
  calls.shift().resolve({ code: 200, data: { ...view, topicId: 8 } })
  assert.equal(await read, false)
  assert.equal(offered(), 0)
})

for (const change of ['账号', '主题', '局号']) test(change + '变化后迟到的操作不能覆盖新背包', async t => {
  const { p, c, write, calls, view, removed } = await open(t)
  const sent = write('DISCARD'), prior = calls.shift()
  if (change === '账号') p._playOwner = 'b'
  if (change === '主题') p.data.topicId = 8
  if (change === '局号') p._routeState.sessionId = '12'
  c.locate()
  assert.equal(p.data.dice.page.petMode.offer, null)
  const read = p.refreshThemeBackpack()
  const next = { ...view, topicId: p.data.topicId, sessionId: Number(p._routeState.sessionId) }
  calls.shift().resolve({ code: 200, data: next })
  assert.equal(await read, true)
  prior.resolve({ code: 200, data: removed })
  await sent
  assert.equal(p.data.themeBag.items.length, 1)
  assert.ok(!p._themePending && !p.data.themeBagBusy && !p.data.themeBagUnknown)
  assert.equal(calls.length, 0)
})

const changes = {
  账号: p => { p._playOwner = 'b' },
  登录代次: p => { p._playLoginContext = { generation: 'next' } },
  主题: p => { p.data.topicId++ },
  活动: p => { p.data.activityId = 2 },
  局号: p => { p._routeState.sessionId = '12' }
}

async function refresh(p, calls, data) {
  const read = p.openThemeBackpack()
  assert.deepEqual(calls.map(x => x.method), ['GET'])
  calls.shift().resolve(data ? { code: 200, data } : { netFail: true })
  assert.equal(await read, !!data)
  assert.equal(calls.length, 0)
}

for (const [name, change] of Object.entries(changes)) test(name + '变化先撤旧物品和详情，读失败不恢复', async t => {
  const { p, calls, offered, write } = await open(t)
  p.setData({ themeItemDetail: p.data.themeBag.items[0] })
  change(p)
  const read = refresh(p, calls)
  assert.deepEqual(p.data.themeBag.items, [])
  assert.equal(p.data.themeItemDetail, null)
  await read
  assert.equal(offered(), 0)
  assert.deepEqual(p.data.themeBag.items, [])
  assert.equal(await write('DISCARD'), false)
  assert.equal(calls.length, 0)
})

for (const name of ['账号', '登录代次', '局号']) test('绑定前发出的读取不能跨' + name, t => open(t, changes[name]))

for (const op of ['USE', 'DISCARD']) test('路线前进后读失败不能按旧库存' + op, async t => {
  const { p, calls, write, offered } = await open(t)
  p._routeState.version++
  await refresh(p, calls)
  assert.equal(offered(), 0)
  const sent = write(op)
  assert.equal(calls.length, 0)
  assert.equal(await sent, false)
})

async function unknown(ctx) {
  const { p, write, calls } = ctx
  const sent = write('DISCARD'), first = calls.shift()
  assert.equal(first.method, 'POST')
  assert.ok(first.data.actionId)
  assert.equal(await write('DISCARD'), false)
  first.resolve({ netFail: true })
  await sent
  assert.equal(calls.length, 0)
  assert.equal(p.data.themeBagUnknown, true)
  return { ...first.data }
}

for (const bad of [{ sessionId: 12 }, { version: 1 }]) test('无效回执再读失败保留原操作 ' + Object.keys(bad)[0], async t => {
  const ctx = await open(t), { p, calls, removed, offered } = ctx
  const first = await unknown(ctx)
  const retry = p.retryThemeBagAction(), post = calls.shift()
  assert.deepEqual(post.data, first)
  post.resolve({ code: 200, data: { ...removed, ...bad } })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls.map(x => x.method), ['GET'])
  calls.shift().resolve({ netFail: true })
  assert.equal(await retry, false)
  assert.equal(p.data.themeBagUnknown, true)
  assert.deepEqual(p._themePending, first)
  assert.equal(offered(), 0)
  const again = p.retryThemeBagAction(), last = calls.shift()
  assert.deepEqual(last.data, first)
  last.resolve({ code: 200, data: removed })
  assert.equal(await again, true)
  assert.equal(calls.length, 0)
})

for (const stage of ['问话中', '已退出', '重新进入']) test(stage + '未知写允许刷新，仅手动重试原操作', async t => {
  const ctx = await open(t), { p, c, calls, view, removed, offered } = ctx
  const first = await unknown(ctx)
  if (stage !== '问话中') c.view({ scene: 'story' })
  if (stage === '重新进入') c.view({ scene: 'pet' })
  await refresh(p, calls, view)
  assert.equal(offered(), 0)
  await refresh(p, calls, removed)
  assert.deepEqual(p.data.themeBag.items, [])
  assert.deepEqual(p._themePending, first)
  assert.ok(p.data.themeBagUnknown && p.data.themeBagError)
  const retry = retryButton(p)()
  assert.deepEqual(calls.map(x => x.method), ['POST'])
  const post = calls.shift()
  assert.deepEqual(post.data, first)
  post.resolve({ code: 200, data: removed })
  assert.equal(await retry, true)
  assert.ok(!p._themePending && !p.data.themeBagUnknown)
  assert.equal(calls.length, 0)
})

test('新局仅保留新局物品，旧读取不能恢复旧行', async t => {
  const { p, calls, run, view } = await open(t)
  const late = p.refreshThemeBackpack(), before = calls.shift()
  changes.局号(p)
  p._applyBagRun({ ...run, sessionId: '12', items: [{ ...view.contents[0], in: 'bag', stop: 2 }] }, panel)
  await refresh(p, calls)
  before.resolve({ code: 200, data: view })
  assert.equal(await late, false)
  assert.deepEqual(p.data.themeBag.items.map(x => x.id), ['run:2'])
})

function retryButton(p) {
  const notice = rig.bagTree(p).flat(Infinity).find(a => a.title === p.data.themeBagError && a['bind:action'])
  assert.equal(notice['bind:action'], 'retryThemeBagAction')
  const retryEpoch = notice['data-retry-epoch']
  return () => p[notice['bind:action']]({ currentTarget: { dataset: { retryEpoch } }, detail: {} })
}

for (const [name, change] of Object.entries(changes)) test('确认重试不跨' + name, async t => {
  const ctx = await open(t), { p, calls } = ctx
  p.setData({ themeBackpackOpen: true })
  await unknown(ctx)
  const retry = retryButton(p)
  change(p)
  const result = retry()
  assert.equal(calls.length, 0)
  assert.equal(await result, false)
  assert.ok(!p._themePending && !p.data.themeBagUnknown)
})

test('退出问话后页面仍绑定旧登录，不能退回普通背包读写', async t => {
  const { p, c, calls, write } = await open(t)
  c.view({ scene: 'story' })
  p._isPlayAccountCurrent = () => false
  const read = p.openThemeBackpack()
  assert.equal(calls.length, 0)
  assert.equal(await read, false)
  assert.deepEqual(p.data.themeBag.items, [])
  const sent = write('USE')
  assert.equal(calls.length, 0)
  assert.equal(await sent, false)
})

test('登录代次变化撤回问话，不等背包重新打开', async t => {
  const { p, c } = await open(t)
  changes.登录代次(p)
  c.locate()
  assert.equal(p.data.dice.page.petMode.offer, null)
})
