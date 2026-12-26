'use strict'
// 两次挂载共用一次模块加载，保留真实的三秒重铺缓存。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
let def
global.Behavior = d => d
global.Component = d => { def = d }
global.wx = { getWindowInfo: () => ({ windowHeight: 844, windowWidth: 390 }) }
require('../../../pages/playrun/components/story-side/index.js')

test('章底绑定只把已有局号交给 story-side', () => {
  const src = fs.readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
  const tag = src.match(/<story-side\b[^>]*\bid="diceWay"[^>]*>/)[0]
  assert.equal((tag.match(/\srun(?=\s|=|\/?>)/g) || []).length, 1)
  assert.match(tag, /\srun="\{\{\s*\{\s*sessionId\s*:\s*routeSessionId\s*\}\s*\}\}"/)
})

test('章底用页面当前局号，换局后先回的旧章名无效，新章名只推进一次', t => {
  const { parse } = require('../../../scripts/dice-shot/wxml.js')
  const file = require.resolve('../../../pages/play/index.wxml')
  const ways = []
  function visit(nodes) {
    for (const n of nodes) {
      if (n.tag === 'story-side' && n.attrs.id === 'diceWay') ways.push(n.attrs)
      if (n.kids) visit(n.kids)
    }
  }
  visit(parse(fs.readFileSync(file, 'utf8'), file))
  assert.equal(ways.length, 1)
  const { run } = ways[0]
  assert.match(run, /^\{\{\s*\{\s*sessionId\s*:\s*routeSessionId\s*\}\s*\}\}$/)
  const bind = new Function('routeSessionId', 'return (' + run.slice(2, -2) + ')')
  const { enter, tick } = scene(t)
  const first = bind('11')
  assert.deepEqual(first, { sessionId: '11' })
  const b = enter(first.sessionId, false)
  b.c.go()
  tick(1)
  b.c.properties.run = bind('12')
  assert.deepEqual(b.c.properties.run, { sessionId: '12' })
  const key = Object.keys(def.observers).find(k => k.split(',').some(p => p.trim() === 'run.sessionId'))
  assert.ok(key)
  def.observers[key].call(b.c)
  b.c.go()
  tick(9)
  assert.deepEqual(b.events, [])
  tick(1)
  assert.deepEqual(b.events, ['next'])
  b.leave()
})

let epoch = 0
function scene(t) {
  epoch += 10000 // 各用例之间也让上一次重铺缓存过期
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch })
  const live = new Set()
  function enter(sessionId, atBottom) {
    const eyes = {}, events = []
    const c = Object.assign({}, def.methods, {
      data: { m: null, on: true },
      properties: { show: true, reduced: true, look: 'stardust', run: { sessionId },
        data: { way: { kind: 'next', k: '第二章', title: '合成章节' } } },
      setData(d, cb) { Object.assign(this.data, d); if (cb) cb() },
      fireFeel() {},
      fireAct(type) { if (type === 'next') events.push(type) },
      createIntersectionObserver() {
        return { relativeToViewport() { return this },
          observe(s, f) { eyes[s] = f; live.add(this) },
          disconnect() { live.delete(this) } }
      },
      createSelectorQuery() {
        let sel, send
        return { select(s) { sel = s; return this }, fields(o, f) { send = f; return this },
          exec() {
            if (sel === '.sd__end') send({ top: atBottom ? 700 : 1100 })
            else setTimeout(() => send(null), 10)
          } }
      },
    })
    def.lifetimes.created.call(c)
    def.lifetimes.ready.call(c)
    assert.equal(live.size, 2)
    return { c, events, eyes, see: v => eyes['.sd__end']({ intersectionRatio: v }),
      leave() { def.lifetimes.detached.call(c); assert.equal(live.size, 0) } }
  }
  // 先停稳，再等章名的位置回话。
  return { enter, tick: ms => t.mock.timers.tick(ms), settle() { t.mock.timers.tick(200); t.mock.timers.tick(100) }, live }
}

for (const [label, from, to, delay, reuse] of [
  ['换局', '11', '12', 250, false],
  ['换局', '11', '12', 2999, false],
  ['换局', '11', '12', 4000, false],
  ['同局重铺', '11', '11', 250, true],
  ['同局重铺', '11', '11', 2999, true],
  ['同局过期', '11', '11', 4000, false],
  ['无局号', '', '', 250, false],
  ['局号丢失', '11', undefined, 250, false],
  ['局号刚到', null, '12', 250, false],
]) test(label + '，同章 ' + delay + 'ms 后重进', t => {
  const { enter, tick, settle } = scene(t)
  const a = enter(from, false)
  a.see(1)
  a.leave()
  tick(delay)
  const b = enter(to, true)
  b.see(1)
  settle()
  assert.deepEqual(a.events, [])
  assert.deepEqual(b.events, reuse ? ['next'] : [])
  if (!reuse) {
    b.see(0)
    b.see(1)
    settle()
    assert.deepEqual(b.events, ['next'])
  }
  b.leave()
})

test('同一实例换局，旧观察器、停稳定时器和旧章名测量均不能推进新局', t => {
  const { enter, settle, live } = scene(t)
  const b = enter('11', false)
  const old = b.eyes['.sd__end']
  b.see(1)
  b.c.go()
  b.c.properties.run = { sessionId: '12' }
  const key = Object.keys(def.observers).find(k => k.includes('run.sessionId'))
  def.observers[key].call(b.c)
  assert.equal(live.size, 2)
  old({ intersectionRatio: 1 })
  settle()
  assert.deepEqual(b.events, [])
  b.see(1)
  settle()
  assert.deepEqual(b.events, ['next'])
  b.leave()
})
