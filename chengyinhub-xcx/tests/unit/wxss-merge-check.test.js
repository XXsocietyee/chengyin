'use strict'
// 并样式核对脚本自己的正反例：该放过的放过，会改画面的一定抓住。
const test = require('node:test')
const assert = require('node:assert/strict')
const { rules, spec, overlap, tokens, compare, model } = require('../../scripts/wxss-merge-check.js')

// 甲乙可能同在一个元素上，甲丙不会；丁全仓没有
const M = { dead: (c) => c === 'ding', only: () => '', both: (a, b) => a === b || !/bing/.test(a + b) }
const bad = (a, b) => compare(a, b, M).bad

test('同值声明并成一条、次序不碍事的放过', () => {
  assert.deepEqual(bad('.jia { color: red; top: 0; }\n.yi { color: red; }', '.jia, .yi { color: red; }\n.jia { top: 0; }'), [])
  assert.deepEqual(bad('.jia { color: red; }\n.bing { color: blue; }\n.yi { color: red; }', '.jia, .yi { color: red; }\n.bing { color: blue; }'), [], '碰不到一起的换先后没关系')
  assert.deepEqual(bad('.jia { top: 0; }\n.jia { top: 1rpx; }', '.jia { top: 1rpx; }'), [], '后面整条盖掉的可以删')
  assert.deepEqual(bad('.ding { top: 0; }\n.jia { top: 0; }', '.jia { top: 0; }'), [], '拼不出来的类名可以删')
})

test('会改画面的都抓住', () => {
  assert.equal(bad('.jia { color: red; }', '.jia { color: blue; }').length, 2, '改值')
  assert.equal(bad('.jia { color: red; }', '').length, 1, '删了还在用的')
  assert.equal(bad('.jia { color: red; }', '.jia, .yi { color: red; }').length, 1, '多给了别人')
  assert.notEqual(bad('.jia { color: red; }\n.yi { color: blue; }', '.yi { color: blue; }\n.jia { color: red; }').length, 0, '同一元素上谁盖谁反了')
  assert.notEqual(bad('.jia { margin: 0; }\n.yi { margin-top: 4rpx; }', '.yi { margin-top: 4rpx; }\n.jia { margin: 0; }').length, 0, '简写盖分项')
  assert.equal(bad('.jia { top: 0 !important; }\n.jia { top: 1rpx; }', '.jia { top: 1rpx; }').length, 1, '前面那条带 !important，没被盖掉')
  assert.equal(bad('@media (max-width: 1px) { .jia { top: 0; } }\n.jia { top: 0; }', '.jia { top: 0; }').length, 1, '媒体查询里的不算同一条')
  assert.throws(() => rules('.jia { top: 0;'), /没闭合/)
})

test('权重、属性重叠、类名取值', () => {
  assert.ok(spec('.a .b') > spec('.a') && spec('.a::before') > spec('.a') && spec('.a:not(.b)') === spec('.a.b'))
  assert.ok(overlap('border', 'border-top-color') && overlap('-webkit-mask', 'mask-image') && overlap('inset', 'left') && overlap('font', 'line-height'))
  assert.ok(!overlap('border', 'border-radius') && !overlap('left', 'top') && !overlap('--a', '--a-b'))
  assert.deepEqual(tokens("a {{on ? 'b c' : ''}} d--{{k}}").sort(), ['a', 'b', 'c', 'd--\u0000'])
})

test('真仓：玩家页能同时带上的类认得出，互斥的分得开', () => {
  const m = model()
  assert.ok(m.size > 1000)
  assert.ok(m.both('.play', '.play--reduced-motion'), '根节点上的两个类')
  assert.ok(!m.both('.finsheet__title', '.navtop__ic'), '两处不同的元素')
  assert.ok(!m.both('.play::before', '.play::after'))
})
