'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const W = require('./lib/wxml.js')

// 只给本用例的模拟挂载器换两个内部名字。否则它覆盖组件的 draw，组件的 gone 又覆盖它的卸载函数。
const Module = require('node:module')
const mount = require.resolve('../story-page/mount.js')
const compile = Module.prototype._compile
try {
  Module.prototype._compile = function (src, file) {
    if (file === mount) src = src.replaceAll('c.draw', 'c.renderChildren').replaceAll('.gone()', '.unmountChild()').replace('c.gone =', 'c.unmountChild =')
    return compile.call(this, src, file)
  }
  require(mount)
} finally {
  Module.prototype._compile = compile
}
const { X, open, opening, sleep } = require('../m7-bag/kit.js')
const read = file => W.parse(fs.readFileSync(path.join(X, 'pages', file + '.wxml'), 'utf8'))
const story = read('play/index'), top = read('play/dice-top'), mode = read('playrun/components/run-pet-mode/index')
function buttons(tpl, data) {
  const nodes = []
  W.walk(W.expand(tpl, data), n => { if (n.at && n.at.bindtap) nodes.push(n) })
  return nodes
}
function tap(c, node) {
  assert.ok(node, '缺少可点的入口')
  const a = node.at
  c[a.bindtap]({ currentTarget: { dataset: { do: a['data-do'], i: a['data-i'], turn: a['data-turn'] } } })
}

async function station(t) {
  const w = await open({ topic: 9, rolls: [15], body(d) {
    if (w.run?.sessionId) d.routeState.sessionId = w.run.sessionId
  } })
  t.after(() => w.close())
  await opening(w)
  await w.right()
  const p = w.page
  await w.until(() => w.run.leg?.play === 'ask' && p.data.dice.face, '问话站')
  return w
}
function enter(p) {
  const storyButtons = buttons(story, {
    ...p.data, plim: { head: x => x, end: () => true, go: () => false }, img: { one: x => x, fit: x => x },
    lk: { rows: () => [] }, hud: { topBanner: () => '' }, helpHere: { on: () => false }, ring: { svg: () => '' }
  })
  tap(p, storyButtons.find(n => n.at['data-do'] === 'open'))
}
function position(p, latitude) {
  p.setData({ nextNode: { ...p.data.nextNode, lat: 1, lng: 1 }, 'flowCompass.state': 'far' })
  p._loc = latitude ? { latitude, longitude: 1, accuracy: 5 } : null
  p._dicePet.locate()
}

test('故事到站 → 宠物问话 → 出示 → 背包丢弃，迟到的追问不能变成主问题', async t => {
  const w = await station(t), p = w.page
  // 合成距离，先远后近，只让宿主算距离，不给组件塞 leg 或 run。
  position(p, 2)
  enter(p)
  const pet = () => w.stage.c.kids['run-pet-mode']
  await w.until(() => pet()?.data.face === 'road', '还在路上')
  const c = pet()
  assert.ok(c.data.data.leg.m > 20)
  assert.ok(!buttons(mode, c.data).some(n => ['tapPart', 'tapOption'].includes(n.at.bindtap)))
  assert.equal(c.data.log.length, 0)
  assert.equal(w.op('ask'), 0)
  position(p, 1)
  await w.until(() => c.data.part?.now, '到站按钮')
  assert.deepEqual(c.data.run.items, w.run.items)
  assert.equal(c.data.data.leg.stop, 2)
  assert.ok(c.data.data.leg.ask.items.every(q => !q.give))
  const item = w.run.items[0]
  assert.equal(typeof item.id, 'string')
  assert.equal(typeof item.stop, 'number')
  const find = (action, key) => buttons(mode, c.data).find(n => n.at.bindtap === action && (key === undefined || n.at['data-i'] === key))
  const pick = key => tap(c, find('tapOption', key))
  tap(c, find('tapPart'))
  pick('bag')
  const shown = buttons(mode, c.data).find(n => n.at.bindtap === 'tapOption' && W.text(n) === item.name)
  tap(c, shown)
  await w.until(() => c.gs.back, '出示后可追问')
  const stale = find('tapOption', 0)
  assert.ok(stale)
  tap(p, buttons(top, p.data).find(n => n.at['data-do'] === 'bag'))
  await w.until(() => p.data.themeBackpackOpen && !p.data.themeBagBusy, '背包')
  assert.equal(w.press('DISCARD', 'run:' + item.stop), true)
  await w.until(() => !c.data.run.items.length, '物品移出背包')
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice, '收起背包')
  assert.equal(c.gs.back, null)
  tap(c, stale)
  await sleep(600)
  assert.equal(w.op('ask'), 0)
  assert.deepEqual(c.gs.left, [0, 1])
  tap(c, find('quit'))
  tap(c, find('tapPart'))
  pick('bag')
  assert.ok(find('tapOption', 'clue'))
  assert.ok(!find('tapOption', shown.at['data-i']))
  pick('fold')
  const main = find('tapOption', 1)
  tap(c, main)
  tap(c, main)
  await w.until(() => c.data.run.items.some(x => x.from === 'ask'), '问话赠品')
  assert.equal(w.op('ask'), 1)
  assert.equal(c.data.run.items.length, 1)
  assert.equal(c.data.run.items[0].stop, 2)
  await w.until(() => c.gs.st === 'you', '恢复主问题')
  pick(0)
  await w.until(() => c.gs.back, '旧反问')
  pick(0)
  await w.until(() => c.data.options.some(q => q.fin), '收尾')
  pick(0)
  await w.until(() => c.data.end?.win, '聊完了')
  assert.equal(w.op('ask'), 2)
  assert.equal(c.data.run.items.length, 1)
  tap(c, find('tapClose'))
  await w.until(() => w.scene === 'story', '回到故事')
})

