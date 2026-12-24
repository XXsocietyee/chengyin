'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), E = require('../../../pages/playrun/story/page-edges.js')
const box = (top, height, width = 100) => ({ top, height, width, bottom: top + height })
const page = box(0, 844, 390)
test('上面让到最低的控件,下面让到最高的控件;看不见的不算', () => {
  assert.deepEqual(E.edges({ page, tops: [box(44, 60), box(100, 40), box(300, 0), null], bottoms: [box(700, 90), box(760, 40)] }), { top: 143, bottom: 147 })
  assert.deepEqual(E.edges({ page, tops: [], bottoms: [] }), { top: 3, bottom: 3 })
})
test('有听读那颗,底下至少让出它;控件更高就听控件的', () => { assert.equal(E.edges({ page, pill: true }).bottom, 77); assert.equal(E.edges({ page, pill: true, bottoms: [box(600, 90)] }).bottom, 247) })
test('正文不在屏顶时按它自己的框算', () => assert.deepEqual(E.edges({ page: box(50, 794, 390), tops: [box(90, 60)], bottoms: [box(744, 60)] }), { top: 103, bottom: 103 }))
test('渐隐 34 像素,两头都在', () => { const m = E.mask({ top: 143, bottom: 77 }); ['transparent 143px', '#000 177px', 'calc(100% - 111px)', 'transparent calc(100% - 77px)', '-webkit-mask-image:'].forEach((s) => assert.ok(m.includes(s), s)); assert.ok(E.pad({ bottom: 77 }) > 77 + E.FADE) })
test('话太长压到听读才让开', () => { const pill = box(770, 48); assert.equal(E.yields(box(600, 100), pill), false); assert.equal(E.yields(box(600, 180), pill), true); assert.equal(E.yields(null, pill), false) })
test('往下读收起,停 0.9 秒展开;往上读不收;只在变的时候写一次', () => {
  let fn = null, ms = 0; const out = [], p = E.pillRest((v) => out.push(v), (f, t) => { fn = f; ms = t; return 1 }, () => { fn = null })
  p.scroll(100); p.scroll(140); p.scroll(180); assert.deepEqual(out, [true]); assert.equal(ms, 900); fn(); assert.deepEqual(out, [true, false]); p.scroll(120); assert.deepEqual(out, [true, false]); p.free(); assert.equal(fn, null)
})
