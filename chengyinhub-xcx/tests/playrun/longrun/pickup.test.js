'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep, X } = require('../story-in/kit.js')
const tag = require('node:fs').readFileSync(X + '/pages/play/dice-card.wxml', 'utf8').match(/class="dc-petap"[^>]+/)[0]
const prop = name => new Function('m', 'return ' + tag.match(new RegExp(name + '="{{([^"]*)}}"'))[1])

for (const style of ['paper', 'cyber', 'survival', 'stardust']) test(style + ' 路上捡到零件，收下时断网，恢复后再点一次只入袋一件', async t => {
  const w = await open({ topic: 9, sky: true, look: { style: style.toUpperCase() }, lookClass: 'look--' + style })
  t.after(() => w.close())
  const p = w.page, d = p.data
  await w.opening()
  await w.ready(1)
  await sleep(260)
  const n = d.nextNode
  const reduced = style === 'survival'
  p.setData({ reducedMotion: reduced })
  const move = offset => {
    p._loc = { latitude: n.lat + offset, longitude: n.lng, accuracy: 1, capturedAt: Date.now() }
    d.gpsOk = true
    p._leadLay()
    return d.dice.leads[d.chapter.id]
  }
  assert.ok(!move(.002).carrying)
  const near = move(.0008)
  assert.ok(near.carrying && !near.arrived)
  assert.equal(prop('data-pickup')(near), null)
  const m = move(0)
  assert.ok(m.petLook && m.arrived)
  const tap = () => p[prop('catchtap')(m)]({ currentTarget: { dataset: { ch: m.ch, nodeid: m.id, pickup: prop('data-pickup')(m) } } })
  const send = w.app.sendRequest, set = p.setData
  let posts = 0
  const flights = []
  p.setData = (patch, cb) => {
    if (patch.roadPickupBanner?.text) flights.push(patch.roadPickupBanner.flying)
    set(patch, cb)
  }
  w.app.sendRequest = r => {
    if (r.url.endsWith('/run/take') && ++posts === 1) return setImmediate(() => r.fail({ errMsg: 'request:fail' }))
    return send(r)
  }
  tap()
  tap()
  await w.until(() => w.stage.c.state()?.lost === m.carrying.stop, '首次领取没送到')
  assert.deepEqual([posts, flights, w.run.items.length], [1, [], 0])
  tap()
  tap()
  await w.until(() => w.run.items.some(i => i.from === 'part') && flights.length, '重试收下')
  await sleep(300)
  assert.deepEqual([posts, flights, w.run.items.filter(i => i.from === 'part').length], [2, [!reduced], 1])
  assert.ok(!move(0).carrying)
})