async function mixed(t, latitude) {
  const w = await station(t), p = w.page, run = w.run
  const item = { kind: 'ITEM', id: run.items[0].id, name: run.items[0].name, quantity: 2, content: '不可透传' }
  const view = { sessionId: Number(run.sessionId), version: run.stateVersion, status: 'ACTIVE', scope: 'PLAYER',
    inventoryEnabled: true, allowDiscard: true, capacity: 8, contents: [item, { ...item, id: 'empty', quantity: 0 }],
    pending: { grant: { itemId: 'waiting', name: '待领样品', quantity: 1 } } }
  let respond = () => view
  const calls = []
  const api = require('../../../pages/play/utils/theme-backpack.js').methods(async (_, method, data) => {
    calls.push({ method, data })
    return { code: 200, data: await respond() }
  })
  p.refreshThemeBackpack = api.refreshThemeBackpack
  p._themePersonalCommand = api._themePersonalCommand
  p.refreshRouteState = async () => true
  position(p, latitude)
  enter(p)
  await w.until(() => w.stage.c.kids['run-pet-mode']?.data.part?.now, '问话入口')
  const c = w.stage.c.kids['run-pet-mode']
  const find = key => buttons(mode, c.data).find(n => n.at.bindtap === 'tapOption' && n.at['data-i'] === key)
  tap(c, buttons(mode, c.data).find(n => n.at.bindtap === 'tapPart'))
  const theme = () => buttons(mode, c.data).filter(n => n.at.bindtap === 'tapOption' && W.text(n).includes('主题'))
  return { w, p, c, view, item, find, theme, calls, reply(fn) { respond = fn } }
}

test('距离未知保留旧问话，到站才可出示同名同号的两种物品，失去距离撤回', async t => {
  const { w, p, c, item, find, theme, calls } = await mixed(t)
  assert.ok(find(0))
  assert.ok(!find('bag'))
  position(p, 1)
  await w.until(() => find('bag'), '到站可出示')
  tap(c, find('bag'))
  await w.until(() => theme().length === 1, '同局主题物品')
  assert.equal(String(calls.at(-1).data.sessionId), w.run.sessionId)
  assert.equal(c.data.options.filter(q => q.t.includes(item.name)).length, 2)
  assert.equal(new Set(c.data.options.map(q => q.i)).size, c.data.options.length)
  assert.doesNotMatch(JSON.stringify(c.data.data), /不可透传|待领样品/)
  tap(c, theme()[0])
  await w.until(() => c.gs.back, '可追问数量')
  const old = find(0)
  position(p)
  await w.until(() => !c.gs.back && !find('bag'), '撤回')
  tap(c, old)
  assert.deepEqual(c.gs.left, [0, 1])
  assert.equal(w.op('ask'), 0)
})

test('旧问话仍可用，出示要求有效精度和未取整的站内距离', async t => {
  const { MAX_ACCURACY_M } = require('../../../pages/play/utils/play-accuracy.js')
  const { p, c, find, w } = await mixed(t, 1)
  const seen = []
  for (const [accuracy, metres] of [[undefined, 0], [-1, 0], [999, 0], [MAX_ACCURACY_M + 1, 0], [5, 20.3], [MAX_ACCURACY_M, 19.9]]) {
    p._loc = { latitude: 1 + metres / 6371000 * 180 / Math.PI, longitude: 1, accuracy }
    p._dicePet.locate()
    await sleep(80)
    assert.ok(find(0))
    seen.push(!!find('bag'))
  }
  assert.deepEqual(seen, [false, false, false, false, false, true])
  const { STALE_FIX_MS } = require('../../../pages/play/utils/play-location-once.js')
  p._loc.capturedAt = Date.now() - STALE_FIX_MS - 1
  await sleep(250)
  assert.ok(!find('bag'))
  position(p, 1)
  await w.until(() => find('bag'), '新读数可出示')
  p._loc = null
  await sleep(250)
  assert.ok(!find('bag'))
  assert.equal(w.op('ask'), 0)
})

