'use strict'
// 业主 12-26：判错以后字自己回到下面；放上去的字还能挪、能对换；星尘的纸和网页一样宽。
const test = require('node:test'), assert = require('node:assert/strict')
const { fakeCanvas } = require('./fake-canvas.js')
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) }
const DIR = '../../../pages/playrun/components/'
const contract = require(DIR + 'q-shell/contract.js'), { Clock } = require(DIR + 'q-kit/clock.js'), { Play } = require(DIR + 'q-spell/draw.js'), { board } = require(DIR + 'q-spell/model.js')
const AREA = { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 }
const KIT = { type: 'hangman', inputMode: 'pool', title: '把少掉的字补上', slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'PREFILLED', ch: '她' }, { i: 2, kind: 'BLANK' }], pool: ['墙', '来', '等', '去', '我', '回'] }

function open(look, more) {
  const data = contract.question(KIT, look, { run: { enabled: true, judge: null }, stop: 2 }), log = [], ui = {}, clock = Clock()
  const play = Play(Object.assign({ canvas: fakeCanvas(10, 10), webgl: false, data, area: AREA, look, pal: 'default', dice: true, reduced: false, clock, out: { set: (p) => Object.assign(ui, p), fire: (n, d) => log.push([n, d]) } }, more))
  play.apply('play', { seq: 0, fail: 0 })
  const { B } = play.state(), t = { play, ui, clock, log, B, m: play.model }
  t.tile = (ch) => t.m.tiles.findIndex((b) => b.t === ch)
  t.pick = (ch) => { play.tiles.tap(t.tile(ch)); clock.adv(0.6) }
  t.at = (n) => { const v = t.m.vs[n]; return [B.x + (v.x + B.cw / 2) / 2, B.y + (v.y + B.ch / 2) / 2] }
  t.rub = (n) => { const v = t.m.vs[n], P = (j) => [B.x + (v.x + B.cw * (j % 2 ? 0.97 : 0.03)) / 2, B.y + (v.y + B.ch * (0.04 + 0.92 * j / 8)) / 2]
    play.board.down(...P(0)); for (let r = 0; r < 3; r++) for (let j = 1; j <= 8; j++) { const a = P(j - 1), b = P(j); for (let k = 1; k <= 12; k++) play.board.move(a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12) } play.board.up(); if (!t.fast) clock.adv(0.6) }
  t.drag = (from, to) => { play.board.down(...from); for (let k = 1; k <= 6; k++) play.board.move(from[0] + (to[0] - from[0]) * k / 6, from[1] + (to[1] - from[1]) * k / 6); play.board.up(); if (!t.fast) clock.adv(0.6) }
  t.answers = () => log.filter((e) => e[0] === 'answer').length
  clock.adv(3)
  return t
}

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test(look + '：判错以后字全飞回下面原来的位置，能马上重放、再交', () => {
    const t = open(look)
    t.pick('来'); t.pick('等'); t.rub(0); t.rub(1); t.clock.adv(2)
    assert.equal(t.answers(), 1)
    t.play.apply('judging', { seq: 0, fail: 0 }); t.play.apply('wrong', { seq: 1, fail: 0, ok: false, wrong: ['0', '2'] })
    t.clock.adv(0.4)
    assert.equal(Object.keys(t.m.picks()).length, 2, '先让人看见错在哪')
    t.clock.adv(0.8)
    assert.deepEqual(t.m.picks(), {})
    t.clock.adv(1)
    for (const q of t.ui.tiles) assert.doesNotMatch(q.style, /opacity:\.13|translate/, q.t + ' 回到原位')
    assert.equal(t.answers(), 1, '不自己再交')
    t.pick('等'); t.pick('来'); t.rub(0); t.rub(1); t.clock.adv(2)
    assert.equal(t.answers(), 2)
    t.play.free()
  })
  test(look + '：看得见的字能拖到另一格、拖回下面；没抹出来的照旧是抹', () => {
    const t = open(look)
    t.pick('等'); t.rub(0)
    assert.deepEqual(t.m.picks(), { 0: '等' })
    t.drag(t.at(0), [t.at(1)[0], t.at(1)[1] + 26])
    assert.deepEqual(t.m.picks(), { 2: '等' })
    assert.ok(!t.ui.ghost)
    t.drag(t.at(1), [195, 790])
    assert.deepEqual(t.m.picks(), {}, '松在格子外面就回下面')
    t.pick('来'); t.drag(t.at(1), [t.at(0)[0], t.at(0)[1] + 26])
    assert.deepEqual(t.m.picks(), { 2: '来' }, '放好没抹的，划过去是抹，字不动')
    t.play.free()
  })
}

