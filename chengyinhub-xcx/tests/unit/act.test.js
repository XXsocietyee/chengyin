'use strict'
// utils/act.js：按下去就有反应，等的时候有样子。钟是假的，一秒都不真等
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const act = require('../../utils/act.js')
const motion = require('../../utils/motion.js')
const { createHaptic } = require('../../pages/playrun/core/haptic.js')

const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve() }

function boot(t, reduced) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 })
  motion.haptic.at = 0
  const buzz = []
  const old = global.wx
  global.wx = { vibrateShort: (o) => { buzz.push(o.type) }, getStorageSync: (k) => (k === 'play_reduced_motion' ? !!reduced : '') }
  t.after(() => { global.wx = old })
  const page = {
    data: {}, writes: [], me: 'a1',
    _actWho() { return this.me },
    setData(p) {
      this.writes.push(p)
      Object.keys(p).forEach((k) => { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }) })
    },
  }
  const calls = []
  const send = (key) => () => new Promise((ok, no) => calls.push({ key, ok, no }))
  return { page, buzz, calls, send, on: (k) => (page.data.act || {})[k] || '', go: async (ms) => { t.mock.timers.tick(ms); await flush() } }
}

test('按下那一刻：先震、先动、请求同时出去；0.59 秒没样子，0.61 秒转圈，8 秒换成再试一次', async (t) => {
  const { page, buzz, send, on, go, calls } = boot(t)
  const seen = []
  assert.equal(act.run(page, 'send', { early: () => seen.push('early', buzz.length, calls.length), send: send('k'), done: () => seen.push('done'), fail: () => seen.push('fail') }), true)
  assert.deepEqual(seen, ['early', 1, 0])
  assert.equal(calls.length, 1)
  await go(590); assert.equal(on('send'), '')
  await go(20); assert.equal(on('send'), 'wait')
  await go(7380); assert.equal(on('send'), 'wait') // 7.99 秒
  await go(10); assert.equal(on('send'), 'again')
  assert.deepEqual(seen, ['early', 1, 0, 'fail'])
  assert.equal(calls.length, 1, '没说能再发的，不自己再发')
})

test('回得快：一次样子都不换；结果原样交给 done', async (t) => {
  const { page, send, go, calls } = boot(t)
  let got
  act.run(page, 'send', { send: send(), done: (r) => { got = r } })
  await go(300)
  calls[0].ok({ code: 500, msg: '答错了' }); await go(0)
  await go(10000)
  assert.deepEqual(got, { code: 500, msg: '答错了' }) // 服务器说不行也是结果，不当成没成
  assert.deepEqual(page.writes, [])
})

test('等着的时候连点五下：只发一次，每下都回 false、震一下、晃一下，晃完收住', async (t) => {
  const { page, buzz, send, on, go, calls } = boot(t)
  let early = 0
  const o = { early: () => { early += 1 }, send: send(), done() {} }
  act.run(page, 'send', o)
  await go(700)
  for (let i = 0; i < 5; i += 1) { assert.equal(act.run(page, 'send', o), false); assert.equal(on('sendNo'), 'no'); await go(100) }
  assert.equal(calls.length, 1)
  assert.equal(early, 1)
  assert.equal(buzz.length, 6)
  await go(300); assert.equal(on('sendNo'), '')
  assert.equal(on('send'), 'wait')
})

test('again: true：没成自己再发一次，只一次，键一样；再不成才换成再试一次', async (t) => {
  const { page, send, on, go, calls } = boot(t)
  let lost = 0
  act.run(page, 'send', { again: true, send: send('key-1'), done() {}, fail: () => { lost += 1 } })
  calls[0].no(new Error('断了')); await go(0)
  assert.equal(on('send'), '')
  await go(600)
  assert.deepEqual(calls.map((c) => c.key), ['key-1', 'key-1'])
  assert.equal(on('send'), 'wait')
  calls[1].ok({ netFail: true }); await go(0)
  assert.equal(on('send'), 'again')
  await go(20000)
  assert.equal(calls.length, 2)
  assert.equal(lost, 1)
})

test('没有 again 的：一失败就换成再试一次；玩家点了才再发，马上转圈', async (t) => {
  const { page, send, on, go, calls } = boot(t)
  let done = 0
  const o = { send: send(), done: () => { done += 1 } }
  act.run(page, 'send', o)
  calls[0].ok({ httpFail: true, code: 520 }); await go(0)
  assert.equal(on('send'), 'again')
  await go(9000); assert.equal(calls.length, 1)
  assert.equal(act.run(page, 'send', o), true)
  assert.equal(on('send'), 'wait')
  calls[1].ok({ code: 200 }); await go(0)
  assert.equal(on('send'), '')
  assert.equal(done, 1)
})

