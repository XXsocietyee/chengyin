'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createPet } = require('../../../pages/playrun/components/run-pet/core')
const { frame, buddy } = require('../../../pages/playrun/components/q-shell/layout')
const { good } = require('../../../pages/playrun/components/q-shell/cue')
const spell = require('../../../pages/playrun/components/q-spell/pet')

for (const [W, H] of [[320, 568], [366, 814], [430, 932]]) {
  test(W + ' 拼字答对时五只宠物的气泡位于安全区和继续按钮之间', async () => {
    const f = frame({ w: W, h: H, safe: 34 }, { contentTop: 94, actionTop: 51, mid: 67 })
    for (const pet of ['peng', 'mian', 'douya', 'gudu', 'mashu']) {
      let t = 0
      const v = {}
      const p = createPet({ base: () => t, W, H, safe: 34, pet, mode: 'quiz', reduced: true,
        onView: patch => Object.assign(v, patch), emit() {} })
      try {
        p.good({ ...good(spell, { pet, first: true, stand: buddy(f, true) }), at: 0 })
        for (; t < 2500 && !v.line; t += 16) { p.step(); await null }
        assert.ok(v.line, pet)
        const px = key => Number(new RegExp('(?:^|;)' + key + ':([0-9.]+)px').exec(v.say)?.[1])
        const bottom = H - px('bottom')
        assert.ok(bottom <= f.goTop && bottom - px('min-height') >= 47, pet + ' ' + v.say)
        assert.ok(px('right') + px('min-width') <= W, v.say)
      } finally { p.stop() }
    }
  })
}

const { under, area } = require('../../../pages/playrun/components/q-shell/layout')
const { stemMax } = require('../../../pages/playrun/components/q-spell/model')
const { web } = require('../../../pages/playrun/components/run-pet/bubble')
const frameAt = (w, h) => frame({ w, h, safe: 34 }, { contentTop: 103, actionTop: 51, mid: 67 })
test('320 拼字八字盘的两行题干完整可见', () => {
  assert.ok(stemMax(frameAt(320, 568), 8) >= 65)
})
for (const [W,H] of [[320,568], [366,814], [430,932], [440,956]]) {
  test(W + ' 答错气泡即使翻页也在选项和确认键之间', () => {
    const f = frameAt(W,H)
    for (const kind of ['choice', 'choice-dot', 'image', 'order', 'match', 'sorting']) {
      const a = under(area(f, 65, kind), f, { kind, modern: true })
      const { by: s, bottom, bub } = buddy(f)
      for (const act of [true, false]) {
        let text = '有谁站错队了。'.repeat(6)
        while (text) {
          const b = web(text, bub, { x: W - 85, y: H - bottom - 38 * 159 / 508 * s, W, H, s, act, safe: 34 })
          assert.ok(H - b.bottom - b.h >= a.bottom && H - b.bottom <= f.goTop, kind)
          assert.ok(b.rest.length < text.length)
          text = b.rest
        }
      }
    }
  })
}

test('整题配对错后，右侧三条仍可读', () => {
  const { createModel } = require('../../../pages/playrun/components/q-match/engine/model')
  for (const mat of ['survival', 'cyber']) {
    const noop = () => {}
    const m = createModel({ mat, N: 3, SN: 3, H: 76, xs: 160, sw: 300, y: 148, step: 'draft', dice: true, reduced: true,
      rand: () => .5, kick: noop, moved: noop, all: noop, settle: noop, feel: noop, busy: noop, count: noop })
    let time = 5
    const run = n => { for (let i = 0; i < n; i++) m.step(1/60, time += 1/60) }
    run(90)
    for (let i = 0; i < 3; i++) { m.tap(i); m.tapLeft(2-i); run(30) }
    m.submit(false)
    assert.equal(m.receive({ ok: false, rows: null }), 3)
    run(51)
    for (const s of m.g.S) assert.ok(s.al >= .8, mat + ' ' + s.al)
  }
})

