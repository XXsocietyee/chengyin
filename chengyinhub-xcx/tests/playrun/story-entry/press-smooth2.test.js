'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { start, X } = require('../q-stuck/kit.js')
const handler = /class="dc-go dc-action"[^>]*catchtap="(\w+)"/.exec(fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8'))[1]

for (const kind of ['choice', 'image']) test('从站卡按下到可答：' + kind, async t => {
  const w = await start({ cut: true, kinds: [kind], body(d) {
    if (d.routeState.sessionId === '71') d.routeState.sessionId = String(w.run.sessionId)
  } })
  t.after(() => w.close())
  await w.opening()
  await w.door()
  const p = w.page, d = p.data, send = w.app.sendRequest, set = p.setData
  d.sky = true
  const n = d.nodes.find(x => x.nodeId === d.nextNode.nodeId)
  const pics = ['/media/a.jpg', '/media/b.jpg']
  if (kind === 'image') n.advancedConfig = { qa: { enabled: true, options: pics.map(img => ({ img })) } }
  let release, starts = 0
  const writes = [], fetched = [], at = Date.now()
  // 每次挂真页面时台子会重新加载模块，需观察本次加载的取图器。
  const ahead = require('../../../pages/playrun/components/q-image/engine/ahead.js')
  t.mock.method(ahead, 'want', urls => fetched.push(urls))
  p.setData = function (patch, cb) {
    writes.push([Date.now() - at, Buffer.byteLength(JSON.stringify(patch)), Object.keys(patch)])
    return set.call(this, patch, cb)
  }
  w.app.sendRequest = r => {
    if (!r.url.endsWith('/advanced/start')) return send(r)
    starts++
    release = () => send(r)
  }
  p[handler]({ currentTarget: { dataset: { nodeid: n.nodeId, ch: d.chapter.id } } })
  assert.equal(d.dice.going.state, 'sent')
  await w.until(() => release, '开题请求')
  await w.until(() => d.dice.going?.state === 'wait', '慢网反馈')
  const early = fetched.slice()
  release()
  await w.until(() => w.ph === 'play', '题可作答', 8000)
  assert.ok(w.shell.data.on && d.quiz.lock)
  t.diagnostic(JSON.stringify({ writes, ready: Date.now() - at }))
  assert.equal(starts, 1)
  if (kind === 'image') assert.ok(early.some(urls => pics.every(pic => urls.some(url => url.endsWith(pic)))))
  else assert.deepEqual(early, [])
  const lock = writes.filter(([, , keys]) => keys.includes('quiz.lock') || keys.includes('dice.own'))
  assert.equal(lock.length, 1)
  assert.ok(lock[0][2].includes('quiz.lock') && lock[0][2].includes('dice.own'))
})
