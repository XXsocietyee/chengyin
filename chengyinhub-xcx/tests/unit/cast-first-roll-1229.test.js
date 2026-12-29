'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const store = new Map()
global.wx = { getStorageSync: k => store.has(k) ? JSON.parse(store.get(k)) : '', setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
  removeStorageSync: k => store.delete(k), getStorageInfoSync: () => ({ keys: [...store.keys()] }), nextTick: f => f() }
const { methods, normalizeCast } = require('../../pages/play/utils/cast-play.js')
const make = (o = {}) => Object.assign(Object.create(methods(async () => ({}))), {
  data: { topicId: '9', dice: { on: true }, chapter: { id: '701', name: '第1章' }, cast: {} }, _boundPlayOwner: () => o.owner || '5',
  _cast: normalizeCast({ enabled: true, cast: [{ id: 'a', name: '甲' }] }), setData(v) { Object.assign(this.data, v) } })
const say = (p, key) => p._castBlock({ type: 'line', key, speaker: 'a', content: '合成对白' + key }, [{ kind: 'text', text: '一句' }], {})
const ids = p => p._castInit().conversations.map(x => x.id)

test('掷前收到的对白和选择并进首掷建的局，不清空不重复，掷前那份清掉', () => {
  store.clear()
  const p = make()
  say(p, 'x'); p._castWrite({ choices: { '701:k': 1 } })
  assert.deepEqual(ids(p), ['x'])
  p._serverRunKey = '71'
  assert.deepEqual(ids(p), ['x'])
  assert.equal(p._castMine().choices['701:k'], 1)
  say(p, 'x'); say(p, 'y')
  assert.deepEqual(ids(p), ['x', 'y'])
  assert.equal(store.has('cast-dlg:5:9:local'), false)
  const again = make(); again._routeState = { sessionId: '71' }
  assert.deepEqual(ids(again), ['x', 'y'])
  assert.equal(again._castMine().choices['701:k'], 1)
  assert.equal(again._castInit().castUnread, 2)
})
test('首掷途中退出，重进后再建局，对白还在且只有一份', () => {
  store.clear()
  say(make(), 'x')
  const p = make()
  assert.deepEqual(ids(p), ['x'])
  p._serverRunKey = '72'
  assert.deepEqual(ids(p), ['x'])
})
test('建局后刷新没带局号仍归这一局；换账号、第二局、普通主题都不串', () => {
  store.clear()
  const p = make(); p._serverRunKey = '71'; say(p, 'x')
  p._serverRunKey = ''
  assert.deepEqual(ids(p), ['x'])
  p._serverRunKey = '73'
  assert.deepEqual(ids(p), [])
  p._boundPlayOwner = () => '6'; p._serverRunKey = ''
  assert.deepEqual(ids(p), [])
  const n = make(); n.data.dice.on = false; say(n, 'z'); n._routeState = { sessionId: '80' }
  assert.deepEqual(ids(n), [])
})
