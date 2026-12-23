'use strict'
// 把真正的 index.js 装起来跑：监听、定时器、画面帧、画布一个都不能剩
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs')
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js')
const DIR = path.join(__dirname, '..'), touch = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })
const start = async (w, props) => { const m = w.mount(DIR, { show: true, ...props }); await w.T.go(16); return m }

test('从头到尾：撞满发 heal，回执到了 done，收干净', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }); assert.equal(w.accOn, 1); assert.equal(w.motOn, 1)
  assert.deepEqual(w.order, ['acc.start', 'acc.on', 'mot.start', 'mot.on'], '先 start 再挂监听')
  assert.ok(w.canvases[0].width <= 1365 && w.canvases[0].height <= 1365 && w.canvases[0].height > 700); w.T.run(60000)
  const a = m.of('act'); assert.equal(a[0].type, 'heal'); assert.equal(m.of('done').length, 0)
  const r = reply(RUN.hp, a[0].payload); m.set({ run: r }); m.set({ run: r }); w.T.run(1700); assert.equal(m.data.vis, false, '先淡出'); assert.equal(m.of('done').length, 0); w.T.run(400); assert.deepEqual(m.of('done'), [{ what: 'hp', stat: r.stat }]); assert.equal(m.data.on, false); assert.deepEqual(w.left(), NONE)
  assert.deepEqual(m.of('cue').filter((e) => e.do === 'quiet').map((e) => e.args[0]), [true, false]); w.end()
})
test('30 次进出、切后台、做到一半收起或拆掉，什么都不剩', async () => {
  const w = world()
  for (let i = 0; i < 30; i++) {
    const m = await start(w, { run: [RUN.hp, RUN.sta, RUN.all][i % 3], reduced: i % 5 === 4 }); w.T.run(200 + i * 90)
    if (i % 3 === 0) { m.hide(); assert.deepEqual({ ...w.left(), canvases: 0 }, NONE, '后台 ' + i); w.T.run(500); m.show() }
    w.T.run(100); if (i % 2) { m.set({ show: false }); assert.deepEqual(w.left(), NONE, '收起 ' + i) } m.detach(); assert.deepEqual(w.left(), NONE, '拆掉 ' + i); w.T.run(9000); assert.equal(m.c.late, undefined); assert.equal(m.of('done').length, 0)
  }
  const m = w.mount(DIR, { show: true, run: RUN.hp }); m.set({ show: false }); await w.T.go(200); assert.deepEqual(w.left(), NONE, '画布还没拿到就收起'); w.end()
})
test('切后台停掉感应和画面，回来接着撞，进度还在', async () => {
  const w = world(), m = await start(w, { run: RUN.sta }); w.T.run(6000); const n = m.c._game.left; assert.ok(n < 9)
  m.hide(); w.T.run(60000); m.show(); assert.equal(w.accOn, 1); assert.equal(w.motOn, 1); assert.equal(m.c._game.left, n); w.T.run(60000); assert.equal(m.of('act')[0].payload.what, 'sta'); m.detach(); w.end()
})
for (const noSensor of ['gone', 'refuse']) test('手机不给感应（' + (noSensor === 'gone' ? '机型没有' : '玩家拒绝') + '）：早点说用手指，按住来回晃能撞满，只点也能撞满', async () => {
  for (const how of ['晃', '点']) {
    const w = world({ noSensor }), m = await start(w, { run: RUN.hp }); let t = 0
    if (how === '晃') m.call('onDown', touch(195, 400))
    for (; t < 90000 && !m.of('act').length; t += 16) { const i = t / 16; if (how === '晃') m.call('onMove', touch(195 + Math.sin(i / 5) * 90, 400 + Math.cos(i / 7) * 60)); else if (i % 25 === 0) { const q = m.c._game.sim.T.find((x) => x.n < 3) || {}; m.call('onDown', touch(q.x, q.y)); m.call('onUp', { touches: [], changedTouches: [] }) } w.T.run(16) }
    assert.equal(m.of('act').length, 1, how + ' ' + m.c._game.left); if (how === '晃') assert.ok(!m.of('feel').some((e) => e.name === 'drag'), '网页里手晃的时候不震'); m.detach(); assert.deepEqual(w.left(), NONE)
    const q = await start(w, { run: RUN.hp }); w.T.run(3000); assert.ok(q.data.talk && q.data.bub.text.includes('按住'), '三秒内说清楚'); q.detach(); w.end()
  }
})
test('没归零、没开掷骰：什么都不出现；中途急停：收干净并 done', async () => {
  const w = world(), m = await start(w, { run: RUN.off }); assert.equal(m.data.on, false); assert.deepEqual(w.left(), NONE)
  m.set({ run: RUN.hp }); await w.T.go(900); assert.equal(m.data.on, true); m.set({ run: RUN.off }); assert.deepEqual(w.left(), NONE); assert.equal(m.of('done').length, 1); w.end()
})
test('画布拿不到：直接去恢复，不把人卡住', async () => {
  const w = world({ noCanvas: true }), m = await start(w, { run: RUN.hp }); assert.equal(m.of('act')[0].type, 'heal')
  m.set({ run: reply(RUN.hp, m.of('act')[0].payload) }); w.T.run(2600); assert.equal(m.of('done').length, 1); assert.deepEqual(w.left(), NONE); w.end()
})
test('宠物后来才站定：球认新位置；from 换成场地里的位置', async () => {
  const w = world(), m = await start(w, { run: RUN.hp, data: { from: { x: 120, y: 500 } } }); const b = m.c._game.sim.b; assert.ok(Math.abs(b.x - 120) < 12 && Math.abs(b.y - 500) < 12, b.x + ',' + b.y)
  m.set({ geo: { pet: { x: 100, top: 600, bottom: 760, w: 110, h: 160 } } }); assert.equal(m.c._game.sim.P.x, 100); assert.ok(Number.isFinite(m.c._game.sim.P.y)); m.detach(); w.end()
})
test('撞一下发一次抖：幅度、时长、曲线照 SHAKE，只有球场动；减弱动态不发', async () => {
  const { SHAKE } = require('../engine/game.js'), w = world(), m = await start(w, { run: RUN.hp }); w.T.run(60000)
  const hits = m.of('feel').filter((e) => e.name === 'hit' || e.name === 'heal').length, q = m.of('cue').filter((e) => e.do === 'shake'); assert.ok(hits >= 2); assert.equal(q.length, hits)
  q.forEach((e) => assert.deepEqual(e, { who: 'page', do: 'shake', args: [SHAKE] })); m.detach()
  /* 只抖球场：画的时候挪，外面那层、上面那排心不动 */
  const o = await start(w, { run: RUN.hp }), k = o.c._job.lay.k; o.c._hit = 1000; const at = (t) => o.c._shaken({ off: [2, 0] }, t).off.map((v) => +v.toFixed(3)); assert.equal(SHAKE.ms, 220)
  SHAKE.at.forEach((v, i) => assert.deepEqual(at(1000 + i * 55), [+(2 + v * SHAKE.x / k).toFixed(3), +(v * SHAKE.y / k).toFixed(3)])); assert.deepEqual(at(2000), [2, 0]); o.detach()
  assert.ok(!/rb--s|@keyframes/.test(fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8')))
  const r = await start(w, { run: RUN.hp, reduced: true }); w.T.run(20000); assert.ok(r.of('feel').some((e) => e.name === 'hit')); assert.equal(r.of('cue').filter((e) => e.do === 'shake').length, 0); r.detach(); w.end()
})
test('代码和句子里没有写死的宠物，也没有替身', () => {
  const all = ['index.js', 'index.wxml', 'index.wxss'].concat(fs.readdirSync(path.join(DIR, 'engine')).map((f) => 'engine/' + f)); all.forEach((f) => assert.ok(!/阿蓬|stub|'peng'/.test(fs.readFileSync(path.join(DIR, f), 'utf8')), f))
})
