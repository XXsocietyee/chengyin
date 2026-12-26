'use strict'
// 3cfc3db3 独审：四条旧问题还在不在。每条断言的是“现象”，过了 = 现象还在。
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const panel = require('../../../pages/playrun/components/panel-items/index.js')
const tick = () => new Promise(setImmediate)

const run = id => ({ enabled: true, sessionId: id, stateVersion: 1, leg: { play: 'walk', stop: 1 }, road: { now: 1, nodeId: '1' },
  items: [{ stop: 1, name: '茶', in: 'bag', from: '', stat: 'hp', d: 1 }], zero: [], answers: [], stat: { hp: 1 }, caps: { hp: 5 } })
const view = (more) => ({ topicId: 1, sessionId: 21, version: 1, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true, contents: [], ...more })
function page() {
  const net = [], p = rig.page()
  Object.assign(p, rig.kit.methods((u, method, data) => new Promise(resolve => net.push({ method, data: rig.clone(data), resolve }))),
    { _playOwner: 'u1', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '21', version: 1 }, onDiceAct: () => {} })
  return { p, net }
}
function protoBag(p) {
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p; bag._attached = true; bag._syncSheet = () => {}
  return bag
}
const toRun = (p, id) => { p._routeState = { sessionId: id, version: 1 }; p._applyBagRun(run(id), panel) }
async function loaded(data) {
  const x = page()
  const read = x.p.refreshThemeBackpack(); x.net.shift().resolve({ code: 200, data }); await read
  return x
}

test('旧一（主路径已挡住）：详情开着换局，点丢弃只关面板', () => {
  const { p } = page(); toRun(p, '21'); p.setData({ themeBackpackOpen: true })
  const bag = protoBag(p); bag.setData({ bag: p.data.themeBag, show: true })
  bag.openItem({ currentTarget: { dataset: { id: 'run:1' } } })
  toRun(p, '22')
  bag.onAction({ currentTarget: { dataset: { operation: 'DISCARD', id: 'run:1' } } })
  assert.deepEqual(bag.events.map(e => e[0]), ['close'])
})

test('旧一（残留）：开面板时还没有任何局号，之后换局，同编号的点击照发', () => {
  const { p } = page(); p._routeState = { sessionId: '', version: 0 }; p.setData({ themeBackpackOpen: true })
  const bag = protoBag(p); bag.setData({ bag: p.data.themeBag, show: true })
  toRun(p, '21'); bag.setData({ bag: p.data.themeBag })
  bag.openItem({ currentTarget: { dataset: { id: 'run:1' } } })
  toRun(p, '22'); bag.setData({ bag: p.data.themeBag })
  bag.onAction({ currentTarget: { dataset: { operation: 'DISCARD', id: 'run:1' } } })
  assert.deepEqual(bag.events, [['action', { operation: 'DISCARD', id: 'run:1' }]])
})

test('旧二：本局物品已经没了，点击落到主题的 POST', async () => {
  const x = page(); const { p, net } = x
  p._applyBagRun(run('21'), panel)
  const read = p.refreshThemeBackpack(); net.shift().resolve({ code: 200, data: view() }); await read
  p._applyBagRun({ ...run('21'), items: [] }, panel)
  p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'run:1' } }); await tick()
  assert.deepEqual(net.map(c => [c.method, c.data.contentId]), [['POST', 'run:1']])
})

test('旧三：上一条的重试按钮，重试了换上来的另一条命令', async () => {
  const contents = ['a', 'b'].map(id => ({ kind: 'ITEM', id, name: id, quantity: 1, stat: 'HP', delta: 1 }))
  const { p, net } = await loaded(view({ contents, allowDiscard: true }))
  const button = () => p.retryThemeBagAction()   // 页面上的按钮只绑方法名，不带是哪一条
  let sent = p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'a' } }); net.shift().resolve({ netFail: true }); await sent
  sent = button(); net.shift().resolve({ code: 200, data: view({ version: 2, contents: contents.slice(1), allowDiscard: true }) }); await tick()
  while (net.length) net.shift().resolve({ code: 200, data: view({ version: 2, contents: contents.slice(1), allowDiscard: true }) })
  await sent
  sent = p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'b' } }); const second = net.shift(); second.resolve({ netFail: true }); await sent
  button(); await tick()
  assert.deepEqual(net.map(c => c.data), [second.data])
})

test('旧四：确认框开着时待领取换成了另一件，确认提交的是换上来的那件', async () => {
  const over = (name, version) => view({ version, status: 'ENDED', claimOnly: true, allowedActions: [{ operation: 'RECEIVE', contentId: 's1' }], pending: { s1: { itemId: name, name } } })
  const { p, net } = await loaded(over('手电', 1))
  assert.equal(await p.openThemePendingClaim('s1'), true)
  p._applyThemeView(over('绳子', 2))
  assert.equal(p.data.themePendingClaim.reward.name, '手电')
  p.confirmThemePendingClaim(); await tick()
  assert.deepEqual(net.map(c => [c.method, c.data.operation, c.data.contentId, c.data.expectedVersion]), [['POST', 'RECEIVE', 's1', 2]])
})
