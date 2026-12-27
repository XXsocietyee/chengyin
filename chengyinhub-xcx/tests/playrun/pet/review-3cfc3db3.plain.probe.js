'use strict'
// 3cfc3db3 独审：没有掷骰局时，父版本和被审版本的 setData、请求、返回值逐字比。
// 跑时从 git 取父版本，临时写成 pages/play/utils/_base_tb.js，跑完删。
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const acts = require('../../../pages/playkit/utils/theme-backpack-acts.js')
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const BASE = path.join(rig.XCX, 'pages/play/utils/_base_tb.js')
fs.writeFileSync(BASE, execFileSync('git', ['show', '3238a5fd:chengyinhub-xcx/pages/play/utils/theme-backpack.js'], { cwd: rig.XCX }))
test.after(() => fs.rmSync(BASE, { force: true }))
const tick = () => new Promise(setImmediate)

const item = { kind: 'ITEM', id: 'thing', name: '旧物', quantity: 1, stat: 'HP', delta: 1 }
const view = (n, items) => ({ topicId: 1, sessionId: 21, version: n, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true, allowDiscard: true, contents: items })
const CHANGES = { 不变: () => {}, 丢局号: p => { p._routeState = { sessionId: '', version: 0 }; p._serverRunKey = '' }, 换局: p => { p._routeState = { sessionId: '22', version: 1 } },
  换账号: p => { p._playOwner = 'u2' }, 换代次: p => { p._playLoginContext = { generation: 2 } }, 换主题: p => { p.data.topicId = 2 } }
const REPLIES = { 成功: { code: 200, data: view(2, []) }, 拒绝: { code: 500, msg: '不行' }, 断网: { netFail: true }, 网关错: { code: 502, httpFail: true }, 空: { code: 200 } }

async function walk(file, op, reply, change, early) {
  Math.random = () => 0.5; Date.now = () => 1000
  const mod = require('../../../pages/play/utils/' + file)
  const p = rig.page(), log = [], net = []
  const api = (u, method, data) => new Promise(resolve => { log.push(['req', u, method, rig.clone(data)]); net.push({ method, resolve }) })
  Object.assign(p, mod.methods(api), acts.methods(mod.kit(api)), { _playOwner: 'u1', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '21', version: 1 } })
  p._stopThemePoll = () => {}
  const set = p.setData
  p.setData = function (patch, cb) { log.push(['set', rig.clone(patch)]); return set.call(this, patch, cb) }
  const drain = async (r) => { await tick(); while (net.length) { net.shift().resolve(r); await tick() } }
  const done = (name, v) => Promise.resolve(v).then(x => log.push([name, x]), () => log.push([name, 'reject']))
  let w = done('open', p.openThemeBackpack()); await drain({ code: 200, data: view(1, [item]) }); await w
  w = done('op', p.onThemeBagAction({ detail: { operation: op, id: 'thing' } })); await tick()
  const post = net.shift()
  if (early) { CHANGES[change](p); if (post) post.resolve(REPLIES[reply]) } else { if (post) post.resolve(REPLIES[reply]); await drain({ netFail: true }); CHANGES[change](p) }
  await drain({ netFail: true }); await w
  for (const [name, fn] of [['poll', () => p.refreshThemeBackpack()], ['again', () => p.onThemeBagAction({ detail: { operation: op, id: 'thing' } })], ['reopen', () => (p.closeThemeBackpack(), p.openThemeBackpack())], ['retry', () => p.retryThemeBagAction()]]) {
    w = done(name, fn()); await drain({ netFail: true }); await w
  }
  return JSON.stringify(log)
}

test('没有掷骰局：两版逐字一样', async () => {
  let n = 0
  for (const op of ['USE', 'DISCARD', 'RECEIVE']) for (const reply of Object.keys(REPLIES)) for (const change of Object.keys(CHANGES)) for (const early of [false, true]) {
    const a = await walk('_base_tb.js', op, reply, change, early), b = await walk('theme-backpack.js', op, reply, change, early)
    assert.ok(a.includes('"POST"'), '没走到写')
    assert.equal(b, a, [op, reply, change, early].join()); n++
  }
  assert.equal(n, 180)
})