test('两格都有字：拖过去就对换；下面暗着的那块也能拖去另一格', () => {
  const t = open('stardust')
  t.pick('来'); t.rub(0); t.pick('等')
  t.drag(t.at(0), [t.at(1)[0], t.at(1)[1] + 26])
  assert.deepEqual(t.m.picks(), { 0: '等', 2: '来' })
  const k = t.tile('等'), to = t.at(1)
  t.play.tiles.down(k, 200, 700); t.play.tiles.move(to[0], to[1] + 26); t.play.tiles.up(to[0], to[1] + 26)
  assert.deepEqual(t.m.picks(), { 0: '来', 2: '等' })
  t.play.free()
})

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test(look + '：交的时候断网，放好的字还看得见；点「再交一次」对错都照常', () => {
    const t = open(look)
    t.pick('来'); t.pick('等'); t.rub(0); t.rub(1); t.clock.adv(2)
    t.play.apply('judging', { seq: 0, fail: 0 }); t.play.apply('off', { seq: 0, fail: 1 }); t.clock.adv(4)
    assert.deepEqual(t.play.snapshot().wet, [0, 2], '两个空里的字还看得见')
    assert.equal(t.answers(), 1, '不自己再交')
    t.play.apply('judging', { seq: 0, fail: 1 }); t.play.apply('off', { seq: 0, fail: 2 }); t.clock.adv(2)
    assert.deepEqual(t.play.snapshot().wet, [0, 2], '又没交上，还在')
    t.play.apply('judging', { seq: 0, fail: 2 })
    assert.equal(t.play.snapshot().off, false)
    t.play.apply('wrong', { seq: 1, fail: 2, ok: false, wrong: ['0', '2'] }); t.clock.adv(2)
    assert.deepEqual(t.m.picks(), {}, '判错照常飞回下面')
    t.play.free()
  })
}

test('没开掷骰的照旧：断网把字淡回去', () => {
  const t = open('stardust', { dice: false })
  t.pick('来'); t.pick('等'); t.rub(0); t.rub(1); t.clock.adv(2)
  t.play.apply('judging', { seq: 0, fail: 0 }); t.play.apply('off', { seq: 0, fail: 1 }); t.clock.adv(2)
  assert.deepEqual(t.play.snapshot().wet, [])
  t.play.free()
})

test('没开掷骰的照旧：判错字留着', () => {
  const t = open('stardust', { dice: false })
  t.pick('来'); t.pick('等'); t.rub(0); t.rub(1); t.clock.adv(2)
  t.play.apply('wrong', { seq: 1, fail: 0, ok: false, wrong: null }); t.clock.adv(3)
  assert.equal(Object.keys(t.m.picks()).length, 2)
  t.play.free()
})

test('星尘的纸和网页一样宽，字还是离屏边 76 以上', () => {
  for (const w of [360, 390, 430]) for (const n of [2, 3, 4, 5]) {
    const chars = Array.from({ length: n }, () => '渡'), a = Object.assign({}, AREA, { w }), web = board(chars, a, 650, 'stardust', 2), app = board(chars, a, 650, 'stardust', 2, 76)
    assert.ok(Math.abs(app.sheet[2] - web.sheet[2]) <= 4, w + ' 宽 ' + n + ' 字：' + app.sheet[2] / 2 + ' 对 ' + web.sheet[2] / 2)
    assert.ok(app.sheet[0] >= 0 && app.sheet[0] + app.sheet[2] <= app.RW)
    assert.ok((app.px + 18 * 2) / 2 >= 75)
  }
})

test('新版选字只在确认时交一次，错字从缩过的缺口飞回上方', () => {
  for (const dice of [false, true]) {
    const look = dice ? 'paper' : 'stardust', fit = { k: .6, y: 330 }
    const data = { ...contract.question(KIT, look, {}), modern: true }
    const t = open(look, { data, dice, squeeze: () => fit })
    try {
      t.pick(KIT.pool[0])
      t.play.submit()
      t.pick(KIT.pool[1])
      assert.equal(t.answers(), 0)
      t.play.submit()
      t.play.submit()
      assert.equal(t.answers(), 1)
      const [, y] = t.at(0)
      t.play.apply('wrong', { seq: 1, fail: 0, ok: false, wrong: ['0'] })
      assert.ok(t.ui.gaps.every(g => !g.rim && g.chip && !g.chip.includes('opacity:0;')))
      t.clock.adv(.72)
      const { L, G } = t.play.state()
      const start = L.at(0).y + L.size / 2 + G.fly.list[0].dy
      assert.ok(Math.abs(start - (fit.y + (y - fit.y) * fit.k)) < .01)
      assert.deepEqual(t.m.picks(), {})
      assert.ok(t.ui.gaps.every(g => g.rim.includes('stroke-dasharray') && !g.chip))
      t.clock.adv(1)
      assert.equal(t.answers(), 1)
    } finally { t.play.free() }
  }
})

test('B03 星尘没有残笔的空格，匾的毛边留在虚线以内', () => {
  const data = { ...contract.question(KIT, 'stardust', {}), modern: true }
  const t = open('stardust', { data, reduced: true })
  try {
    const { B, m } = t.play.state()
    for (const [i, v] of t.m.vs.entries()) {
      const rim = t.ui.gaps[i].rim
      const [, w, h] = /width:([\d.]+)px;height:([\d.]+)px/.exec(rim)
      let holes = 0
      for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) {
        if (m.v[(v.y + y) * B.RW + v.x + x] >= 0) continue
        holes++
        assert.ok(Math.abs(x - B.cw / 2) < w - 5 && Math.abs(y - B.ch / 2) < h - 5)
      }
      assert.ok(holes > 0)
    }
  } finally { t.play.free() }
})