async function presentTheme(x) {
  const { c, w, theme, find } = x
  tap(c, find('bag'))
  await w.until(() => theme().length === 1, '主题物品')
  tap(c, theme()[0])
  await w.until(() => c.gs.back && find(0), '数量追问')
  return find(0)
}

test('同局同版本持有不变，开关背包后恢复追问，旧点击作废', async t => {
  const x = await mixed(t, 1)
  const { p, w, c, view, find, reply } = x
  const old = await presentTheme(x)
  let release
  reply(() => new Promise(resolve => { release = resolve }))
  tap(p, buttons(top, p.data).find(n => n.at['data-do'] === 'bag'))
  await w.until(() => p.data.themeBackpackOpen && release, '打开背包')
  const pending = p._themeLoading
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice && !c.data.options.some(q => q.t === W.text(old)), '确认前收起追问')
  tap(c, old)
  release({ ...view, contents: view.contents.map(x => ({ ...x })) })
  assert.equal(await pending, true)
  await sleep(100)
  assert.equal(W.text(find(0)), W.text(old))
  tap(c, old)
  assert.equal(c.gs.st, 'you')
  const fresh = find(0)
  tap(c, fresh)
  tap(c, fresh)
  await w.until(() => c.data.log.some(q => q.t.includes('2 件')), '恢复后可点')
  assert.deepEqual(c.gs.left, [0, 1])
  assert.equal(w.op('ask'), 0)
})

test('相同回执不会复活刷新前的出示按钮，快速开关后仍能用新按钮追问', async t => {
  const x = await mixed(t, 1)
  const { w, p, c, find, theme } = x
  tap(c, find('bag'))
  const item = theme()[0]
  const openBag = () => tap(p, buttons(top, p.data).find(n => n.at['data-do'] === 'bag'))
  openBag()
  await p._themeLoading
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice && theme().length, '刷新后回到列表')
  tap(c, item)
  assert.equal(c.gs.st, 'you')
  tap(c, theme()[0])
  await w.until(() => c.gs.back && find(0), '可追问')
  const old = find(0)
  openBag()
  await p._themeLoading
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice && find(0) && find(0).at['data-turn'] !== old.at['data-turn'], '回执先于关包')
  assert.equal(W.text(find(0)), W.text(old))
  tap(c, old)
  assert.equal(c.gs.st, 'you')
  assert.equal(w.op('ask'), 0)
})

test('版本改变、数量减少或刷新失败后，旧状态重来不能恢复追问', async t => {
  const x = await mixed(t, 1)
  const { p, w, c, view, item, find, reply } = x
  for (const result of [{ ...view, contents: [{ ...item, quantity: 1 }] }, null, { ...view, version: view.version + 1 }]) {
    const old = await presentTheme(x)
    reply(() => result)
    await p.refreshThemeBackpack()
    reply(() => view)
    await p.refreshThemeBackpack()
    await w.until(() => find('bag'), '失效后恢复主问题')
    tap(c, old)
    assert.equal(c.gs.back, null)
    assert.deepEqual(c.gs.left, [0, 1])
  }
  assert.equal(w.op('ask'), 0)
})

