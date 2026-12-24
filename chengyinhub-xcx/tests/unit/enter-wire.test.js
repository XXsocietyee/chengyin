'use strict'
// 进场在两页的接线：票夹的口信、游戏页那一层、落地。画面在 artifacts-enter/all/看 里用浏览器走。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const order = require(path.join(X, 'pages/play/utils/play-order.js')), run = require(path.join(X, 'subpackagePass/enter/run.js'))

test('四套都在表里，接口齐', () => {
  assert.deepEqual(Object.keys(run.KITS).sort(), ['CYBER', 'PAPER', 'STARDUST', 'SURVIVAL'])
  Object.keys(run.KITS).forEach((k) => { const K = run.kit(k); ['front', 'back'].forEach((f) => assert.equal(typeof K[f], 'function', k + f)); assert.ok(K.HAND < K.HOLD || k === 'STARDUST'); assert.ok((K.SHOW || K.LAND) < K.MS, k) })
})
test('没有口信、口信放久了：不演，页面数据一处不多', () => {
  const was = global.getApp, app = { globalData: {} }; global.getApp = () => app
  try {
    assert.equal(order.methods._enterNote(), null)
    app.globalData.enter = { pic: 'a', since: Date.now() - 13000 }; assert.equal(order.methods._enterNote(), null); assert.equal(app.globalData.enter, null, '过期的清掉')
    app.globalData.enter = { pic: 'a', since: Date.now() }; assert.equal(order.methods._enterNote().pic, 'a')
    assert.deepEqual(Object.keys(order.data), ['order'])
  } finally { global.getApp = was }
})
test('_orderBegin：进场还演着就从 enter 起，没有就从骰子起；演完到骰子', () => {
  const go = (on) => { const seen = [], p = Object.assign({ data: { order: '', dice: { on: true } }, _enterOn: on, setData(o) { Object.assign(this.data, o); if (o.order) seen.push(o.order) }, _introSkip: () => ({ show: false }), _castGate: () => false, _diceOpen: () => true }, {}); Object.keys(order.methods).forEach((k) => { if (!p[k]) p[k] = order.methods[k] }); p._orderBegin(); if (on) { assert.equal(p.data.order, 'enter'); p._enterOn = false; p._orderDone('enter') } return seen }
  assert.deepEqual(go(true), ['enter', 'dice']); assert.deepEqual(go(false), ['dice'])
})
test('进场那一层：自己是 fixed 满屏，里面一个 fixed 都没有，都有大小（Skyline 里 fixed 会跳出外层比层级）', () => {
  const css = read('pages/play/index.wxss'), rule = (s) => (new RegExp('\\.' + s + ' \\{([^}]*)\\}').exec(css) || [])[1] || ''
  assert.match(rule('enter-in'), /position: fixed;.*width: 100%; height: 100%/); assert.match(rule('enter-in__cv'), /position: absolute;.*width: 100%; height: 100%/)
  const x = read('pages/play/index.wxml'), at = x.indexOf('class="enter-in '), part = x.slice(at, x.indexOf('</view>', at))
  ;(part.match(/class="[^"{ ]+/g) || []).slice(1).forEach((c) => assert.doesNotMatch(rule(c.slice(7)), /fixed/, c))
  assert.doesNotMatch(read('components/cy/back-guard/index.wxss'), /position:\s*fixed/)
})
test('落地以后从停着起步不窜；底下来不及站稳就提前开，但不早过等骰子那一刻', () => {
  for (const look of Object.keys(run.KITS)) {
    run.resetGrade(); const K = run.kit(look), q = [], at = []; let n = 0, land = 0
    const half = { draw: (t) => at.push(t), wait() {}, off() {} }
    run.play({ kit: K, half, side: 'back', raf: (f) => q.push(f), now: () => n, rise: 1400, ready: () => true, onLand: () => { land = at[at.length - 1] }, onEnd() {} })
    while (q.length && n < 9000) { n += 16; q.shift()() }
    if (K.after) assert.ok(at[0] - K.HAND < 8, look + ' 第一步 ' + (at[0] - K.HAND))
    assert.ok(land > K.HOLD && land <= K.LAND + 17, look); assert.ok(at.every((t, i) => !i || t >= at[i - 1]), look)
  }
})
test('画布丢了：说一声坏了，不接着画', () => {
  const q = []; let bad = '', n = 0
  run.play({ kit: run.kit('STARDUST'), half: { draw() { throw new Error('不该画') } }, side: 'back', raf: (f) => q.push(f), now: () => (n += 16), lost: () => true, onBroken: (e) => { bad = e.message }, onEnd() {} })
  while (q.length) q.shift()()
  assert.match(bad, /画布丢了/)
})
test('只有还没开局的票带进场：继续游戏、查看记录、待支付、圣诞颂歌、没开掷骰的都不带', () => {
  const js = read('subpackageMember/signup/index.js'), at = js.indexOf('function ticketView(item)'), src = js.slice(at, js.indexOf('/* 主题票在票夹里的位置'))
  const view = new Function('xmasGate', src + ';return ticketView')({ isCarol: (id) => id === 9920001, MEDIA: '' })
  const t = (o, topic) => view(Object.assign({ id: 1, kind: 'topic', registrationStatus: 2, cmsTopic: Object.assign({ id: 5, diceOn: true, lookJson: '{"style":"PAPER"}' }, topic) }, o)).wEnter
  assert.equal(t({}), 'PAPER'); assert.equal(t({ wGo: '开始游戏' }), 'PAPER')
  assert.equal(t({ wGo: '继续游戏' }), undefined); assert.equal(t({ wGo: '查看记录', topicCompleted: true }), undefined); assert.equal(t({ registrationStatus: 1 }), undefined)
  assert.equal(t({}, { diceOn: false }), undefined); assert.equal(t({}, { id: 9920001 }), undefined)
})
test('一直慢的手机照真的时间演，不拖成几倍长；偶尔卡一下还是不跳过去', () => {
  const go = (ms, spike) => { run.resetGrade(); const K = run.kit('PAPER'), q = [], at = [K.HAND]; let n = 0, i = 0; run.play({ kit: K, half: { draw: (t) => at.push(t), wait() {}, off() {} }, side: 'back', raf: (f) => q.push(f), now: () => n, onEnd() {} }); while (q.length && n < 30000) { n += i++ === spike ? 600 : ms; q.shift()() } return { n, most: Math.max(...at.map((t, j) => j ? t - at[j - 1] : 0)) } }
  const K = run.kit('PAPER'), all = K.MS - K.HAND, slow = go(130, -1), one = go(16, 40)
  assert.ok(slow.n < all * 1.35, '每格 130 毫秒，' + all + ' 毫秒的演了 ' + slow.n); assert.ok(one.most <= 51, '卡一下跳了 ' + one.most)
})
