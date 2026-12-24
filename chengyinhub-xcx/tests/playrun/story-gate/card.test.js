'use strict'
// 第 79 条：有「去起点」卡就只留它；小物件搬到卡上；白按钮的字没有影
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { start, again, open, sleep, X } = require('./kit.js')
const both = (w) => w.frames.filter((f) => f.go && f.next).length, src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), go = src.split('\n').find((l) => l.includes("item.kind === 'gostart'"))
test('第 1 站有坐标：只有「去起点」卡；整章重铺、收题回来、退出再进都不两张一起出', async (t) => {
  const w = await start(t, {}); assert.deepEqual(w.up(), { go: true, next: false, old: false }); w.page.openChapterFull(); await sleep(60); w.page.loadData(false); await sleep(120); assert.equal(both(w), 0)
  w.page.onStoryDone(); await w.until(w.can, '题'); w.shell.onClose(); await w.until(() => !w.kit.kit && !w.page.data.quiz.veil, '收回'); await sleep(80); assert.deepEqual(w.up(), { go: true, next: false, old: false }); assert.equal(both(w), 0)
  const b = await again(t, w); await b.until(() => b.up().go, '再进'); await sleep(100); assert.equal(both(b), 0)
  b.page.onStoryDone(); await b.until(b.can, '题'); await b.give('choice', true); await b.go(); await b.until(() => b.count() === 1, '1/8'); await sleep(150); assert.equal(both(b), 0); assert.equal(b.up().go, false)
})
test('第 1 站写了地址的：章底那张地图卡也不出；到了第 2 站照旧出', async (t) => {
  const w = await start(t, { body: (d) => { d.nodes.forEach((n) => { n.address = '白塔渡口' }) } }); assert.deepEqual(w.up(), { go: true, next: false, old: false }); assert.equal(w.page.data.dice.way, null); assert.equal(both(w), 0)
  w.page.onStoryDone(); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => w.count() === 1 && (w.page.data.dice.way || {}).stop, '第 2 站的卡'); assert.equal(w.page.data.dice.way.stop.id, 9002); assert.equal(w.up().next, true)
})
test('没坐标的第 1 站：没有这张卡，那一行照旧', async (t) => { const w = await start(t, { at: 'none' }); assert.deepEqual(w.up(), { go: false, next: true, old: false })
  w.page.onStoryDone(); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => w.count() === 1, '1/8'); await sleep(300); assert.equal(w.page.data.dice.way, null); assert.equal(w.up().next, true, '第 2 站那一行没出来') })
test('没开掷骰的：两张照旧，一处不动', () => {
  const { up } = require('./kit.js'), d = { chapterFull: true, dice: { on: false }, quiz: {}, chapter: {}, chapterParas: [{ kind: 'text' }, { kind: 'gostart', nodeId: 1 }], paraLimit: 9, allDone: false, isPreview: false }
  assert.deepEqual(up(d), { go: true, next: true, old: false }); assert.equal(up(Object.assign({}, d, { dice: { on: true } })).next, false)
})
test('小物件在卡右上，只有掷骰、只在这一站；字和按钮让开它', () => {
  assert.match(go, /<image wx:if="\{\{dice\.at && dice\.at == item\.nodeId\}\}" class="dice-obj gos__o" src="\{\{dice\.obj\}\}"/); const css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8'); assert.match(css, /\.dice-obj\.gos__o ?\{[^}]*top:/)
})
test('白底深字的按钮没有字影，只在开了掷骰的主题', () => { const css = ['index', 'flow'].map((f) => fs.readFileSync(path.join(X, 'pages/play/' + f + '.wxss'), 'utf8')).join('\n'); assert.match(css, /\.look-dice[^{}]*\.gos__a[^{}]*\{[^}]*text-shadow: ?none/) })
