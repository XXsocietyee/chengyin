'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), RUN = path.join(X, 'pages/playrun'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const place = require(path.join(RUN, 'story/place.js')), { sealsOf } = require(path.join(RUN, 'story/seals.js')), hand = require(path.join(RUN, 'story/hand.js')), E = require(path.join(RUN, 'story/page-edges.js'))
const dot = require(path.join(RUN, 'components/story-echo/dot.js')), side = require(path.join(RUN, 'components/story-side/model.js')), dice = require(path.join(X, 'pages/play/utils/dice-run.js'))
const { open, sleep } = require('../story-page/kit.js')

const ev = (type, x, y, n = 1) => { const t = Array.from({ length: n }, () => ({ clientX: x, clientY: y })); return { type, touches: type === 'touchstart' ? t : [], changedTouches: t } }
const swipe = (a, b) => { const s = hand.createSwipe(() => 390); s.down(ev('touchstart', ...a)); return s.up(ev('touchend', ...b)) }

test('L2-112 左右滑：横着过 70 像素才算；竖着读、斜着滑、从屏边开始、两根手指都不算', () => {
  assert.equal(swipe([300, 400], [220, 410]), 'left'); assert.equal(swipe([100, 400], [180, 410]), 'right')
  assert.equal(swipe([300, 400], [231, 400]), ''); assert.equal(swipe([300, 400], [220, 460]), ''); assert.equal(swipe([300, 600], [290, 200]), '')
  assert.equal(swipe([10, 400], [200, 400]), '', '系统的侧滑返回'); assert.equal(swipe([380, 400], [200, 400]), '')
  assert.equal(swipe([300, 400, 2], [200, 400]), '')
})

test('L2-013 听读让开：气泡压到它的上沿才让，没在说话不量', async () => {
  const comp = (r, line) => ({ data: { line }, createSelectorQuery: () => ({ select: () => ({ boundingClientRect: (f) => { f(r); return { exec() {} } } }) }) })
  const pill = comp({ top: 736, bottom: 784, width: 120, height: 48 })
  assert.equal(await hand.covers(comp({ top: 700, bottom: 755, width: 200, height: 55 }, '长'), pill), true)
  assert.equal(await hand.covers(comp({ top: 690, bottom: 720, width: 200, height: 30 }, '短'), pill), false)
  assert.equal(await hand.covers(comp({ top: 700, bottom: 755, width: 200, height: 55 }, ''), pill), false); assert.equal(await hand.covers(null, pill), false); assert.equal(await hand.covers(comp({}, 'x'), null), false)
})

test('L2-021 圆记号按整局：缺口是全部错的次数，弧长是一次答对的占走完的几成；没给的不推算', () => {
  const run = (o) => ({ answers: [], echo: [], side: null, ...o }), at = (r) => { const e = place.echoOf(r, { nodeId: 1, name: '' }); return [e.misses, e.clean] }
  const four = [1, 2, 3, 4].map((n) => ({ stop: n, nodeId: String(n), kind: 'choice', payload: { index: 0 } }))
  assert.deepEqual(at(run({ answers: four, misses: { 2: 1, 3: 2, 0: 1 } })), [4, 0.5])
  assert.deepEqual(at(run({ answers: four.concat({ stop: 5, nodeId: '5', kind: 'story', payload: {} }), misses: {} })), [0, 1])
  assert.deepEqual(at(run({ answers: [{ stop: 1, nodeId: '1', kind: 'image', payload: null }] })), [null, null])
  const ring = (clean) => { let to = null; const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'arc' ? (x, y, r, a, b) => { if (Math.abs(r - dot.R * 1.4) < 1e-6) to = b - a } : () => {}), set: (t, k, v) => { t[k] = v; return true } }); dot.paint(g, { look: 'paper', ink: '#fff', misses: 0, clean }); return to === null ? 0 : Math.round(to / (Math.PI * 2) * 1000) / 1000 }
  assert.deepEqual([ring(null), ring(0), ring(0.25), ring(0.5), ring(1), ring(true), ring(false)], [0, 0, 0.25, 0.5, 1, 1, 0])
})

test('L2-024 箭头 2.6 秒点一次、去 442 毫秒回 728 毫秒；星尘的线 5 秒 70 像素；纸本、末世不动、两头收尖', () => {
  assert.deepEqual(side.TAP, { every: 2600, at: 1430, back: 1872 }); assert.equal(side.FLOW / 10, 5000)
  const css = read('pages/playrun/components/story-side/index.wxss'), rule = (s) => css.split('\n').filter((l) => l.startsWith(s)).join('\n')
  assert.match(css, /is-tap \.sd__arrow \{ transform: translateX\(10rpx\); transition-duration: 442ms/); assert.match(css, /transform 728ms ease/); assert.match(css, /translateX\(1400rpx\); transition: transform 50000ms linear/)
  ;['.sd--paper .sd__ui', '.sd--survival .sd__ui', '.sd--cyber .sd__ui'].forEach((s) => { assert.ok(rule(s)); assert.doesNotMatch(rule(s), /transition|rotate/) })
  assert.match(rule('.sd--survival .sd__ui'), /transparent, .*transparent\)/); assert.match(rule('.sd--paper .sd__ui'), /M0 3\.600C30 1\.700/)
})

test('L2-114 红印只在纸本、只在读正文时；一站一个；服务器没给就没有', () => {
  const run = { answers: [{}, {}, {}] }; assert.equal(sealsOf(run, 'paper', 'story').n, 3); assert.equal(sealsOf(run, 'paper', 'read').n, 3)
  ;['stardust', 'survival', 'cyber'].forEach((l) => assert.equal(sealsOf(run, l, 'story'), null)); ['quiz', 'duel', 'pet', 'open', 'card'].forEach((s) => assert.equal(sealsOf(run, 'paper', s), null))
  assert.equal(sealsOf({ answers: [] }, 'paper', 'story'), null); assert.equal(sealsOf(null, 'paper', 'story'), null)
})

