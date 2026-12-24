'use strict'
// 不掷骰的主题，连线、分类、排序、选字也是交一步判一步：错的当场说，对的留着，全对以后自己把整份交上去
const test = require('node:test'), assert = require('node:assert/strict')
const { open } = require('./kit.js')
const go = async (t, o) => { const w = await open(o); t.after(() => w.close()); await w.enter(); await w.start(1); return w }
const sent = (w, op) => w.srv.sent.filter((x) => x[0] === op)

for (const kind of ['match', 'sorting', 'order', 'spell']) test(kind + '：错一步当场判，对完只交一次整份，走到下一站', async (t) => {
  const w = await go(t, { kinds: [kind] }); assert.equal(w.step, true, '没有一步一判')
  await w.give(kind, false); assert.equal(sent(w, 'action').length, 0, '错一步就交了整份'); assert.equal(w.page.data.quiz.run.judges['9001'].result, 'wrong')
  await w.give(kind, true); await w.go(); await w.until(() => w.done.has(1), '走完', 8000)
  const act = sent(w, 'action'); assert.equal(act.length, 1, '整份撞了版本号'); assert.equal(act[0][1].version, w.srv.sessions[9001].version - 1)
})

test('连线：推上去一对就问一次，对的留着；返回再进来还在', async (t) => {
  const w = await go(t, { kinds: ['match'] })
  w.answer({ pairs: [['a', '1']] }); await w.until(() => w.page.data.quiz.run.judges && w.page.data.quiz.run.judges['9001'].seq === 1, '判了一对')
  assert.deepEqual(JSON.parse(sent(w, 'check')[0][1].payload), { pair: ['a', '1'] }); assert.equal(sent(w, 'check')[0][1].nodeId, '9001')
  w.page.closePlayKit(); await w.until(() => !w.shell || w.ph === 'closed', '收了', 6000); w.card(1); await w.until(() => w.ph === 'play', '又打开', 6000)
  assert.deepEqual(w.shell._m.view().data.done.pairs || w.page.data.quiz.run.judges['9001'].done.pairs, [['a', '1']])
})

test('没交上：出「再交一次」，交了接着判', async (t) => {
  const w = await go(t, { kinds: ['order'] }); let off = true; w.srv.cut = (r) => off && r.url.includes('/check/run/')
  w.answer({ order: ['a', 'b', 'c', 'd'] }); await w.until(() => w.ph === 'off', '没交上', 6000)
  off = false; w.shell._m.retry(); w.shell._flush(); await w.until(() => w.ph === 'right' || w.ph === 'read', '判对', 8000)
})

test('老后端没有这个接口：整份交，照样能做完', async (t) => {
  const w = await go(t, { kinds: ['match'], whole: true }); assert.equal(w.step, false); assert.equal(w.page.data.quiz.run, null)
  await w.give('match', true); await w.go(); await w.until(() => w.done.has(1), '走完', 8000); assert.equal(sent(w, 'check').length, 0)
})
