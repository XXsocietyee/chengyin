'use strict'
// 返回、提示那一行跟着掷骰开没开挪 4 像素；压暗那一层慢慢上来
const test = require('node:test'), assert = require('node:assert/strict')
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), { KITS, clone, run } = require('../m5-0/kits.js')
const L = require('../../../pages/playrun/components/q-shell/layout.js'), SH = 'pages/playrun/components/q-shell'

function mount(o) {
  const late = [], env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = { now: () => 0, after(ms, fn) { const x = { ms, fn }; late.push(x); return () => { late.splice(late.indexOf(x), 1) } } } }, measure: () => ({ left: 0, top: 0, width: 334, height: 64 }) })
  const menu = global.wx.getMenuButtonBoundingClientRect; global.wx.getMenuButtonBoundingClientRect = () => ({ top: 54, height: 32, left: 296, right: 383, width: 87, bottom: 86 })
  const s = env.mount(SH, props(o), { act() {}, done() {}, feel() {} }); global.wx.getMenuButtonBoundingClientRect = menu
  return { s, late, put: (x) => s.setProps(props(x)) }
}
const props = ({ on, show, hp }) => ({ show: !!show, look: 'stardust', pal: 'default', pet: 'peng', run: Object.assign(run(), { enabled: on, stat: { hp: hp || 5 } }), reduced: false, data: { kit: clone(KITS.choice.kit), stop: 3, hints: [], from: [] } })

test('没开题时连着来五次开着掷骰的数据，那一行只挪一次；关掉再挪回来', () => {
  const { s, put } = mount({ on: false }), top = s._f.rowTop
  for (let i = 1; i <= 5; i += 1) { put({ on: true, hp: i }); assert.equal(s._f.rowTop, top + L.ROW, '第 ' + i + ' 次') }
  assert.equal(s.data.f.rowTop, top + L.ROW, '画面没跟上')
  for (let i = 1; i <= 3; i += 1) { put({ on: false, hp: i }); assert.equal(s._f.rowTop, top) }
})
test('一上来就是开着掷骰的，量的时候已经按那种量，不再挪', () => {
  const { s, put } = mount({ on: true }), top = s._f.rowTop; put({ on: true, hp: 4 }); put({ on: true, hp: 3 }); assert.equal(s._f.rowTop, top)
})
test('开题那一下压暗的一层先透明，下一拍才上来；没开掷骰的照旧', () => {
  const a = mount({ on: true }); a.put({ on: true, show: true }); assert.deepEqual([a.s.data.on, a.s.data.thin], [true, true]); a.late.filter((y) => y.ms === 16).forEach((y) => y.fn()); assert.equal(a.s.data.thin, false)
  const b = mount({ on: false }); b.put({ on: false, show: true }); assert.deepEqual([b.s.data.on, b.s.data.thin], [true, false])
})