test('L2-107 开了掷骰写「第一章」，没开一字不差', () => {
  assert.deepEqual([0, 1, 9, 10].map((i) => dice.no(i, true)), ['第一章', '第二章', '第十章', '第11章']); assert.deepEqual([0, 9].map((i) => dice.no(i)), ['第 1 章', '第 10 章'])
})

test('L2-020、L2-116 「已完成」一半透明；章首清单不垫卡，只管开了掷骰的纸本', () => {
  assert.match(read('pages/playrun/components/story-echo/index.wxss'), /\.ec__k \{[^}]*opacity: \.5;/)
  const css = read('pages/play/index.wxss'); assert.match(css, /\.play\.look-dice\.look--paper \.chfull\.is-proto \.ch-route \{ padding: 0; border-radius: 0; background: none; box-shadow: none; \}/); assert.match(css, /\n\.play\.look--paper \.chfull\.is-proto \.ch-route \{ padding: 28rpx/)
})

const opening = async (w) => { await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事') }

test('真页面：手写字体名、红印、第一章都到了页面；左滑进宠物、右滑回来；正文里开着小游戏时不接', async (t) => {
  const w = await open({ rolls: [15], look: { style: 'PAPER' } }); t.after(() => w.close()); await opening(w); await w.stop(); const d = () => w.page.data
  await w.until(() => d().dice.seals, '红印'); assert.equal(d().dice.seals.n, w.done.size); assert.equal(d().chapterCards[0].meta, '第一章'); assert.ok('font' in d().dice && 'kai' in d().dice)
  const go = (pane, a, b) => { w.page.onDiceHand({ ...ev('touchstart', ...a), currentTarget: { dataset: { pane } } }); w.page.onDiceHand({ ...ev('touchend', ...b), currentTarget: { dataset: { pane } } }) }
  go('story', [300, 600], [290, 300]); go('pet', [300, 400], [200, 400]); await sleep(20); assert.equal(w.scene, 'story', '往上读、在角落宠物上划都不换')
  w.page.data.playKit = { kit: { type: 'qa' } }; go('story', [300, 400], [200, 400]); await sleep(20); assert.equal(w.scene, 'story'); w.page.data.playKit = {}
  go('story', [300, 400], [200, 404]); await w.until(() => w.scene === 'pet', '往左滑进宠物'); assert.equal(d().dice.seals, null)
  await w.until(() => w.stage.c.kids && w.stage.c.kids['run-pet-mode'], '宠物模式挂上'); const pm = w.stage.c.kids['run-pet-mode'], sel = w.stage.c.selectComponent; w.stage.c.selectComponent = (s) => (s === '#run-pet-mode' ? pm : sel.call(w.stage.c, s))
  go('pet', [100, 300], [200, 304]); await w.until(() => w.scene === 'story', '往右滑回故事')
})

test('L2-012 真页面：往下读收成小圆，停 0.9 秒展开；没开掷骰的主题照旧往回 24 像素才展开', async (t) => {
  const on = await open({ rolls: [15] }); t.after(() => on.close()); await opening(on); on.page.setData({ 'walkPill.voice': 'k' }); const go = (w, y) => w.page._flowScroll({ detail: { scrollTop: y, scrollHeight: 9000 } })
  go(on, 300); go(on, 304); assert.equal(on.page.data.walkPill.min, true); await on.until(() => !on.page.data.walkPill.min, '自己展开')
  const off = await open({ topic: 9, dice: false }); t.after(() => off.close()); await off.enter(); off.page.setData({ 'walkPill.voice': 'k' })
  go(off, 300); assert.equal(off.page.data.walkPill.min, true); await sleep(400); assert.equal(off.page.data.walkPill.min, true); go(off, 270); assert.equal(off.page.data.walkPill.min, false)
  assert.deepEqual(off.page.data.dice, { on: false }); assert.equal(off.page.data.chapterCards[0].meta, '第 1 章'); off.page.onDiceHand({ type: 'touchstart', touches: [], currentTarget: { dataset: {} } })
})

test('L2-022 和进题：页面把装好的字体名传进回声、支线、过场；没装好不传，作者自己选了字体也不传', () => {
  const x = read('pages/play/index.wxml'); assert.equal(x.split('font="{{dice.font}}"').length - 1, 4, '回声、支线，这一章和翻回去那几章各一处')
  const m = require(path.join(RUN, 'story/quiz.js')).methods({ passed() {}, lookOf() {}, mineMap() {} })
  const from = (lookClass, dice) => { let got; const q = { selectAll: () => q, fields: () => q, exec: (f) => f([[{ top: 100, left: 30, width: 330, height: 35, fontSize: '18px', lineHeight: '35px', fontWeight: '400', color: '#eee' }, {}]]) }
    global.wx = { ...global.wx, getWindowInfo: () => ({ windowHeight: 844 }) }; m._quizFrom.call({ _quizOwn: m._quizOwn, _quizNode: () => '1', data: { chapterFull: true, chapterParas: [{ kind: 'text', text: '灯还开着' }, { kind: 'game', nodeId: 1 }], lookClass, dice }, createSelectorQuery: () => q }, (r) => { got = r }); return got[0].f }
  assert.equal(from('look--paper story-font--hand', { on: true, kai: 'CyWenKai' }), '400 18px CyWenKai')
  assert.equal(from('look--paper story-font--hand', { on: true, kai: '' }), undefined); assert.equal(from('look--paper story-font--song', { on: true, kai: 'CyWenKai' }), undefined); assert.equal(from('look--paper story-font--hand', { on: false }), undefined)
})
