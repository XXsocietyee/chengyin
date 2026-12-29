'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, sleep, X } = require('../story-page/kit.js')
const tag = fs.readFileSync(X + '/pages/play/dice-plain.wxml', 'utf8').match(/<cy-btn [^>]*catchtap="onPlainTap"[^>]*>/)[0]
const root = '/api/play/check/run/'
const state = w => w.call('GET', root + 'state', { topicId: 1 }).data
const posts = w => w.log.filter(l => l.startsWith('POST ' + root)).map(l => l.split('/').pop())

// 同一帧按两次。第二个事件带着原按钮的 dataset，可能晚于第一次回执。
function capture(w, label) {
  const rows = w.page.data.dice.plain
  const bi = rows.findIndex(b => b.btns.some(o => o.t === label))
  assert.ok(bi >= 0 && !w.page.data.dice.wait, label)
  const b = rows[bi], oi = b.btns.findIndex(o => o.t === label), o = b.btns[oi]
  const dataset = {}
  for (const [, k, expr] of tag.matchAll(/data-(\w+)="\{\{([^}]+)\}\}"/g)) {
    dataset[k] = new Function('b', 'o', 'bi', 'oi', 'return ' + expr)(b, o, bi, oi)
  }
  return () => w.page[tag.match(/catchtap="(\w+)"/)[1]]({ type: 'tap', currentTarget: { dataset } })
}
async function plain(t, mid = false) {
  const w = await open({ rolls: [14, 8, 7, 6], done: new Set(mid ? [1, 2, 3] : []),
    pack: () => Promise.reject(new Error('分包没下来')), say: () => false })
  t.after(() => w.close())
  if (mid) {
    const start = w.call('POST', root + 'start', { pet: 'peng' }).data
    w.call('POST', root + 'points', start.suggest)
    for (const stop of w.done) w.call('GET', '/dev/stop', { stop, clean: 0 })
    w.call('POST', root + 'roll', { at: 'mid' })
  }
  await w.enter()
  await w.until(() => w.page.data.dice.plain?.some(b => b.btns.length) && !w.page.data.dice.wait, '文字按钮', 9000)
  return w
}

for (const [label, op] of [['掷', 'start'], ['再掷', 'reroll']]) {
  test(label + '：双击跨过回执，不替玩家分点或再扣体力', async t => {
    const w = await plain(t, op === 'reroll')
    const tap = capture(w, label)
    tap()
    tap()
    await w.until(() => posts(w).length === 1 && !w.page.data.dice.wait, '第一次回执')
    const first = state(w)
    tap()
    await sleep(60)
    assert.deepEqual(posts(w), [op])
    assert.deepEqual(state(w), first)
    const next = capture(w, op === 'start' ? '就这样分' : '再掷')
    next()
    next()
    await w.until(() => posts(w).length === 2 && !w.page.data.dice.wait, '新按钮仍可用')
    if (op === 'start') assert.deepEqual(state(w).stat, first.suggest)
    else assert.equal(state(w).stat.sta, first.stat.sta - 1)
  })
}

for (const mode of ['离线', '丢回执', '超时', '服务器错误']) {
  test('文字分点遇到' + mode + '，等待结束可重试，迟到的回执不回退', async t => {
    const w = await plain(t)
    capture(w, '掷')()
    await w.until(() => state(w).start && !w.page.data.dice.wait, '开局')
    const send = w.app.sendRequest
    let delayed, attempts = 0
    w.app.sendRequest = r => {
      if (r.url !== root + 'points') return send(r)
      if (++attempts > 1) return send(r)
      if (mode === '超时') { delayed = () => send(r); return }
      if (mode === '丢回执') w.call('POST', r.url, r.data)
      if (mode === '服务器错误') return r.success({ code: 500 })
      return r.fail({ errMsg: 'request:fail' })
    }
    const tap = capture(w, '就这样分')
    tap()
    tap()
    await w.until(() => !w.page.data.dice.wait, '释放等待')
    if (mode !== '丢回执') capture(w, '就这样分')()
    await w.until(() => state(w).stat && !w.page.data.dice.wait, '分好点')
    const paid = state(w)
    if (delayed) delayed()
    await sleep(80)
    assert.deepEqual(state(w), paid)
    assert.equal(attempts, mode === '丢回执' ? 1 : 2)
    assert.equal(paid.stateVersion, 2)
    assert.ok(!w.page.data.dice.plain?.some(row => row.btns.some(b => b.op === 'points')))
  })
}

for (const op of ['start', 'points', 'roll', 'reroll', 'accept', 'heal', 'side']) {
  test('文字按钮 ' + op + ' 连点后立即离页，回包晚到，重进不会重复发放或扣点', async t => {
    const done = new Set(['start', 'points'].includes(op) ? [] : [1, 2, 3])
    const pack = () => Promise.reject(new Error('分包没下来'))
    const w = await open({ done, pack, rolls: [14, op === 'side' ? 19 : 6, ...Array(12).fill(6)] })
    t.after(() => { if (!w.page._playDisposed) w.close() })
    const seed = (name, p) => {
      const r = w.call('POST', root + name, p)
      assert.equal(r.code, 200, name)
      return r.data
    }
    if (op !== 'start') {
      const first = seed('start', { pet: 'peng' })
      if (op !== 'points') seed('points', first.suggest)
    }
    for (const stop of done) w.call('GET', '/dev/stop', { stop, clean: 0 })
    if (done.size && op !== 'roll') {
      let r = seed('roll', { at: 'mid' })
      if (op === 'heal') {
        for (let left = r.stat.sta; left > 0; left--) r = seed('reroll', { at: 'mid', seq: r.mid.rerolls })
        assert.equal(r.stat.sta, 0)
      }
    }
    await w.enter()
    const find = () => w.page.data.dice.plain?.flatMap(b => b.btns).find(b => b.op === op)
    await w.until(() => find() && !w.page.data.dice.wait, op, 9000)
    const old = state(w)
    const tap = capture(w, find().t), pending = [], send = w.app.sendRequest
    w.app.sendRequest = r => r.url === root + op ? pending.push(r) : send(r)
    tap()
    tap()
    assert.equal(pending.length, 1)
    const opts = { user: w.user, done, store: w.kept(), pack }
    w.close()
    const r = pending[0], receipt = w.call('POST', r.url, r.data)
    assert.equal(receipt.code, 200)
    r.success(receipt)
    const next = await open(opts)
    t.after(() => next.close())
    await next.enter()
    await next.until(() => next.page._plain?.run && !next.page.data.dice.wait, '新页读回', 9000)
    assert.deepEqual(posts(next), [])
    assert.equal(receipt.data.stateVersion, (old.stateVersion || 0) + 1)
    assert.deepEqual(next.page._plain.run, receipt.data)
    assert.deepEqual(state(next), receipt.data)
    assert.equal(pending.length, 1)
  })
}