test('320 圆点题不能把气泡高度扣两次，提示和错答都要露全题干', () => {
  const { Dot } = require('../../../pages/playrun/components/q-dot/engine/model')
  const { pack } = require('../../../pages/playrun/components/q-kit/pack')
  const { colors } = require('../../../pages/playrun/components/q-kit/colors')
  const { whole } = require('../../../pages/playrun/components/q-shell/layout')
  const f = frameAt(320, 568), k = f.w / 390
  const data = { modern: true, multi: 'one', kind: 'choice', q: '柜台上少了哪一件？看一眼柜台',
    options: ['钢笔', '铜铃', '怀表'].map((label, i) => ({ id: String(i), label })) }
  const a = under(whole(f), f, data)
  const S = pack(colors('survival', 'default', true), 'survival', 2)
  S.card = true
  S.mc = { measureText(t) { return { width: Array.from(t).length * Number(/([\d.]+)px/.exec(this.font)[1]) } } }
  const g = Dot({ S, data, small: true, again: true, reduced: true, H: f.h/k, top: a.top/k, foot: (f.h-a.bottom)/k, edge: 6/k })
  const fits = () => {
    const dots = g.live().map(g.pos)
    assert.ok(g.top + g.lay.q.h <= Math.min(...dots.map(([,y,r]) => y-r)), '圆点盖题干')
    assert.ok(Math.max(...dots.map(([,y,r]) => y+r))*k <= a.bottom, '圆点进了气泡区')
  }
  g.tap(0)
  g.many.submit()
  g.receipt({ seq: 1, all: false, text: '铃还在' }, 'play')
  for (let i = 0; i < 120; i++) g.step(1/60)
  assert.equal(g.said, '铃还在')
  fits()
  g.update({ hints: ['仔细看柜台上的标记。'] })
  fits()
})

test('四行配对保留能放下的原行高，错答翻页时不碰末行或确认键', () => {
  const { layout } = require('../../../pages/playrun/components/q-match/engine/model')
  for (const [w,h] of [[320,568], [366,814], [390,844], [430,932]]) {
    const f = frameAt(w,h), q = { kind: 'match', modern: true, left: Array(4), right: Array(4) }
    const a = under(area(f,32.4,q.kind),f,q)
    const board = layout(4,w,a.top,a.bottom)
    if (w >= 390) assert.equal(board.H, 126)
    const { by: s, bottom, bub } = buddy(f,q)
    let text = '它俩好像不熟。'.repeat(5)
    while (text) {
      const b = web(text,bub,{ x:w - 22 - 75*s, y:h - bottom - 38*159/508*s,W:w,H:h,s,act:true,safe:34 })
      assert.ok(h-b.bottom-b.h >= board.y + 4*board.H && h-b.bottom <= f.goTop)
      assert.ok(b.rest.length < text.length)
      text = b.rest
    }
  }
})

test('320 矮屏用题干下的余量放图、排序票和完整的第四件物品', () => {
  const f = frameAt(320, 568)
  const box = (kind, h = 33) => under(area(f, h, kind), f, { modern: true, kind })
  const measure = (font, s) => s.length * parseFloat(font.match(/[\d.]+px/)[0])
  const { layout } = require('../../../pages/playrun/components/q-order/layout')
  const { sheet } = require('../../../pages/playrun/components/q-sorting/layout')
  const order = layout(['晚班车票', '收据', '戏票', '早班车票'], box('order'), 'survival', 'sans-serif', measure, true, true, true)
  assert.ok(order.fs >= 21 * .85, order.fs)
  assert.ok(order.top >= f.qTop + 33 && order.top + order.H <= box('order').bottom)
  const a = box('sorting')
  const board = sheet({ measure, W: 320, H: 568, face: 'sans-serif', names: ['纸', '铁'], look: 'cyber',
    items: ['车票', '钥匙', '信封', '发卡'].map((label, id) => ({ id, label })), top: a.top + 10, bot: a.bottom - 6, fold: a.bottom + 14 })
  assert.equal(board.rows.length, 4)
  for (const row of board.rows) assert.ok(row.y0 >= a.top && row.y1 <= a.bottom - 6, row.t)
  const { note } = require('../../../pages/playrun/components/q-shell/layout')
  for (const kind of ['image', 'order', 'sorting']) for (const rows of [1, 2, 6]) {
    const board = box(kind), hint = note('提示', f, 33, kind, rows, 0, null, board)
    assert.ok(hint.top >= board.bottom && hint.top + hint.h < f.goTop)
    assert.equal(hint.long, rows > 2)
  }
  const image = box('image', 65)
  assert.ok(image.top >= f.qTop + 65 && image.top <= f.qTop + 65 + 10)
})

test('角宠找不到气泡空间时只收起话，正文滚走后恢复', () => {
  const { place } = require('../../../pages/playrun/components/run-pet/clearance')
  const rect = (top, bottom) => ({ left: 18, right: 300, width: 282, top, bottom, height: bottom - top })
  const at = words => place([[rect(380, 460)]], words, 320, 568, 103, { line: '绕了一大圈' }, 1, { inset: 34 })
  const crowded = at([rect(170, 330)])
  assert.ok(crowded.quiet)
  assert.ok(!crowded.clearance.includes('hidden'))
  assert.ok(!at([rect(40, 90)]).quiet)
})
