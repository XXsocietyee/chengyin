'use strict'
// node --test tests/playrun/q-hold/bugsq-win.test.js
// 真机第 84 条：照片题赢了以后，故事要带走的那张图装好以前不换上去，题里的照片不能先没
const test = require('node:test'), assert = require('node:assert/strict')
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), { KITS, clone, whole, run, PIC } = require('../m5-0/kits.js')
const SH = 'pages/playrun/components/q-shell'
const { PET } = require('../../../pages/playrun/components/q-shell/kinds.js'); Object.keys(PET).forEach((k) => delete PET[k])

function clock() { let now = 0, L = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x) } }, go(ms) { const end = now + ms; for (;;) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn() } now = end } } }

test('赢了：图没装好前先藏着占位，装好那一下才换上', () => {
  const clk = clock(), q = KITS.image, got = []
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk }, measure: (i, sel) => ({ left: 0, top: 0, width: 334, height: sel === '.qs__stem' ? 64 : 90 }) })
  let kit = clone(q.kit)
  const props = () => ({ show: true, look: q.look, pal: 'default', pet: 'peng', run: run(), data: { kit, stop: undefined, node: 'n1', checkFail: 0, hints: [], from: [] } })
  const s = env.mount(SH, props(), { act: (e) => got.push(e.detail), done() {}, feel() {} })
  clk.go(50); env.tap(s.selectComponent('.qs__kid'), (x) => x.at['aria-label'] === '录音机')
  const a = got.filter((x) => x.type === 'kitaction').pop(); assert.ok(a, '没交出去')
  kit = whole('image', kit, a.payload.detail); s.setProps(props()); clk.go(100)
  assert.equal(s.data.phase, 'right')
  // 题组件演完交回它那张图和图在哪
  s.onSettle({ detail: { seq: s.data.receipt.seq, image: PIC, at: { x: 20, y: 300, w: 350, h: 300 } } })
  for (let i = 0; i < 100 && !s.data.img; i += 1) clk.go(50)
  assert.ok(s.data.img, '没有要带走的图'); assert.equal(s.data.img.hold, true, '图还没装好就换上去了')
  s.onPic({ type: 'load' }); clk.go(40)
  assert.equal(s.data.img.hold, false)
})
