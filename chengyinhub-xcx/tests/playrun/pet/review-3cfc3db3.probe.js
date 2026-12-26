'use strict'
// 3cfc3db3 独审探针：局号短暂消失。文件名不带 .test，默认不跑；手跑：node --test tests/playrun/pet/review-3cfc3db3.probe.js
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const panel = require('../../../pages/playrun/components/panel-items/index.js')

const tick = () => new Promise(setImmediate)
async function boot(op = 'DISCARD') {
  const net = [], all = []
  const p = rig.page({ topicId: 7 })
  const api = rig.kit.methods((url, method, data) => new Promise(resolve => { const c = { method, data: rig.clone(data), resolve }; net.push(c); all.push(c) }))
  Object.assign(p, api, { _playOwner: 'u1', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '21', version: 1 } })
  const run = { enabled: true, sessionId: '21', stateVersion: 1, leg: { play: 'walk', stop: 1 }, road: { now: 1, nodeId: '1' }, items: [], zero: [], answers: [] }
  const item = { kind: 'ITEM', id: 'thing', name: '旧物', quantity: 1, stat: 'HP', delta: 1 }
  const view = { topicId: 7, sessionId: 21, version: 1, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true, allowDiscard: true, contents: [item] }
  p._applyBagRun(run, panel)
  p.openThemeBackpack()
  net.shift().resolve({ code: 200, data: view })
  await p._themeLoading; await tick()
  const sent = p.onThemeBagAction({ detail: { operation: op, id: 'thing' } })
  const first = net.shift()
  assert.equal(first.method, 'POST')
  return { p, net, all, run, view, first, sent, after: { ...view, contents: [], version: 2 } }
}
const lose = p => { p._routeState = { sessionId: '', version: 0 }; p._serverRunKey = '' }
const restore = (p, id) => { p._routeState = { sessionId: id, version: 1 } }
const REPLY = { 成功: c => ({ code: 200, data: c.after }), 业务拒绝: () => ({ code: 500, msg: '不行' }), 断网: () => ({ netFail: true }) }
// 缺局号期间玩家和页面会做的事。新一份局状态指总控给了同一局的新对象。
const DURING = {
  什么都不做: () => {},
  连点和重试: async p => { for (let i = 0; i < 3; i++) { await p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'thing' } }); await p.onThemeBagAction({ detail: { operation: 'USE', id: 'thing' } }); await p.retryThemeBagAction() } },
  轮询刷新: async p => { for (let i = 0; i < 3; i++) await p.refreshThemeBackpack() },
  开关背包: async p => { p.closeThemeBackpack(); await p.openThemeBackpack() },
  来了同一局的新一份局状态: (p, c) => p._applyBagRun({ ...c.run }, panel),
}
const posts = list => list.filter(c => c.method === 'POST')

/* 回来同一局：没落定的要能用原操作号重试；最后忙碌标记落下、能再读 */
async function settle(c, expectRetry) {
  const { p, net, all, first, after } = c
  await tick()
  if (expectRetry) {
    assert.ok(p._themePending, '没确认的命令丢了')
    assert.equal(p._themePending.actionId, first.data.actionId)
    const again = p.retryThemeBagAction(); await tick()
    assert.equal(posts(all).length, 2, '重试没发出去')
    assert.deepEqual(posts(all)[1].data, first.data)
    net.splice(net.findIndex(x => x.method === 'POST'), 1)[0].resolve({ code: 200, data: after })
    await tick()
    while (net.length) net.shift().resolve({ code: 200, data: after })
    await again
  }
  assert.ok(!p._themeSending && !p.data.themeBagBusy, '忙碌没落')
  assert.ok(!p._themePending && !p.data.themeBagUnknown, '未确认没清')
  const read = p.refreshThemeBackpack(); await tick()
  assert.ok(net.length, '再也不读了')
  while (net.length) net.shift().resolve({ code: 200, data: after })
  await read
  assert.equal(new Set(posts(all).map(x => x.data.actionId)).size, 1, '发出了新操作号')
}

