'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { start, X } = require('../story-gate/kit.js')
const draw = require('../story-page/film-draw.js')
const read = file => fs.readFileSync(path.join(X, file), 'utf8')
const card = path.join(X, 'pages/play/dice-card.wxml')
const tpl = draw.load(card)
tpl.tree = tpl.tpl.stopCard
const busy = read('pages/play/index.wxml').match(/busy:(dice\.going && dice\.going\.id == dice\.seat\.id[^}]+)/)[1]
const state = new Function('dice', 'act', 'return ' + busy)
const handler = read('pages/play/dice-card.wxml').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const all = rows => rows.flatMap(n => [n, ...all(n[3] || [])])

function subtitles(m, busy, past = false) {
  const rows = draw.tree(card, { m, busy, past }, () => null)
  return all(rows).filter(n => n[2].class === 'dc-sub').map(n => n[3][0][2])
}

async function station(t, bare) {
  const w = await start(t, { bare, lookClass: 'look--stardust look-dice' })
  const p = w.page, d = p.data, id = d.dice.seat.id
  assert.ok(d.modern && d.dice.seat.see && d.dice.cards[id].place)
  const button = () => {
    const rows = draw.tree(card, { m: d.dice.cards[id], look: d.dice.look, busy: state(d.dice, d.act) }, () => null)
    return all(rows).find(n => n[2].class === 'dc-go dc-action')
  }
  const label = () => button()[3][0][2]
  const attrs = button()[2]
  const tap = () => p[handler]({ currentTarget: { dataset: { nodeid: attrs['data-nodeid'], ch: attrs['data-ch'] } } })
  const next = p.continueChapterStory
  let attempts = 0
  p.continueChapterStory = function () { attempts++; return next.call(this) }
  return { w, d, label, tap, attempts: () => attempts }
}

test('到站断网后反复重试：立即等待，失败可再点，联网只到站一次', async t => {
  const { w, d, label, tap, attempts } = await station(t, true)
  assert.equal(label(), '已到达')
  w.off = true
  tap()
  const failed = async () => {
    await w.until(() => d.dice.going?.state === 'late', '到站失败')
    assert.equal(label(), '再试一次')
    assert.equal(w.count(), 0)
    assert.equal(w.posts.length, 0)
  }
  await failed()
  d.netOff = true
  tap()
  tap()
  assert.equal(attempts(), 2, '连点重入了到站流程')
  assert.equal(label(), '正在准备')
  await failed()
  assert.equal(w.sent.length, 2)
  w.off = d.netOff = false
  tap()
  tap()
  assert.equal(label(), '正在准备')
  await w.until(() => w.count() === 1 && !d.dice.going, '到站回执')
  assert.equal(attempts(), 3)
  assert.equal(w.posts.length, 1)
})

test('带玩法的到站卡：断网标记尚未更新时，重试等真实开题回包', async t => {
  const { w, d, label, tap, attempts } = await station(t, false)
  const current = () => subtitles(d.dice.cards[d.dice.seat.id], state(d.dice, d.act))
  const initial = current()
  w.off = true
  tap()
  await w.until(() => d.dice.going?.state === 'late', '断网')
  assert.equal(label(), '再试一次')
  assert.deepEqual(current(), ['没确认到站'])
  w.off = false
  d.netOff = true
  const send = w.app.sendRequest
  let release
  w.app.sendRequest = r => {
    if (!r.url.endsWith('/advanced/start')) return send(r)
    assert.equal(release, undefined)
    release = () => send(r)
  }
  tap()
  assert.equal(label(), '正在准备')
  assert.deepEqual(current(), initial)
  await w.until(() => release, '已重发')
  await w.until(() => d.dice.going?.state !== 'sent', '仍在等待')
  assert.equal(d.dice.going.state, 'wait')
  assert.deepEqual(current(), initial)
  tap()
  assert.equal(attempts(), 2)
  assert.equal(w.count(), 0)
  release()
  await w.until(w.can, '原题打开')
  assert.equal(w.posts.length, 0)
})

test('已完成行与正文同一左边距，站名靠左，完成标记留在右端', () => {
  const css = read('pages/playrun/components/story-stop/index.wxss')
  const body = read('pages/play/index.wxss').match(/\.chfull\.is-proto \.chprior__p,[^{]+\{ margin-left: (\d+rpx)/)[1]
  const rule = name => css.split('.stop-line' + name + ' {')[1].split('}')[0]
  assert.ok(rule('').includes('margin-left: ' + body))
  assert.match(rule('__name'), /text-align: left/)
  assert.match(rule('__name'), /flex: 1;/)
  assert.match(rule('__name'), /text-overflow: ellipsis/)
  assert.match(rule('__done'), /flex: none;/)
})

test('断网标记先消失也不吞重试，立即报错仍留出等待反馈', t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] })
  const { methods } = require('../../../pages/play/utils/dice-seat.js')
  const node = { nodeId: 1 }
  let tries = 0
  const p = {
    ...methods,
    data: { modern: true, netOff: true, dice: { on: true, cards: { 1: { place: true } } }, nodes: [node], nextNode: node },
    _diceSet(x) { Object.assign(this.data.dice, x) },
    continueChapterStory() { if (++tries === 2) throw new Error() }
  }
  p.goStop(1)
  t.mock.timers.tick(600)
  assert.equal(p.data.dice.going.state, 'late')
  p.data.netOff = false
  assert.equal(p.goStop(1), true)
  assert.equal(p.goStop(1), false)
  t.mock.timers.tick(500)
  assert.equal(p.data.dice.going.state, 'sent')
  t.mock.timers.tick(100)
  assert.equal(p.data.dice.going.state, 'late')
  assert.equal(tries, 2)
  p._goEnd()
})

test('仅当前到站卡失败时替换地址，等待与成功后恢复原样', async t => {
  const { d } = await station(t, true)
  const m = d.dice.cards[d.dice.seat.id]
  const withAddress = { ...m, mapTitle: '', addr: m.name }
  for (const busy of ['', 'sent', 'wait', 'late', 'sent', '']) {
    assert.deepEqual(subtitles(withAddress, busy), [busy === 'late' ? '没确认到站' : withAddress.addr])
    assert.deepEqual(subtitles({ ...m, mapTitle: m.name }, busy), busy === 'late' ? ['没确认到站'] : [])
  }
  for (const change of [{ done: true }, { lead: true }, { place: false }]) {
    assert.deepEqual(subtitles({ ...withAddress, ...change }, 'late'), [withAddress.addr])
  }
  assert.deepEqual(subtitles(withAddress, 'late', true), [withAddress.addr])
  const { cards } = require('../../../pages/play/utils/dice-lead.js')
  assert.deepEqual(cards({ data: { ...d, carol: true } }), {})
})