test('主题物品减一、移除、旧响应和切局同数量均不能复用旧追问', async t => {
  const { w, p, c, item, view, calls, find, theme, reply } = await mixed(t, 1)
  tap(c, find('bag'))
  await w.until(() => theme().length === 1, '正式入口自动同步主题背包')
  const oldItem = theme()[0]
  tap(c, oldItem)
  await w.until(() => c.gs.back, '出示两件')
  const old = find(0)
  let release
  reply(() => new Promise(resolve => { release = resolve }))
  tap(p, buttons(top, p.data).find(n => n.at['data-do'] === 'bag'))
  await w.until(() => p.data.themeBackpackOpen && release, '打开背包等待刷新')
  const late = p._themeLoading
  const one = { ...view, version: view.version + 1, contents: [{ ...item, quantity: 1 }] }
  reply(() => one)
  // 同名物品按实际格子打开，等分包把这次点击交给页面。
  const { rig } = require('../m7-bag/kit.js')
  const host = rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')[1]
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p
  bag._attached = true
  bag.setData({ show: host.show, bag: host.bag, nodes: host.nodes, tab: host.tab, busy: host.busy })
  const { find: rows } = require('../m7-f/wxml-tree.js')
  const [, slot] = rows(bag.tree(), 'pb-slot').find(([, a]) => a['data-id']?.id === item.id && a['data-id'].run === false)
  bag[slot.bindtap]({ currentTarget: { dataset: { id: slot['data-id'] } } })
  const [, button] = rows(bag.tree(), 'pb-sbtn').find(([, a]) => a['data-operation'] === 'DISCARD')
  bag[button.bindtap]({ currentTarget: { dataset: { id: button['data-id'], operation: button['data-operation'] } } })
  const [type, detail] = bag.events.shift()
  const before = calls.length
  assert.equal(type, 'action')
  assert.equal(await p[host['bind:' + type]]({ type, detail }), true)
  assert.equal(calls.length, before + 1)
  await w.until(() => !p.data.themeBagBusy, '丢弃回执')
  assert.equal(calls.at(-1).method, 'POST')
  release(view)
  await late
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice, '背包收起')
  assert.equal(c.gs.back, null)
  tap(c, old)
  await w.until(() => find('bag'), '物品变化后返回主问题')
  tap(c, find('bag'))
  tap(c, oldItem)
  assert.equal(c.gs.st, 'you')
  tap(c, theme()[0])
  await w.until(() => c.gs.back, '剩一件')
  tap(c, find(0))
  await w.until(() => c.data.log.some(q => q.t.includes('1 件')), '数量来自新回执')
  reply(() => ({ ...one, version: one.version + 1, contents: [] }))
  await p.refreshThemeBackpack()
  tap(c, find('bag'))
  assert.equal(theme().length, 0)
  const newer = { ...one, version: one.version + 3 }
  for (const invalid of [one, { ...newer, sessionId: view.sessionId + 1 }, { ...newer, sessionId: null },
    { ...newer, scope: 'TEAM' }, { ...newer, status: 'ENDED' }, { ...newer, inventoryEnabled: false },
    { ...newer, contents: [] }, { ...newer, contents: [{ ...item, pending: true }] }]) {
    reply(() => invalid)
    await p.refreshThemeBackpack()
    await sleep(50)
    assert.equal(theme().length, 0)
  }
  reply(() => new Promise(resolve => { release = resolve }))
  const previous = p.refreshThemeBackpack()
  p._routeState.sessionId = String(view.sessionId + 1)
  release(newer)
  await previous
  await sleep(50)
  assert.equal(theme().length, 0)
  assert.deepEqual(c.gs.left, [0, 1])
  assert.equal(w.op('ask'), 0)
})

test('切局同站同数量，旧出示和追问不能落入新局；刷新中身份失效不再展示', async t => {
  const { w, p, c, view, find, theme, reply } = await mixed(t, 1)
  tap(c, find('bag'))
  await w.until(() => theme().length, '第一局')
  const oldItem = theme()[0]
  tap(c, oldItem)
  await w.until(() => c.gs.back, '第一局追问')
  const oldBack = find(0)
  const sessionId = String(view.sessionId + 1)
  reply(() => ({ ...view, sessionId }))
  p._routeState.sessionId = sessionId
  w.stage.c._go({ type: 'run', run: { ...w.run, sessionId } })
  await w.until(() => w.scene === 'story', '换局回故事')
  enter(p)
  const pet = () => w.stage.c.kids['run-pet-mode']
  await w.until(() => pet()?.data.part?.now, '新局同站')
  const next = pet()
  const option = key => buttons(mode, next.data).find(n => n.at.bindtap === 'tapOption' && n.at['data-i'] === key)
  tap(next, buttons(mode, next.data).find(n => n.at.bindtap === 'tapPart'))
  tap(next, option('bag'))
  await w.until(() => option(oldItem.at['data-i']), '新局同物品同数量')
  tap(next, oldItem)
  assert.equal(next.gs.st, 'you')
  tap(next, option(oldItem.at['data-i']))
  await w.until(() => next.gs.back, '新局追问')
  tap(next, oldBack)
  assert.ok(next.gs.back)
  let release
  reply(() => new Promise(resolve => { release = resolve }))
  const before = p.refreshThemeBackpack()
  p._playOwner = ''
  release({ ...view, sessionId })
  assert.equal(await before, false)
  await w.until(() => !next.gs.back && !option('bag'), '身份不明撤回')
  assert.equal(w.op('ask'), 0)
})

test('物品操作回执迟到时身份已失效，不再重读其他局的背包', async t => {
  const { w, p, c, view, item, find, theme, reply, calls } = await mixed(t, 1)
  tap(c, find('bag'))
  await w.until(() => theme().length, '操作前已入包')
  let release
  reply(() => new Promise(resolve => { release = resolve }))
  const post = p._themePersonalCommand('DISCARD', item.id)
  assert.equal(calls.at(-1).method, 'POST')
  const count = calls.length
  p._playOwner = ''
  reply(() => view)
  release({ ...view, version: view.version + 1, contents: [] })
  await post
  assert.equal(calls.length, count)
  await w.until(() => !theme().length, '回执不能恢复出示')
})