for (const [dn, during] of Object.entries(DURING)) {
  for (const [rn, reply] of Object.entries(REPLY)) {
    for (const when of ['局号回来前', '局号回来后']) test(`在路上丢局号｜${dn}｜${rn}在${when}到｜同一局`, async () => {
      const c = await boot(), { p, net, first, sent, all } = c
      lose(p)
      await during(p, c); await tick()
      assert.equal(posts(all).length, 1, '缺局号时发了写')
      if (when === '局号回来前') { first.resolve(reply(c)); await sent; restore(p, '21') }
      else {
        restore(p, '21'); first.resolve(reply(c)); await tick()
        while (net.length) net.shift().resolve({ code: 200, data: rn === '成功' ? c.after : c.view })
        await sent
      }
      await settle(c, when === '局号回来前' || rn === '断网')
    })
  }
  test(`结果未知后丢局号｜${dn}｜同一局`, async () => {
    const c = await boot(), { p, first, sent, all } = c
    first.resolve({ netFail: true }); await sent
    lose(p)
    const n = all.length
    await during(p, c); await tick()
    assert.equal(all.length, n, '缺局号时读或写了')
    restore(p, '21')
    await settle(c, true)
  })
}

const CHANGE = {
  另一局: p => restore(p, '22'),
  换账号: p => { p._playOwner = 'u2' },
  换登录代次: p => { p._playLoginContext = { generation: 9 } },
  换主题: p => { p.data.topicId = 8 },
}
for (const [cn, change] of Object.entries(CHANGE)) {
  for (const stage of ['结果未知后', ...Object.keys(REPLY).map(r => '回话' + r + '前换'), ...Object.keys(REPLY).map(r => '回话' + r + '后换')]) {
    for (const [dn, during] of Object.entries(DURING)) test(`不带过去｜${cn}｜${stage}｜缺号时${dn}`, async () => {
      const c = await boot(), { p, net, first, sent, all } = c
      const rn = Object.keys(REPLY).find(r => stage.includes(r))
      if (stage === '结果未知后') { first.resolve({ netFail: true }); await sent }
      lose(p)
      await during(p, c)
      if (stage.endsWith('后换')) { first.resolve(REPLY[rn](c)); await sent }
      change(p)
      if (cn !== '另一局') restore(p, '21')
      if (stage.endsWith('前换')) { first.resolve(REPLY[rn](c)); await tick() }
      const next = { ...c.view, topicId: p.data.topicId, sessionId: Number(p._routeState.sessionId), contents: [] }
      const read = p.refreshThemeBackpack(); await tick()
      while (net.length) net.shift().resolve({ code: 200, data: next })
      await read; await sent; await tick()
      const again = p.retryThemeBagAction(); await tick()
      while (net.length) net.shift().resolve({ code: 200, data: next })
      await again
      assert.equal(posts(all).length, 1, '旧命令被带过去了')
      assert.ok(!p._themePending && !p.data.themeBagBusy && !p.data.themeBagUnknown && !p._themeSending)
      assert.deepEqual(p.data.themeBag.items, [], '旧物品漏过来了')
    })
  }
}

test('最小复现：结果未知 → 丢局号 → 开背包 → 局号回来 → 再点一次丢弃', async () => {
  const c = await boot(), { p, net, all, first, sent } = c
  first.resolve({ netFail: true }); await sent
  lose(p)
  p.openThemeBackpack(); await tick()
  restore(p, '21')
  const read = p.openThemeBackpack(); await tick()
  while (net.length) net.shift().resolve({ code: 200, data: c.view })
  await read
  p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'thing' } }); await tick()
  assert.equal(posts(all).length, 2)
  assert.equal(posts(all)[1].data.actionId, first.data.actionId, '再点一次换了新操作号')
})
