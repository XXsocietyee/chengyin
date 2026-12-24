'use strict'
// 12-24 net 第 3 条：run/state 一局问了 77 次。同一个版本读过了不再读；不改这一局的提交不引起重读。改过的照样读。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js')
const STATE = 'GET /api/play/check/run/state', count = (w) => w.log.filter((l) => l === STATE).length
async function story(t) {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await sleep(60)
  return w
}
const hint = (w) => { const p = w.page; p.data.game = { nodeId: 9001, puzzleScoring: true }; p._beginLegacyHint = () => ({}); p._isLegacyHintCurrent = () => false; p._finishLegacyHint = () => p.setData({ hintUnlocking: false }); p.useHint() }

test('看了提示（改过这一局）：读一次；接着重读 nodes，版本没动就不再读', async (t) => {
  const w = await story(t); let n = count(w)
  hint(w); await sleep(120); assert.ok(w.log.includes('POST /api/play/puzzle/hint')); assert.equal(count(w) - n, 1)
  for (let i = 0; i < 5; i += 1) { w.page.loadData(); await sleep(60) }
  assert.equal(count(w) - n, 1, '同一个版本又读了')
  n = count(w); await w.stop(); assert.equal(count(w) - n, 1, '走过一站，版本变了，要读'); assert.equal(w.run.road.now > 1, true)
})
test('不改这一局的提交（队伍、步数、暂停快照）：不重读', async (t) => {
  const w = await story(t), n = count(w), p = w.page
  p.data.activityId = 31; p._leadOperationContext = () => ({ activityId: 31 }); p._isLeadOperationContextCurrent = () => false; p.leadStart(); await sleep(150)
  assert.ok(w.log.includes('POST /api/club/lead/start')); assert.equal(count(w), n)
})
test('没读成的不算读过：下一次重读 nodes 会补上', async (t) => {
  const w = await story(t), app = getApp(), send = app.sendRequest; let off = true
  app.sendRequest = (r) => (off && r.url.endsWith('/run/state') ? (w.log.push('x'), setImmediate(() => r.fail({ errMsg: 'request:fail' }))) : send(r)); t.after(() => { app.sendRequest = send })
  w.done.add(1); w.call('GET', '/dev/stop', { topicId: 1, stop: 1, kind: 'image' }); w.page.loadData(); await sleep(120); assert.ok(w.log.includes('x'))
  off = false; const n = count(w); w.page.loadData(); await sleep(120); assert.ok(count(w) > n)
})
