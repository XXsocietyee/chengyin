'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const mini = require('../m7-e/mini-wx.js')
global.Behavior = b => b
const def = mini.load(C => { global.Component = C; require('../../../pages/playrun/components/story-die/index.js') })

function mount(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const eyes = []
  const r = mini.create(def, {
    io() {
      const eye = {
        relativeToViewport() { return eye },
        observe(sel, fn) { eye.notify = () => fn({ intersectionRatio: 1 }) },
        disconnect() { eye.off = true },
      }
      eyes.push(eye)
      return eye
    },
  })
  Object.assign(r.c.data, { show: true, data: { kind: 'mid', state: 'idle' } })
  r.life('attached')
  r.life('ready')
  assert.equal(eyes.length, 2)
  return { r, eyes }
}

test('离页后才送达可见通知，不再启动定时示范', t => {
  const { r, eyes } = mount(t)
  r.pageLife('hide')
  r.life('detached')
  assert.ok(eyes.every(x => x.off))
  const before = r.c.sets.length
  eyes.forEach(x => x.notify())
  for (let i = 0; i < 100; i++) t.mock.timers.tick(100)
  assert.equal(r.c.sets.length, before)
  assert.equal(r.c.events.length, 0)
})

test('恢复正文后只听新观察器，迟到的旧通知不能触发动作', t => {
  const { r, eyes } = mount(t)
  r.pageLife('hide')
  r.pageLife('show')
  assert.equal(eyes.length, 4)
  eyes.slice(0, 2).forEach(x => x.notify())
  t.mock.timers.tick(2500)
  assert.equal(r.c.data.rot, 0)
  assert.equal(r.c.events.length, 0)
  eyes.slice(2).forEach(x => x.notify())
  t.mock.timers.tick(2380)
  assert.equal(r.c.data.rot, -16)
  assert.ok(r.c.events.some(([name, d]) => name === 'act' && d.type === 'mid-seen'))
  r.life('detached')
})
