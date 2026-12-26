'use strict'
// 同一个进程反复开关 30 次（真机上是连开几十次题、换十来个玩家）：账上还剩多少、还有几个定时没放、拆掉的组件还有几个被人拿着。
// 只量得到账本记的这些（画布、图、WebGL、监听、定时、脚本里的对象）；原生堆和显存要在真机上量。
const test = require('node:test'), assert = require('node:assert/strict'), v8 = require('node:v8'), vm = require('node:vm')
const { createBook } = require('./book.js'), { phone, mount, quiz, PARTS, NAME, ms } = require('./parts.js'), { rest } = require('./allow.js')
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc')
const TIMES = 30

/** 装好假微信后，给还没到点的 setTimeout 记个数 */
function timers() {
  const set = global.setTimeout, clear = global.clearTimeout, live = new Set()
  global.setTimeout = (f, d, ...a) => { const id = set((...x) => { live.delete(id); f(...x) }, d, ...a); live.add(id); return id }
  global.clearTimeout = (id) => { live.delete(id); clear(id) }
  return { live, back() { global.setTimeout = set; global.clearTimeout = clear } }
}
async function thirty(t, once) {
  const book = createBook(); phone(book)
  const clock = timers(), refs = [], sizes = []
  for (let i = 0; i < TIMES; i += 1) { await once(book, i, (c) => refs.push(new WeakRef(c))); sizes.push(rest(book.left()).length) }
  await ms(4000); clock.back()
  for (let i = 0; i < 5; i += 1) { await ms(20); gc() }
  const held = refs.filter((r) => r.deref()).length
  t.diagnostic(`开关 ${TIMES} 次：账上剩 ${rest(book.left()).length} 样（第 1 次后 ${sizes[0]}），没到点的定时 ${clock.live.size}，还被拿着的组件 ${held}/${refs.length}`)
  assert.deepEqual(rest(book.left()), [])
  assert.deepEqual([...new Set(book.used)], [], '还掉的又拿来画了')
  assert.equal(clock.live.size, 0, '定时没放')
  return { held, of: refs.length }
}

for (const name of Object.keys(PARTS)) test(`${name} 开关 ${TIMES} 次`, async (t) => {
  const { held, of } = await thirty(t, async (book, i, keep) => {
    const q = PARTS[name]('stardust'), c = mount(book, q.file, q.props); keep(c)
    const busy = q.do ? q.do(c) : null; await ms([0, 90, 600][i % 3]); c.gone(); await busy; await ms(300)
  })
  if (of) assert.ok(held <= 2, `拆掉的组件还被拿着 ${held} 个`)
})
for (const kind of Object.keys(NAME)) test(`星尘 题 ${kind} 开关 ${TIMES} 次`, async (t) => {
  const { held, of } = await thirty(t, (book, i, keep) => quiz(book, 'stardust', kind, [0, 600, 2600][i % 3], 0, keep))
  assert.ok(held <= 2, `拆掉的组件还被拿着 ${held} 个`)
})
