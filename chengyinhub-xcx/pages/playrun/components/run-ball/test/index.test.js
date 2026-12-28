'use strict'
// 把真正的 index.js 装起来跑：监听、定时器、画面帧、画布一个都不能剩
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs')
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js'), { createHand } = require('./hand.js')
const DIR = path.join(__dirname, '..'), start = async (w, props) => { const m = w.mount(DIR, { show: true, ...props }); await w.T.go(16); return m }
/** 摇着走 ms 毫秒，直到 f；喂的是微信那种读数 */
const shake = (w, ms, how = '平常摇', f = () => false) => { const h = createHand(how, 5); let t = 0; for (; t < ms && !f(); t += 20) { w.acc.forEach((q) => q(h(t / 1000))); w.T.run(20) } return t }
const heals = (m) => m.of('act').filter((a) => a.type === 'heal')

test('从头到尾：摇到 0 发 heal，回执到了 done，收干净；只补 1 点', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }); assert.equal(w.accOn, 1); assert.deepEqual(w.order, ['acc.start', 'acc.on'], '先 start 再挂监听')
  assert.ok(w.canvases[0].width <= 4096 && w.canvases[0].height <= 4096 && w.canvases[0].height > 700); shake(w, 70000, '平常摇', () => heals(m).length)
  assert.deepEqual(heals(m), [{ type: 'heal', payload: { what: 'hp', seq: 0, ball: 1 } }]); assert.equal(m.of('done').length, 0)
  const r = reply(RUN.hp, heals(m)[0].payload); assert.equal(r.stat.hp, 1); m.set({ run: r }); m.set({ run: r }); shake(w, 2200); assert.equal(m.data.vis, false, '先淡出'); w.T.run(500); assert.deepEqual(m.of('done'), [{ what: 'hp', stat: r.stat }]); assert.equal(m.data.on, false); assert.deepEqual(w.left(), NONE)
  assert.deepEqual(m.of('cue').filter((e) => e.do === 'quiet').map((e) => e.args[0]), [true, false]); w.end()
})
test('手指点、划、按住都没用：没有接手指的方法，只挡住不漏给底下；放着 60 秒一下不数', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }); for (const k of ['onDown', 'onMove', 'onUp', 'onCancel']) assert.equal(m.c[k], undefined, k); m.call('noop', { touches: [{ clientX: 195, clientY: 400 }] }); shake(w, 60000, '不动'); assert.equal(m.c._game.left, 60); assert.equal(m.of('act').length, 0); m.detach(); assert.deepEqual(w.left(), NONE); w.end()
  const xml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8'), src = ['index.js', 'index.wxml', 'engine/game.js', 'engine/bounce.js', 'engine/sense.js'].map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n')
  assert.match(xml, /id="field"[^>]*catchtouchstart="noop" catchtouchmove="noop" catchtap="noop"/); assert.ok(!/用手指|甩球|抓住球|clientX/.test(src))
  const box = xml.slice(xml.indexOf('id="field"'), xml.lastIndexOf('</view>\n<!--')); assert.ok(box.length > 900); assert.doesNotMatch(box.replace('catchtap="noop"', ''), /(bind|catch):?tap=/, '框里不放要点的东西'); assert.match(xml.slice(xml.lastIndexOf('<!--')), /catchtap="onRetry"/)
})
test('30 次进出、切后台、做到一半收起或拆掉，什么都不剩', async () => {
  const w = world()
  for (let i = 0; i < 30; i++) {
    const m = await start(w, { run: [RUN.hp, RUN.sta, RUN.all][i % 3], reduced: i % 5 === 4 }); shake(w, 200 + i * 90)
    if (i % 3 === 0) { m.hide(); assert.deepEqual({ ...w.left(), canvases: 0 }, NONE, '后台 ' + i); w.T.run(500); m.show() }
    shake(w, 100); if (i % 2) { m.set({ show: false }); assert.deepEqual(w.left(), NONE, '收起 ' + i) } m.detach(); assert.deepEqual(w.left(), NONE, '拆掉 ' + i); w.T.run(9000); assert.equal(m.c.late, undefined); assert.equal(m.of('done').length, 0)
  }
  const m = w.mount(DIR, { show: true, run: RUN.hp }); m.set({ show: false }); await w.T.go(200); assert.deepEqual(w.left(), NONE, '画布还没拿到就收起'); w.end()
})
test('切后台停掉感应和画面，回来接着数', async () => {
  const w = world(), m = await start(w, { run: RUN.sta }); shake(w, 6000); const n = m.c._game.left; assert.ok(n < 60)
  m.hide(); w.T.run(60000); m.show(); assert.equal(w.accOn, 1); assert.equal(m.c._game.left, n); shake(w, 70000, '平常摇', () => heals(m).length); assert.equal(heals(m)[0].payload.what, 'sta'); m.detach(); w.end()
})
for (const noSensor of ['gone', 'refuse']) test('手机不给感应（' + (noSensor === 'gone' ? '机型没有' : '玩家拒绝') + '）：提示并允许重试，不补点', async () => {
  const w = world({ noSensor }), m = await start(w, { run: RUN.hp })
  try {
    w.T.run(1000); assert.ok(m.data.talk && m.data.bub.text.replace(/\n/g, '').includes('感觉不到摇'))
    w.T.run(3500); assert.equal(m.data.retry, true)
    m.call('onRetry'); await w.T.go(60000)
    assert.equal(m.data.retry, true); assert.equal(m.c._game.left, 60)
    assert.deepEqual(heals(m), []); assert.equal(m.of('done').length, 0)
    m.detach(); assert.deepEqual(w.left(), NONE)
  } finally { w.end() }
})
test('没归零、没开掷骰：什么都不出现；中途急停：收干净并 done', async () => {
  const w = world(), m = await start(w, { run: RUN.off }); assert.equal(m.data.on, false); assert.deepEqual(w.left(), NONE)
  m.set({ run: RUN.hp }); await w.T.go(900); assert.equal(m.data.on, true); m.set({ run: RUN.off }); assert.deepEqual(w.left(), NONE); assert.equal(m.of('done').length, 1); w.end()
})
test('画布拿不到：恢复后点重试不补点，摇满 60 下只补 1 点', async () => {
  const opt = { noCanvas: true }, w = world(opt), m = await start(w, { run: RUN.hp })
  try {
    w.T.run(3200); assert.equal(m.data.retry, true); assert.deepEqual(heals(m), [])
    opt.noCanvas = false; m.call('onRetry'); await w.T.go(32)
    assert.equal(m.data.retry, false); assert.equal(m.c._game.left, 60)
    shake(w, 60000, '不动'); assert.equal(m.c._game.left, 60); assert.deepEqual(heals(m), [])
    shake(w, 70000, '平常摇', () => heals(m).length)
    assert.equal(m.c._game.left, 0); assert.deepEqual(heals(m), [{ type: 'heal', payload: { what: 'hp', seq: 0, ball: 1 } }])
    const r = reply(RUN.hp, heals(m)[0].payload); assert.equal(r.stat.hp, 1); assert.equal(m.of('done').length, 0)
    m.set({ run: r }); m.set({ run: r }); w.T.run(2800)
    assert.equal(heals(m).length, 1); assert.equal(m.of('done').length, 1); assert.deepEqual(w.left(), NONE)
  } finally { w.end() }
})
test('两样都归零：数完 HP 接着数体力，都补上了才 done', async () => {
  const w = world(), m = await start(w, { run: RUN.all }); shake(w, 70000, '平常摇', () => heals(m).length); assert.equal(heals(m)[0].payload.what, 'hp'); const a = reply(RUN.all, heals(m)[0].payload); assert.deepEqual(a.zero, ['sta']); m.set({ run: a }); shake(w, 3000); await w.T.go(100); assert.equal(m.of('done').length, 0); assert.equal(m.data.on, true); assert.equal(m.c._game.left, 60)
  shake(w, 70000, '平常摇', () => heals(m).length > 1); assert.deepEqual(heals(m)[1].payload, { what: 'sta', seq: 2, ball: 1 }); m.set({ run: reply(a, heals(m)[1].payload) }); shake(w, 3000); assert.equal(m.of('done').length, 1); assert.deepEqual(w.left(), NONE); w.end()
})
test('电脑上喂晃动：和真摇一样数到 0、只补 1 点；喂着的时候真的读数不搅进来；没在这一场喂了没用', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }), ball = m.c; ball.tryShake(40000, 2.5)
  for (let i = 0; i < 2100 && !heals(m).length; i++) { w.acc.forEach((q) => q({ x: 0, y: 0, z: -1 })); await w.T.go(20) }
  assert.deepEqual(heals(m).map((a) => a.payload), [{ what: 'hp', seq: 0, ball: 1 }]); m.detach(); assert.deepEqual(w.left(), NONE); await ball.tryShake(500, 2.5)
  const s = world(), n = await start(s, { run: RUN.hp }); n.c.tryShake(1000, 0.02); await s.T.go(1500); assert.equal(n.c._game.left, 60, '没使劲也数了'); n.detach(); s.end(); w.end()
})
test('没连上：半分钟后出「再试一次」，点了用同一个号', async () => {
  const w = world(), m = await start(w, { run: RUN.hp, data: { kept: { at: '9000001:hp:0', left: 1 } } }); shake(w, 14000, '平常摇', () => heals(m).length); for (let t = 0; t < 60000 && !m.data.retry; t += 16) { m.call('fail'); await w.T.go(16) } assert.equal(m.data.retry, true); const n = heals(m).length; m.call('onRetry'); assert.equal(m.data.retry, false); assert.equal(heals(m).length, n + 1); assert.deepEqual(heals(m)[n], heals(m)[0]); m.detach(); assert.deepEqual(w.left(), NONE); w.end()
})
test('宠物后来才站定：球认新位置；from 换成场地里的位置', async () => {
  const w = world(), m = await start(w, { run: RUN.hp, data: { from: { x: 120, y: 500 } } }); const b = m.c._game.sim.b; assert.ok(Math.abs(b.x - 120) < 12 && Math.abs(b.y - 500) < 24, b.x + ',' + b.y)
  m.set({ geo: { pet: { x: 100, top: 600, bottom: 760, w: 110, h: 160 } } }); assert.equal(m.c._game.sim.P.x, 100); assert.ok(Number.isFinite(m.c._game.sim.P.y)); m.detach(); w.end()
})
test('撞上了：有震动，球场、宠物、气泡都不左右抖，也不叫页面抖', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }); shake(w, 30000); assert.ok(m.of('feel').filter((e) => e.name === 'wall').length >= 5); assert.deepEqual(m.of('cue').filter((e) => e.do === 'shake' || e.do === 'lean'), []); m.detach(); w.end()
})
test('代码和句子里没有写死的宠物，也没有替身', () => {
  const all = ['index.js', 'index.wxml', 'index.wxss'].concat(fs.readdirSync(path.join(DIR, 'engine')).map((f) => 'engine/' + f)); all.forEach((f) => assert.ok(!/阿蓬|stub|'peng'/.test(fs.readFileSync(path.join(DIR, f), 'utf8')), f))
})
test('字在球淡出时就回来；读屏只说摇手机', async () => {
  const w = world(), m = await start(w, { run: RUN.hp }); assert.equal(m.data.labels.hp, 'HP 没了，补 1 点。摇手机，让球碰屏幕边 60 次'); shake(w, 70000, '平常摇', () => heals(m).length); w.T.run(800); m.set({ run: reply(RUN.hp, heals(m)[0].payload) }); w.T.run(1560); assert.equal(m.data.vis, false); assert.equal(m.of('cue').filter((e) => e.do === 'quiet').pop().args[0], false); assert.equal(m.of('done').length, 0); m.detach(); w.end()
})
module.exports = { shake, heals }
