'use strict'
// 第三轮重拍挑出来的几处：断网条压字、徽章条盖住下一站的卡、章首那行小字、空罗盘。node --test tests/playrun/old-look/third.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, X } = require('../compass/kit.js'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const run = (e, o) => new Function(...Object.keys(o), 'return (' + e + ')')(...Object.values(o))
const attr = (src, head, name) => { const at = src.indexOf(head); assert.ok(at >= 0, '没有 ' + head); const tag = src.slice(at, src.indexOf('>', src.indexOf(name + '="{{', at) + 1)); return new RegExp(name + '="\\{\\{([^"]*)\\}\\}"').exec(tag)[1] }

test('断网、离线副本、小地图来了走了：正文上沿各重量一次；没开掷骰的不量', () => {
  const boot = require(path.join(X, 'pages/play/utils/play-boot.js'))
  for (const k of ['netOff', 'routeCopy', 'navMap']) {
    const seen = [], p = { data: { [k]: false }, _diceLook: { view: () => seen.push(p.data[k]) }, setData(x) { Object.assign(p.data, x) } }
    boot.wrapParaLimit(p); p.setData({ [k]: true }); p.setData({ [k]: true }); p.setData({ [k]: false }); assert.deepEqual(seen, [true, false], k)
    const q = { data: { [k]: false }, setData(x) { Object.assign(q.data, x) } }; boot.wrapParaLimit(q); q.setData({ [k]: true }); assert.equal(q.data[k], true)
  }
})
test('断网、离线副本那两条有名字可量，量正文上沿的名单里有它', () => {
  const w = read('pages/play/play-topbar.wxml'), tops = /const TOPS = \[([^\]]*)\]/.exec(read('pages/playrun/story/look.js'))[1]
  assert.match(w, /<view wx:if="\{\{netOff\}\}" class="net-bar" /); assert.match(w, /<view wx:if="\{\{routeCopy && !netOff\}\}" class="net-bar" /); assert.match(tops, /'\.net-bar'/)
  assert.equal(fs.readdirSync(path.join(X, 'pages/play')).filter((f) => f.endsWith('.wxss')).some((f) => read('pages/play/' + f).includes('.net-bar')), false, '只用来量，不带样式')
})
test('提示条在、正文在最上头：渐隐收进条里，章首小字不变淡；往下滑就让足，回到头再收', (t) => {
  const w = open(); t.after(() => w.close()); const e = { top: 231, bottom: 178 }, puts = () => w.log.filter((x) => x && x.edge).length
  w.scroll(0); assert.equal(w.c.edge(e).top, w.mode === 'open' ? w.c.edge(e).top : 231); w.c.touch(); assert.equal(w.mode, 'dial'); assert.equal(w.c.edge(e).top, 231, '没有条：照旧')
  for (const k of ['netOff', 'routeCopy', 'routeNotice']) {
    w.d[k] = '有'; w.scroll(0); assert.equal(w.c.edge(e).top, 211, k); const n = puts(); w.scroll(60); assert.equal(puts(), n + 1, '离开最上头重写一次'); assert.equal(w.c.edge(e).top, 231); w.scroll(90); assert.equal(puts(), n + 1, '滑着不反复写'); w.scroll(0); assert.equal(puts(), n + 2); w.d[k] = ''
  }
  w.d.timeBanner = '距'; w.scroll(0); assert.equal(w.c.edge(e).top, 231, '倒计时照旧'); w.d.timeBanner = ''
  w.d.netOff = true; w.d.navMap = true; assert.ok(w.c.edge(e).top >= 231, '小地图开着：字不能钻到地图底下')
})
test('解锁徽章那一条在：落在章底的卡让开，点了「继续」回来；卡还在上面时不受影响', (t) => {
  const w = open(); t.after(() => w.close()); w.page.seat = { left: 16, top: 520, width: 358, height: 88 }; w.scroll(400); w.go(100); w.d.dice.gate = true; w.go(1500); assert.equal(w.mode, 'end'); assert.equal(w.card.off, false)
  w.d.rewardDrop = { show: true }; w.go(100); assert.equal(w.card.off, true); w.d.rewardDrop = { show: false }; w.go(100); assert.equal(w.card.off, false); assert.equal(w.mode, 'end')
  w.d.dice.gate = false; w.d.rewardDrop = { show: true }; w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.card.off, false)
})
test('解锁徽章那一条：背包、更多、换个方式开局、这一趟的记录开着就收起来；放在收起宠物那颗上面', () => {
  const e = attr(read('pages/play/theme-backpack.wxml'), '<proto-bag', 'drop'), d = { dice: { on: true }, rewardDrop: { show: true }, sessionToolsOpen: false, themeBackpackOpen: false, startModeSheetShow: false, showFinish: false }
  assert.equal(run(e, d), d.rewardDrop); for (const k of ['sessionToolsOpen', 'themeBackpackOpen', 'startModeSheetShow', 'showFinish']) assert.equal(run(e, Object.assign({}, d, { [k]: true })), null, k); assert.equal(run(e, Object.assign({}, d, { dice: { on: false } })), null)
  const m = /\.pb-drop \{[^}]*bottom: calc\((\d+)px \+ env/.exec(read('pages/playkit/components/proto-bag/index.wxss')); assert.ok(m && +m[1] > 153, '那颗上沿离底 153')
})
test('解锁徽章：同一枚再递一遍不从头落；站的小收藏先飞完；收走、换一枚照常', () => {
  const was = global.Component; let def; global.Component = (d) => { def = d }; const id = require.resolve(path.join(X, 'pages/playkit/components/proto-bag/index.js')); delete require.cache[id]; require(id); global.Component = was
  const c = Object.assign({}, def.methods, { _attached: true, data: { fly: null, badge: null }, ins: [], outs: 0, setData(o) { Object.assign(this.data, o) }, _dropOut() { this.outs += 1; this.data.badge = null } }), real = def.methods._dropIn
  c._dropIn = function (v) { this.ins.push(v.badges[0].code); this.data.reducedMotion = true; this.data.lookClass = 'look-dice look--paper'; real.call(this, v) }
  const drop = (v) => def.observers.drop.call(c, v), v = (code) => ({ text: '解锁徽章：' + code, badges: [{ code, name: code }] })
  drop(v('A')); drop(v('A')); drop(v('A')); assert.deepEqual(c.ins, ['A']); drop(v('B')); assert.deepEqual(c.ins, ['A', 'B'])
  drop(null); assert.equal(c.outs, 1); drop(v('B')); assert.deepEqual(c.ins, ['A', 'B', 'B'], '收走以后再来照常')
  drop(null); c.data.fly = {}; drop(v('C')); drop(v('C')); assert.equal(c.ins.length, 3, '小收藏还在飞'); c._flyEnd(); assert.equal(c.ins[3], 'C'); c._flyEnd(); assert.equal(c.ins.length, 4)
  c.data.fly = {}; c.data.badge = null; drop(v('D')); drop(null); c._flyEnd(); assert.equal(c.ins.length, 4, '等着的时候收走就不出了')
})
test('护照合上回票夹：左上返回跟着淡掉；中途看护照合上不动它；回不去票夹又出来', () => {
  const src = read('pages/play/index.wxml'), at = src.indexOf('<view class="rd-back cyb'), tag = src.slice(at, src.indexOf('></view>', at)), css = (dice) => { const e = /\(dice\.gone \? '([^']*)' : ''\)/.exec(tag); return dice.gone ? e[1] : '' }
  assert.match(css({ gone: true }), /opacity:0;pointer-events:none;transition:opacity/); assert.match(src, /<run-stage [^>]*bind:shut="onDiceShut"/)
  assert.match(read('pages/playrun/components/run-stage/index.wxml'), /<run-passport [^>]*bind:shut="onShut"/); assert.match(read('subpackagePass/run-passport/index.js'), /if \(live\(\) && !job\.open\) this\.triggerEvent\('shut'\)/)
  const run2 = read('pages/play/utils/dice-run.js'); assert.match(run2, /onDiceShut\(\) \{ this\._diceSet\(\{ gone: true \}\) \}/); assert.match(run2, /this\._diceSet\(\{ gone: false \}\); this\._diceBook\(\{ road: \{ ok: true, again: true \} \}\)/)
})
test('章首那行小字：下一站的卡盖在上面、小地图开着时收掉，不透出半行；别的时候照旧，没开掷骰的不动', () => {
  const src = read('pages/play/index.wxml'), e = attr(src, '<text class="chh__k" style="', 'style'), next = (o) => Object.assign({ mode: 'open', s: 'noloc', off: false }, o), at = (dice, navMap) => run(e, { dice, navMap: !!navMap })
  assert.equal(at({ on: true, next: next() }), 'opacity:0'); assert.equal(at({ on: true, next: null }, true), 'opacity:0'); assert.equal(at({ on: false }, true), '')
  ;[{ s: 'far' }, { mode: 'dial' }, { off: true }].forEach((o) => assert.equal(at({ on: true, next: next(o) }), '')); assert.equal(at({ on: true, next: null }), ''); assert.equal(src.split('\n').length - 1, 1942)
})
test('结局、一章走完：故事页和宠物模式左上都没有空罗盘', () => {
  const way = require(path.join(X, 'pages/playrun/story/way.js')), M = typeof way.methods === 'function' ? way.methods({}) : way.methods
  const nodes = [{ nodeId: 1, chapterId: 7, done: true }, { nodeId: 2, chapterId: 8, done: false }], over = (chapter, next) => M._wayOver.call({ data: { chapter, nodes, nextNode: next }, _quizHud: () => null, _quizNodes: (n) => n })
  assert.equal(over({ id: 900, ending: true, blocks: [] }, null), true, '结局'); assert.equal(over({ id: 7, blocks: [{ type: 'node', nodeId: 1 }] }, nodes[1]), true); assert.equal(over({ id: 8, blocks: [{ type: 'node', nodeId: 2 }] }, nodes[1]), false)
  const e = attr(read('pages/play/dice-top.wxml'), 'class="fx-story__compass"', 'style'); assert.equal(run(e, { dice: { walked: '本章走完' } }), 'visibility:hidden'); assert.equal(run(e, { dice: { walked: '' } }), '')
})
test('这一趟的记录没有路线：地图那格不留空框，标题也不顶进状态栏；有路线、没开掷骰的照旧', () => {
  const e = attr(read('pages/play/index.wxml'), '<view class="finsheet__head"', 'style'), at = (on, finishSnap, line) => run(e, { dice: { on }, finishSnap, fmPolyline: line, chrome: { contentTop: 92 } })
  assert.equal(at(true, '', []), 'margin-top:0;padding-top:92px'); assert.equal(at(true, 'a.png', []), ''); assert.equal(at(true, '', [1]), ''); assert.equal(at(false, '', []), '')
})