test('send 当场抛错也算没成，不掀翻页面', async (t) => {
  const { page, on, go } = boot(t)
  act.run(page, 'send', { send() { throw new Error('x') } })
  await go(0); assert.equal(on('send'), 'again')
})

test('8 秒以后才回来：玩家还没再点，照样听服务器的；已经再点了，听后一次的', async (t) => {
  const { page, send, on, go, calls } = boot(t)
  const got = []
  const o = { send: send(), done: (r) => got.push(r.n) }
  act.run(page, 'send', o)
  await go(9000); assert.equal(on('send'), 'again')
  calls[0].ok({ n: 1 }); await go(0)
  assert.deepEqual(got, [1]); assert.equal(on('send'), '')
  act.run(page, 'send', o); await go(9000); act.run(page, 'send', o)
  calls[1].ok({ n: 2 }); await go(0); assert.deepEqual(got, [1])
  calls[2].ok({ n: 3 }); await go(0); assert.deepEqual(got, [1, 3])
})

test('离开以后：晚回来的不回写，钟也停了', async (t) => {
  const { page, send, go, calls } = boot(t)
  const got = []
  act.run(page, 'a', { send: send(), done: () => got.push('a'), fail: () => got.push('a!') })
  act.run(page, 'b', { again: true, send: send(), done: () => got.push('b'), fail: () => got.push('b!') })
  calls[1].no(new Error('断了')); await go(0)
  act.drop(page)
  const n = page.writes.length
  calls[0].ok({}); await go(20000)
  assert.deepEqual(got, [])
  assert.equal(page.writes.length, n)
  assert.equal(calls.length, 2)
})

test('换账号、换一局以后：晚回来的丢掉，按钮回到平时，新的一局马上能点', async (t) => {
  const { page, send, on, go, calls } = boot(t)
  const got = []
  const o = { send: send(), done: (r) => got.push(r.n) }
  act.run(page, 'send', o)
  await go(700); assert.equal(on('send'), 'wait')
  page.me = 'a2'
  assert.equal(act.run(page, 'send', o), true)
  calls[0].ok({ n: 1 }); await go(0); assert.deepEqual(got, [])
  calls[1].ok({ n: 2 }); await go(0); assert.deepEqual(got, [2])
  act.run(page, 'send', o); await go(700)
  page.me = 'a3'
  await go(8000); assert.equal(on('send'), '')
  calls[2].ok({ n: 3 }); await go(0); assert.deepEqual(got, [2])
})

test('press：60 毫秒里只震一次；减弱动态不震；掷骰那张表刚震过也不叠', async (t) => {
  const { buzz, go } = boot(t)
  assert.equal(act.press(), true)
  await go(59); assert.equal(act.press(), false)
  await go(1); assert.equal(act.press(), true)
  assert.equal(buzz.length, 2)
  await go(100)
  createHaptic({ wx: global.wx }).play('press')
  assert.equal(act.press(), false)
  assert.equal(buzz.length, 3)
})

test('减弱动态：一下不震，等的样子照样有', async (t) => {
  const { page, buzz, send, on, go } = boot(t, true)
  act.run(page, 'send', { send: send() })
  act.run(page, 'send', { send: send() })
  await go(610)
  assert.deepEqual(buzz, [])
  assert.equal(on('send'), 'wait')
})

test('cy-btn：转圈和再试一次都不改大小；减弱动态不晃、转圈停着但还在', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'components/cy/btn', f), 'utf8')
  const wxml = read('index.wxml'), css = read('index.wxss')
  assert.match(wxml, /act === 'wait' && !loading/)
  assert.match(wxml, /class="btn__again"[^>]*>再试一次</)
  assert.ok(!/__onTap[\s\S]{0,200}data\.act/.test(read('index.js')), '等着时的点击要送出去，由 run 晃一下')
  const rule = (s) => css.slice(css.indexOf(s + ' {')).split('}')[0]
  // 字和圈之间的空、左边距、圈宽、右边距，加起来是零
  const px = (s) => ({ '1': 8, '1-5': 12, '3-5': 28 })[s]
  const by = rule('.btn__spinner--by')
  const left = /margin-left: calc\(var\(--cy-space-([\d-]+)\) - var\(--cy-space-([\d-]+)\)\)/.exec(by)
  const right = /margin-right: calc\(0rpx - var\(--cy-space-([\d-]+)\) - var\(--cy-space-([\d-]+)\)\)/.exec(by)
  assert.equal(px('1-5') + px(left[1]) - px(left[2]) + px('3-5') - px(right[1]) - px(right[2]), 0)
  assert.match(by, /box-sizing: border-box/)
  assert.match(rule('.btn__again'), /position: absolute/)
  assert.match(rule('.btn--again .btn__label'), /opacity: 0/)
  assert.match(css, /\.btn--reduced-motion\.btn--nudge \{ transform: none; \}/)
})
