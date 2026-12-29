'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const RT = require('../m7-a/runtime.js')
const W = wxWorklet()
function wxWorklet() {
  return { ...RT.worklet(), Easing: { linear: x => x }, sequence: (...a) => a.at(-1) }
}
global.wx = { worklet: W }
let air, veil
global.Component = d => { air = d }
require('../../../pages/playrun/components/story-air/index.js')
global.Component = d => { veil = d }
require('../../../pages/playrun/components/story-veil/index.js')

function mount(def, late) {
  const live = new Map(), replies = []
  const c = RT.make(def, { renderer: 'skyline', host: {
    applyAnimatedStyle(sel, up, opts, reply) {
      const styleId = replies.length
      live.set(styleId, sel)
      replies.push(() => reply?.({ styleId }))
      if (!late) replies.at(-1)()
    },
    clearAnimatedStyle(sel, ids) {
      for (const id of ids || []) if (live.get(id) === sel) live.delete(id)
    },
  } })
  return { c, live, finish() {
    def.lifetimes?.detached?.call(c)
    if (late) replies.reverse().forEach(f => f())
    assert.deepEqual([...live.values()], [])
  } }
}

for (const late of [false, true]) {
  const when = late ? '回执晚于卸载' : '正常回执'
  for (const look of ['cyber', 'survival']) test(when + '：离场解除' + look + '遮层的全部样式', () => {
    const { c, live, finish } = mount(veil, late)
    Object.assign(c.data, { h: 844, look, cover: true, fall: 'down#1' })
    veil.observers['look, pal, color, cover'].call(c, look, 'default', '', true)
    veil.observers.fall.call(c, c.data.fall)
    assert.equal(live.size, look === 'cyber' ? 11 : 1)
    finish()
  })

  test(when + '：星点换雷雨再离开，旧时钟、闪电与云都解绑', t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
    const { c, live, finish } = mount(air, late)
    c.data.air = { W: 390, H: 844, k: 'star', neb: { w: 400, h: 400, u: 'a' }, stars: ['b', 'c'] }
    air.lifetimes.attached.call(c)
    assert.ok(live.size >= 3)
    c.data.air = { W: 390, H: 844, k: 'sky', near: { u: 'd', y: 0, h: 440 }, flash: { u: 'e', w: 450 } }
    air.observers.air.call(c)
    for (let i = 0; i < 400; i++) t.mock.timers.tick(100)
    assert.ok([...live.values()].includes('.sa__flash'))
    finish()
  })
}
