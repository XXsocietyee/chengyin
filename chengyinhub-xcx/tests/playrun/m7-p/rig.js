'use strict'
// 跑组件真的 index.js，壳借 m7-e 的；看见没有、量位置由测试给
const path = require('node:path'), mini = require('../m7-e/mini-wx.js')
const DIR = path.join(__dirname, '../../../pages/playrun/components')
const live = []
require('node:test').afterEach(() => live.splice(0).forEach((r) => r.life('detached')))

function rig(name, given) {
  if (!global.wx) global.wx = {}
  global.Behavior = (b) => b
  const file = path.join(DIR, name, 'index.js'), ios = []
  const def = mini.load((C) => { global.Component = C; delete require.cache[require.resolve(file)]; require(file) })
  const env = {
    io(c, o) { const x = { o, on: true, relativeToViewport(m) { x.m = m; return x }, observe(sel, cb) { x.sel = sel; x.cb = cb }, disconnect() { x.on = false } }; ios.push(x); return x },
    query() { const q = { select: () => q, boundingClientRect: (cb) => { q.cb = cb; return q }, fields: (o, cb) => { q.cb = cb; return q }, exec: () => q.cb && q.cb({ left: 100, top: 300, width: 34, height: 34, fontSize: '24px' }) }; return q },
  }
  const made = mini.create(def, env), c = made.c, set = c.setData
  c.setData = (p, cb) => { set(p); if (cb) cb.call(c) }
  Object.assign(c.data, given)
  const life = (n) => made.life(n)
  life('created'); life('attached'); life('ready')
  const acts = () => c.events.filter((e) => e[0] === 'act').map((e) => e[1])
  const r = { c, life, acts, count: (t) => acts().filter((a) => a.type === t).length, feels: () => c.events.filter((e) => e[0] === 'feel').map((e) => e[1].name),
    give: (g) => c.give(g), see: (n) => ios.filter((x) => x.on).forEach((x) => x.cb({ intersectionRatio: n })) }
  live.push(r)
  return r
}
const demo = (name) => require(path.join(DIR, name, 'demo.js')).states
module.exports = { rig, demo, states: demo('story-die') }
