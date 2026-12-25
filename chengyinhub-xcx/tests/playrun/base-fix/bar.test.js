'use strict'
// 断网那条不盖顶栏、连上自己收；宠物模式开设置、背包；老站卡的「故事」标签。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('../story-page/kit.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), W = read('pages/play/index.wxml'), BAR = read('pages/play/play-topbar.wxml'), TOP = read('pages/play/dice-top.wxml'), RS = read('pages/playrun/components/run-stage/index.wxml')
const val = (e, d) => new Function('d', 'with(d){return (' + e + ')}')(new Proxy(d, { has: (o, k) => typeof k === 'string', get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) }))   // 没有的那一项是空，和小程序一样
const fill = (s, d) => s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = val(e, d); return v == null ? '' : v })
const wxs = (f) => { const m = { exports: {} }; new Function('module', read(f))(m); return m.exports }
const flow = require(path.join(X, 'pages/playrun/components/run-stage/engine/flow.js'))
const px = (s, w = 390) => { const m = /top:(?:calc\((\d+)px \+ (\d+)rpx\)|(\d+)px)/.exec(s); return m ? (m[3] ? +m[3] : +m[1] + m[2] * w / 750) : NaN }
const BANNERS = [...(BAR + W).matchAll(/style="([^"]*)"[^>]*><cy-offline-banner/g)].map((m) => m[1]).filter((t) => /top:/.test(t)).concat(/<view class="play-timebar" wx:elif="[^"]*timeBanner[^"]*" style="([^"]*)"/.exec(W)[1])   // 倒计时那条的位置写在外面一层

test('五条横条（断网、断线、改线、倒计时、总控那条）：掷骰的在顶栏那排按钮和距离字下面；没开掷骰的一个字不变', () => {
  assert.equal(BANNERS.length, 4)
  const nt = wxs('pages/play/utils/wxs/note-top.wxs'), at = (dice, navMap, w) => { const d = { chrome: { contentTop: 92 }, dice, navMap: !!navMap, nt }, list = BANNERS.map((s) => px(fill(s, d), w)); list.push(px('top:' + val(/note-top="\{\{([^"]*)\}\}"/.exec(W)[1], d), w)); return list }
  for (const w of [320, 390, 430]) {
    const r = w / 750
    at({ on: true, scene: 'story' }, false, w).forEach((y) => assert.ok(y >= 92 + 141 * r, w + '：盖住顶栏 ' + y))
    at({ on: true, scene: 'story' }, true, w).forEach((y) => assert.ok(y >= 92 + 216 * r + 72 * r, w + '：盖住小地图和收起那颗'))
    at({ on: true, scene: 'pet' }, false, w).forEach((y) => { assert.ok(y >= 92 + 64 + 44, w + '：盖住「故事 / 阿蓬」'); assert.ok(y + 96 * r <= 92 + 64 + 103 + 1, w + '：压到不玩了那颗') })
  }
  assert.equal(fill(BANNERS[0], { chrome: { contentTop: 92 }, dice: { on: false }, navMap: true, nt }), 'position:fixed;left:var(--cy-space-4);right:var(--cy-space-4);top:92px;z-index:850;pointer-events:none')
  assert.match(RS, /class="rs__note" role="alert" style="top:\{\{noteTop \|\| top \+ 'px'\}\}"/)
})
test('断网时只出一条：页面那条在，总控的「断网了」就不再叠', () => {
  const e = /<view wx:if="\{\{([^"]*)\}\}" class="rs__note"/.exec(RS)[1]
  assert.equal(!!val(e, { notice: { why: 'net' }, netOff: true }), false); assert.equal(!!val(e, { notice: { why: 'net' }, netOff: false }), true); assert.equal(!!val(e, { notice: { why: 'login' }, netOff: true }), true); assert.equal(!!val(e, { notice: null, netOff: false }), false)
  assert.match(W, /<run-stage [^>]*net-off="\{\{netOff\}\}"/)
})
test('流程：连上了，没有按钮的那条也收', () => {
  const s = Object.assign(flow.create({ pet: 'peng' }), { notice: { why: 'net', btn: '', do: '' } }); assert.equal(flow.next(s, { type: 'online' }).state.notice, null)
  const l = Object.assign(flow.create({ pet: 'peng' }), { notice: { why: 'refused', btn: '', do: '' } }); assert.ok(flow.next(l, { type: 'online' }).state.notice, '不是断网的不归这里收')
})
async function story(t, o) {
  let off = false; const nets = [], w = await open(Object.assign({ rolls: [15], net: () => off, wx: (x) => { x.onNetworkStatusChange = (f) => nets.push(f) } }, o)); t.after(() => w.close())
  w.cut = (v) => { off = v }; w.line = (v) => nets.forEach((f) => f({ isConnected: v }))
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
  return w
}
const note = (w) => w.stage.c.data.notice
test('真总控：连上以后一秒内收掉；刚连上那一下又断一次也算', async (t) => {
  const w = await story(t); w.cut(true); w.stage.c.tell('stopped'); await w.until(() => note(w), '断网了')
  w.cut(false); w.line(true); await ms(1000); assert.equal(note(w), null)
  w.cut(true); w.stage.c.tell('stopped'); await w.until(() => note(w), '又断了'); w.line(true); await ms(400); w.cut(false); await ms(900); assert.equal(note(w), null, '头一下没通，就一直挂着了')
})
test('真总控：没有「连上了」那一声，只要服务器回了话也收', async (t) => {
  const w = await story(t); w.cut(true); w.stage.c.tell('stopped'); await w.until(() => note(w), '断网了'); w.cut(false)
  require(path.join(X, 'pages/play/utils/dice-run.js')).heard({ code: 200 }); await ms(1000); assert.equal(note(w), null)
  assert.match(read('pages/play/index.js'), /diceRun\.heard\(response\);/)   // 页面上每一条请求回来都会叫它
})
const STAGE = /class="(dice-stage \{\{dice\.lock[^"]*)"/.exec(W)[1], CSS = read('pages/play/index.wxss')
const LOW = +/\.dice-stage\.is-low, \.dice-bar\.is-low \{ z-index: (\d+)/.exec(CSS)[1], Z = (cls, d) => (/is-low/.test(cls) ? LOW : d)
test('手机上宠物模式开设置、背包：宠物模式留着，垫在它们下面，不重新开一次', async (t) => {
  const w = await story(t); w.page.data.sky = true; w.stage.c.tell('pet-open'); await w.until(() => w.scene === 'pet', '宠物模式'); await ms(800)
  const kid = w.stage.c.kids['run-pet-mode'], p = w.page, st = () => [fill(STAGE, p.data), Z(fill(STAGE, p.data), 107)]
  assert.ok(kid); assert.equal(st()[1], 107)
  const bar = /<view wx:if="\{\{(dice\.bar[^"]*)\}\}" class="(chfull is-proto dice-bar[^"]*)"/.exec(TOP)
  for (const [on, no] of [[{ pSheet: 'settings' }, { pSheet: '' }], [{ themeBackpackOpen: true }, { themeBackpackOpen: false }]]) {
    p.setData(on); const [cls, z] = st(); assert.doesNotMatch(cls, /is-hid/); assert.ok(z < 107 && z >= 106, '背包是 107，故事页是 106：' + z)
    p.data.dice.bar = p.data.dice.bar || 'x:1'; assert.ok(val(bar[1], p.data), '顶栏没了'); const b = Z(fill(bar[2], p.data), 108); assert.ok(b < 107 && b >= z)
    await ms(500); assert.equal(w.stage.c.kids['run-pet-mode'], kid); assert.equal(kid.live, true); p.setData(no); assert.equal(st()[1], 107)
  }
  p.data.dice.scene = 'story'; p.setData({ themeBackpackOpen: true }); assert.match(st()[0], /is-hid/, '故事里照旧让开'); assert.equal(st()[1], 107)
})
test('老站卡的「故事」标签：掷骰的点了和返回一样；别的字、没开掷骰的不接', async (t) => {
  const m = /<view wx:if="\{\{([^"]*)\}\}" class="cover-tag__tap" catchtap="closeSheet" hover-class="is-on"/.exec(W)[1], on = (dice, node) => (val(m, { dice, sheet: { node } }) ? 'closeSheet' : '')
  assert.equal(on({ on: true }, { num: 1 }), 'closeSheet'); assert.equal(on({ on: true }, { num: 1, lat: 31, sameSpot: true }), 'closeSheet')
  assert.equal(on({ on: true }, { num: 1, lat: 31 }), ''); assert.equal(on({ on: true }, { num: 1, placeNum: 2 }), ''); assert.equal(on({ on: true }, { num: 100 }), ''); assert.equal(on({ on: false }, { num: 1 }), '')
  const w = await story(t), p = w.page; p.setData({ 'sheet.show': true, 'sheet.node': p.data.nodes[0] }); p[on(p.data.dice, p.data.sheet.node)](); await w.until(() => !p.data.sheet.show, '回故事'); assert.equal(p.data.chapterFull, true)
})

