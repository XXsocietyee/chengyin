'use strict'
// 第 79 条：一站只有一个入口。旧的「去起点」卡、「轻点 · 去下一站」、下一站的地图卡在掷骰时都不出，只有正文最后那一格空位（story-entry）；没开掷骰的照旧
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { start, again, sleep, X, up } = require('./kit.js')
const two = (w) => w.frames.filter((f) => f.go || f.next || f.old).length, ONE = { seat: true, go: false, next: false, old: false }
for (const [name, o] of [['有坐标', {}], ['没坐标', { at: 'none' }], ['写了地址', { body: (d) => { d.nodes.forEach((n) => { n.address = '白塔渡口' }) } }]]) test(name + '：第 1、2 站都只有空位；整章重铺、收题回来、退出再进都不多出一个', async (t) => {
  const w = await start(t, o); assert.deepEqual(w.up(), ONE); w.page.openChapterFull(); await sleep(60); w.page.loadData(false); await sleep(120); assert.equal(two(w), 0)
  w.page.goStop(9001); await w.until(w.can, '题'); w.shell.onClose(); await w.until(() => !w.kit.kit && !w.page.data.quiz.veil, '收回'); await sleep(80); assert.deepEqual(w.up(), ONE); assert.equal(two(w), 0)
  const b = await again(t, w); await b.until(() => b.up().seat, '再进'); await sleep(100); assert.equal(two(b), 0)
  b.page.goStop(9001); await b.until(b.can, '题'); await b.give('choice', true); await b.go(); await b.until(() => b.count() === 1, '1/8'); await sleep(150); assert.equal(two(b), 0); assert.equal(b.page.data.dice.seat.id, 9002); assert.equal(b.up().seat, true); assert.equal(b.page.data.dice.way, null)
})
test('没开掷骰的：两张照旧，一处不动', () => {
  const d = { chapterFull: true, dice: { on: false }, quiz: {}, chapter: {}, advancedPlay: {}, chapterParas: [{ kind: 'text' }, { kind: 'gostart', nodeId: 1 }], paraLimit: 9, allDone: false, isPreview: false }
  assert.deepEqual(up(d), { seat: false, go: true, next: true, old: false })
})
test('白底深字的按钮没有字影，只在开了掷骰的主题', () => { const css = ['index', 'flow'].map((f) => fs.readFileSync(path.join(X, 'pages/play/' + f + '.wxss'), 'utf8')).join('\n'); assert.match(css, /\.look-dice[^{}]*\.gos__a[^{}]*\{[^}]*text-shadow: ?none/) })
