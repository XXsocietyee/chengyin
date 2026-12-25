'use strict'
// 霓虹：灯管要会描字的假画布，和 again.test.js 分开放（字形有缓存，会串）
const test = require('node:test'), assert = require('node:assert/strict')
test('选字 cyber：减少动态一进来就亮着几条；亮过的退出再进还亮；填了没描的不亮；空记录照演那一抹', () => {
  const { fakeCanvas } = require('../m5-1/fake-canvas.js'), was = global.wx; global.wx = Object.assign({}, was, { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height) })
  try {
    const D = '../../../pages/playrun/components/', C = require(`${D}q-shell/contract.js`), { Clock } = require(`${D}q-kit/clock.js`), { Play } = require(`${D}q-spell/draw.js`), RUN = { run: { enabled: true, judge: null }, stop: 2 }, kit = { type: 'hangman', inputMode: 'pool', title: '补上封皮的字', slots: require(`${D}q-spell/demo.js`).slotsOf('失物招领处', [1, 3, 4]), pool: ['物', '领', '处', '牌', '人', '头'] }
    const go = (keep, reduced) => { const data = C.question(kit, 'cyber', RUN), clock = Clock(), asked = []; const play = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: { w: 390, h: 867, top: 230, bottom: 827, dpr: 2 }, look: 'cyber', pal: 'default', dice: true, reduced: !!reduced, keep, clock, out: { set() {}, fire: (n) => { if (n === 'answer') asked.push(n) } } }); play.apply('play', C.receipt(kit, data, RUN)); return { play, clock, asked, lit: () => play.state().m.co.map((c) => (c.t0 >= 0 ? 1 : 0)).join(''), n() { return this.lit().replace(/0/g, '').length } } }
    const quiet = go(null, true); assert.ok(quiet.n() > 0, '减少动态一条都没亮')
    const a = go(null); a.clock.adv(3); const first = a.lit(); assert.ok(a.n() > 0); const blank = go(Object.assign(a.play.snapshot(), { seen: null })); assert.equal(blank.n(), 0, '还没抹就亮了'); blank.clock.adv(3); assert.equal(blank.lit(), first, '空记录没照演')
    const { B } = a.play.state(); a.play.board.down(B.x + 20, B.y + B.H * 0.7); for (let x = 20; x < B.W - 20; x += 12) { a.play.board.move(B.x + x, B.y + B.H * 0.7); a.clock.adv(0.03) } a.play.board.up(B.x + B.W - 20, B.y + B.H * 0.7); a.clock.adv(2)
    const b = go(a.play.snapshot()); assert.equal(b.lit(), a.lit(), '描亮的没留住'); b.play.tiles.tap(0); b.clock.adv(1); const c = go(b.play.snapshot()); assert.equal(c.lit(), b.lit()); c.clock.adv(3); assert.equal(c.asked.length, 0)
  } finally { global.wx = was }
})