test('宠物模式的顶栏按配色取字色：四套加各配色，字和量到的场景图顶上那一条都够 4.5', () => {
  const I = require('../../../pages/playrun/components/run-pet-mode/ink.js'), B = require('../../../pages/play/utils/dice-bar.js'), a = require('node:assert/strict')
  // 390×844 截图里标题旁边那一条的颜色，纸本、星尘的白按最不利的取
  const TOP = { 'stardust default': [47, 46, 48], 'stardust white': [184, 185, 187], 'paper default': [26, 24, 23], 'paper red': [163, 156, 141], 'paper yellow': [148, 135, 107], 'paper blue': [140, 116, 84], 'paper white': [160, 157, 148], 'survival default': [40, 44, 52], 'survival white': [83, 86, 88], 'cyber default': [12, 18, 25] }
  Object.keys(TOP).forEach((k) => { const c = I.bar(...k.split(' ')), n = (x, y) => B.contrast(B.lum(x), B.lum(y)); a.ok(n(B.rgb(c.ink), TOP[k]) >= 4.5, k + ' ' + n(B.rgb(c.ink), TOP[k])); a.ok(n(B.rgb(c.ink), B.rgb(c.popc)) >= 4.5, k + ' 圆钮'); a.ok(n(B.rgb(c.ink), B.rgb(c.bg)) >= 4.5, k + ' 进度') })
  a.deepEqual(I.bar('cyber', 'red'), I.ink('cyber', 'red'))
})
