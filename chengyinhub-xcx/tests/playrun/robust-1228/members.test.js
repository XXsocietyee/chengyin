'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { start, again, KINDS } = require('../story-gate/kit.js')

// 各自有局号和到站回执，同一场、同一章。第二人判对时收不到到站回执。
test('同场两人同时答对，一人掉线重进，互不替对方交卷，也不重复到站', async t => {
  const a = await start(t, { kinds: ['choice'] })
  const b = await start(t, { kinds: ['choice'] })
  const players = [a, b]
  for (const w of players) {
    w.page.setData({ activityId: 10, lead: { exists: true, status: 2, total: 2,
      currentChapterId: w.page.data.chapter.id, isLeader: w === a } })
    w.page.onStoryDone()
    await w.until(w.can, '能答题')
  }
  b.deaf = true
  for (const w of players) {
    const kid = w.shell.selectComponent('.qs__kid')
    assert.equal(kid.tag.at['bind:answer'], 'onAnswer')
    kid.triggerEvent('answer', { answer: KINDS.choice.right })
  }
  await Promise.all(players.map(w => w.until(() => w.done.has(1), '各自的到站记录')))
  for (const w of players) {
    assert.equal(w.srv.sessions[9001].state.choice.attempts, 1)
    assert.equal(w.keys.size, 1)
    assert.equal(w.posts.length, 1)
  }
  const c = await again(t, b)
  await c.until(() => c.count() === 1 && c.page.data.nextNode?.nodeId === 9002, '重进恢复到第二站')
  await a.go()
  await a.until(() => a.count() === 1 && a.page.data.nextNode?.nodeId === 9002, '队长也能走到第二站')
  assert.equal(c.keys.size, 1)
  assert.equal(a.keys.size, 1)
  assert.equal(c.srv.sessions[9001].state.choice.attempts, 1)
  assert.equal(a.srv.sessions[9001].state.choice.attempts, 1)
})
