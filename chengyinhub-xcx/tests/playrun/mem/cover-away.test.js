'use strict'
// 用真实组件的视口和加载事件。框在原处，近屏就应把看过的图装回。
const test = require('node:test')
const assert = require('node:assert/strict')
const RT = require('../m7-a/runtime.js')
let def
global.Component = d => { def = d }
global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }
require('../../../pages/playkit/components/story-pic/index.js')

function mount(data, look) {
  const observers = []
  const c = RT.make(def, { host: {
    createIntersectionObserver() {
      const io = {
        relativeToViewport(m) { io.margin = m; return io },
        observe(sel, fn) { io.fn = fn; observers.push(io) },
        disconnect() { io.dead = true },
      }
      return io
    },
  } })
  c.set({ data, look })
  c.attach()
  const scroll = distance => observers.slice().forEach(io => {
    if (!io.dead) io.fn({ intersectionRatio: distance < io.margin.top ? 1 : 0 })
  })
  return { c, scroll, observers }
}

for (const look of ['paper', 'cyber', 'survival', 'stardust']) {
  test(look + ' 看过的章顶图远离时卸下，提前一屏恢复，保留原框、不重揭', () => {
    const data = { id: '1-cover', src: 'one.jpg', seen: true, h: 245 }
    const { c, scroll, observers } = mount(data, look)
    scroll(0)
    c.onLoad()
    const box = c.data.box
    scroll(3200)
    assert.equal(c.data.src, '')
    assert.equal(c.data.box, box)
    c.set({ data: { ...data } })
    assert.equal(c.data.src, '')
    scroll(850)
    assert.equal(c.data.src, data.src)
    assert.equal(c.data.open, true)
    c.onLoad()
    assert.deepEqual(c.log.events.map(e => e[1].type), ['pic-on'])
    scroll(3200)
    const old = observers.slice()
    c.set({ data: { id: '2-cover', src: 'two.jpg', seen: false } })
    assert.equal(c.data.src, 'two.jpg')
    old.forEach(io => io.fn({ intersectionRatio: 0 }))
    assert.equal(c.data.src, 'two.jpg')
    assert.equal(c.data.open, false)
    c.detach()
    assert.ok(observers.every(io => io.dead))
  })
}
test('未揭的封面不提前撤，揭开后卸图，不覆盖页面要求的 off', () => {
  const { c, scroll } = mount({ id: '2-cover', src: 'two.jpg' }, 'paper')
  c.set({ reduced: true })
  scroll(3200)
  assert.equal(c.data.src, 'two.jpg')
  scroll(0)
  c.onLoad()
  scroll(3200)
  assert.equal(c.data.src, '')
  c.set({ off: true })
  scroll(0)
  assert.equal(c.data.src, '')
  c.set({ off: false })
  assert.equal(c.data.src, 'two.jpg')
  c.onLoad()
  assert.equal(c.log.events.filter(e => e[1].type === 'pic-seen').length, 1)
  c.detach()
})
