'use strict'
// 第 1、2、5 条：按下去有反应、支线做完和走到了的震动、做完的站点不了（网页也点不了）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep } = require('../story-page/kit.js')
const { rig, demo } = require('./rig.js')
const C = path.join(__dirname, '../../../pages/playrun/components'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8')
const { TABLE } = require('../../../pages/playrun/core/haptic.js')

test('三处能点的都写了 hover-class，样式在自己的文件里', () => {
  for (const [name, cls] of [['story-die', 'sd__hit'], ['story-side', 'sd__go'], ['story-side', 'sd__next']]) {
    const tags = read(name + '/index.wxml').match(new RegExp('<view[^>]*class="' + cls + '[ "][^>]*>', 'g')); assert.ok(tags && tags.length, cls)
    tags.forEach((x) => assert.match(x, /hover-class="is-down"/, cls)); assert.match(read(name + '/index.wxss'), new RegExp('\\.' + cls + '\\.is-down'), cls)
  }
})
test('支线在眼前做完震 cheer，只震一次；重进就是做完的不震', () => {
  const s = demo('story-side').idle, done = { data: { ...s.data, state: 'done', answer: '渡口' } }, r = rig('story-side', s)
  assert.deepEqual(r.feels(), []); r.give({ data: { ...s.data, state: 'opening' } }); assert.deepEqual(r.feels(), [])
  r.give(done); r.give({ data: { ...done.data } }); assert.deepEqual(r.feels(), ['cheer'])
  assert.deepEqual(rig('story-side', { ...s, ...done }).feels(), [])
})

/** 记下页面叫的震动名和手机真的震了几下 */
function hear(w) { w.page.setData({ reducedMotion: false }); const names = [], beats = [], h = w.page._diceKit && w.page._diceKit.haptic; wx.vibrateShort = (o) => { beats.push(o.type) }; if (h) { const was = h.play; h.play = (n) => { names.push(n); return was(n) }; w.off = () => { h.play = was } } return { names, beats } }
const plain = (w) => { const n = w.done.size + 1; w.done.add(n); return { nodeId: 9000 + n, firstTime: true, done: n } }
async function arrive(w) {
  const body = plain(w), app = getApp(), was = app.sendRequest
  app.sendRequest = (r) => (r.url === '/api/play/arrive' ? setImmediate(() => r.success({ code: 200, data: body })) : was.call(app, r))
  const n = w.page.data.nodes.find((x) => x.nodeId === body.nodeId); w.page._loc = { latitude: 1, longitude: 1, accuracy: 5 }
  const { ping } = require('../../../pages/play/utils/dice-run.js')
  ping('/api/play/arrive', { code: 200 }); w.page.onComplete(n.nodeId, body); app.sendRequest = was; await sleep(60)
}
test('走到了震 arrive，原来到站那一下不叠上去；没到、别的接口都不震它', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => { if (w.off) w.off(); w.close() }); await w.enter(); await w.until(() => w.scene === 'open', '开局'); await sleep(60)
  const { ping } = require('../../../pages/play/utils/dice-run.js'), h = hear(w)
  ping('/api/play/arrive', { code: 409 }); ping('/api/play/arrive', { netFail: true }); ping('/api/play/advanced/submit', { code: 200 }); assert.deepEqual(h.names, [])
  await arrive(w); assert.deepEqual(h.names, ['arrive']); await sleep(40); assert.deepEqual(h.beats, TABLE.arrive.map((b) => b.type))
})
test('到站后页面定时器晚于一秒才执行，不能补出第三下震动', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => { if (w.off) w.off(); w.close() })
  await w.enter(); await w.until(() => w.scene === 'open', '开局'); await sleep(60)
  const h = hear(w), now = Date.now
  const pending = arrive(w) // 到站回执和 onComplete 已同步执行，定时器还没执行
  const clock = t.mock.method(Date, 'now', () => now() + 1200)
  try {
    await pending
    assert.deepEqual(h.names, ['arrive'])
    assert.deepEqual(h.beats, ['medium', 'medium'])
  } finally { clock.mock.restore() }
})
test('没开掷骰：到站还是原来那一轻一重', async (t) => {
  const w = await open({ topic: 9, dice: false }); t.after(() => w.close()); await w.enter(); const h = hear(w); await arrive(w); assert.deepEqual(h.beats, ['light', 'medium'])
})
test('做完的站没有能点的样子，也不接点击：网页 echo.css:3 写着 pointer-events:none', () => {
  const x = read('story-echo/index.wxml'); assert.ok(!/bind:?tap|catch:?tap|aria-role="button"|hover-class/.test(x))
  const line = fs.readFileSync(path.join(C, '../../play/index.wxml'), 'utf8').split('\n').find((l) => l.includes("<story-echo wx:elif=\"{{item.kind === 'stopdone'"))
  assert.match(line, /<view wx:elif="\{\{item\.kind === 'stopdone'\}\}" class="nxd" [^>]*catchtap="onDoneStopTap"/, '没开掷骰的那张卡照样能点')
})
