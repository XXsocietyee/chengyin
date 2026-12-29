'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start, again } = require('../story-gate/kit.js')

test('判对后断网退出，重进先读正文，题面包迟到仍核对并只补交本站一次', async t => {
  const a = await start(t, {})
  a.page.onStoryDone()
  await a.until(a.can, '开题')
  const refresh = a.page.refreshRouteState
  a.page.refreshRouteState = () => { a.off = true; return refresh.call(a.page) }
  await a.give('choice', true)
  await a.until(() => a.ph === 'read', '判对回执')
  assert.equal(a.posts.length, 0)
  let release
  const waiting = new Promise(resolve => { release = resolve })
  const b = await again(t, a, { pack: id => id.endsWith('/story/quiz.js') ? waiting : undefined })
  await b.until(() => b.page.data.order === 'read' && b.paras().length, '先见正文')
  assert.equal(b.posts.length, 0, '没核对不能代交')
  release()
  await b.until(() => b.count() === 1, '核对后补到第一站')
  assert.deepEqual([...b.done], [1])
  assert.equal(b.posts.length, 1)
  assert.deepEqual(b.asked, [])
})
