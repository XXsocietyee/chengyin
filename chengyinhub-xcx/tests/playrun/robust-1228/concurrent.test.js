'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X } = require('../story-page/kit.js')
const { ACTIONS } = require('../../../pages/playrun/core/contract.js')
const { createRunApi } = require('../../../pages/playrun/core/run-api.js')
const wire = require('../../../pages/playrun/components/run-stage/engine/wire.js')
const root = '/api/play/check/run/'
const duel = fs.readFileSync(X + '/pages/playrun/components/run-duel/index.wxml', 'utf8')
const plus = duel.match(/aria-label="花 1 点幸运加 1[^>]*catchtap="(\w+)"/)[1]

test('两台同时补点，甲的请求迟到；两边各按两次，两边都看到只扣一点', async t => {
  const a = await open({ rolls: [14, 8, 9], done: new Set([1, 2, 3]) })
  t.after(() => a.close())
  const start = a.call('POST', root + 'start', { pet: 'peng' }).data
  a.call('POST', root + 'points', start.suggest)
  for (const stop of a.done) a.call('GET', '/dev/stop', { stop, clean: 0 })
  const initial = a.call('POST', root + 'roll', { at: 'mid' }).data
  const pages = []
  async function prepare(w) {
    await w.enter()
    await w.until(() => w.stage.c?.kids['run-duel']?.data.ask, '可补点')
    const c = w.stage.c.kids['run-duel']
    assert.equal(c.data.nudge, initial.stat.luck)
    const send = w.app.sendRequest, pending = []
    w.app.sendRequest = r => r.url === root + 'nudge' ? pending.push(() => send(r)) : send(r)
    pages.push({ w, c, pending })
  }
  await prepare(a)
  const b = await open({ user: a.user, done: new Set(a.done) })
  t.after(() => b.close())
  await prepare(b)
  for (const { w, c, pending } of pages) {
    c[plus]()
    c[plus]()
    await w.until(() => pending.length, '请求已到')
    assert.equal(pending.length, 1)
  }
  for (const { w, c, pending } of pages.reverse()) {
    pending[0]()
    await w.until(() => c.data.ask && c.data.nudge === initial.stat.luck - 1 && !w.stage.c._s.flight, '显示剩余幸运')
    assert.equal(pending.length, 1)
  }
  const latest = a.call('GET', root + 'state', {}).data
  assert.equal(latest.stateVersion, initial.stateVersion + 1)
  assert.equal(latest.mid.nudges, 1)
  for (const { w } of pages) {
    assert.deepEqual(w.run.mid, latest.mid)
    assert.deepEqual(w.run.stat, latest.stat)
    assert.equal(w.run.stateVersion, latest.stateVersion)
  }
})

// 穷举舞台到请求层的所有写命令。其他用例从按钮验证点击，下面专门卡住离页和回包的顺序。
const cases = {
  start: [{ pet: 'peng' }], points: [{ hp: 4, sta: 5, luck: 5 }],
  heal: [{ what: 'hp' }, { what: 'sta', ball: 1 }, { what: 'all', ball: 2 }],
  deed: [{ stop: 1 }], take: [{ stop: 1 }], touch: [{ stop: 1 }],
  ask: [{ stop: 1, i: 0 }], side: [{ payload: { optionId: 'a' } }],
  check: [0, 1].map(stop => ({ stop, payload: { i: 0 } })),
  hint: [{ stop: 0 }, { stop: 1 }],
  item: ['use', 'drop', 'take'].map(action => ({ do: action, stop: 1, from: 'ask' }))
}
for (const op of ['roll', 'reroll', 'nudge', 'accept']) cases[op] = [{ at: 'mid' }, { at: 'end' }]

test('每种会写入本局的命令都有连点和离页用例', () => {
  assert.deepEqual(Object.keys(cases).sort(), Object.keys(ACTIONS).sort())
})

for (const [op, variants] of Object.entries(cases)) for (const args of variants) {
  test(op + ' ' + JSON.stringify(args) + '：重复提交后立即离页，发一笔，晚回包不再更新页面', async () => {
    const snapshot = { enabled: true, sessionId: '1', stateVersion: 1, side: { tries: 0, hints: [] },
      mid: { rerolls: 0 }, end: { rerolls: 0 }, heals: { hp: 0, sta: 0 } }
    const requests = [], views = []
    const api = createRunApi({ topicId: 1, onRun: s => views.push(s), send: (url, method, data) =>
      method === 'GET' ? Promise.resolve({ code: 200, data: snapshot })
        : new Promise(resolve => requests.push({ url, data, resolve })) })
    await api.state()
    const jobs = [wire.run(api, { op, args }), wire.run(api, { op, args })]
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, root + op)
    assert.equal(requests[0].data.sessionId, snapshot.sessionId)
    assert.equal(api.pending(), op)
    api.free()
    requests[0].resolve({ code: 200, data: { ...snapshot, stateVersion: 2 } })
    await Promise.all(jobs)
    assert.equal(api.pending(), '')
    assert.equal(requests.length, 1)
    assert.deepEqual(views, [snapshot])
  })
}
