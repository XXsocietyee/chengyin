'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const vm = require('node:vm')
const run = require('../../subpackagePass/enter/run.js')
const star = run.kit('STARDUST')
const dice = require('../../pages/play/utils/dice-run.js')
const order = require('../../pages/play/utils/play-order.js')
const { createRunApi } = require('../../pages/playrun/core/run-api.js')

const view = fs.readFileSync(require.resolve('../../pages/play/utils/entry-wait.wxml'), 'utf8')
const visible = new vm.Script(view.match(/wx:if="{{([^}]+)}}"/)[1])
const first = () => ({
  carol: false, isPreview: false, isMock: false, emptyTip: '', showFinish: false, netOff: false,
  leavePop: {}, cast: { start: {}, bill: {} }, storyIntro: {}, chapterGate: {}, chapterParas: [],
  loading: true, order: '', enterIn: { on: true }, dice: { on: false }
})
const shows = data => !!visible.runInNewContext(data)

test('交接首帧复用等待点，减动静止，不拦点击', () => {
  assert.ok(shows(first()))
  assert.match(view, /lg-wait {{reducedMotion \? 'chhold--still' : ''}}/)
  assert.equal(view.match(/class="lg-wait__d"/g).length, 3)
  assert.match(view, /pointer-events:none/)
  assert.match(view, /aria-role="status"/)
  assert.doesNotMatch(view, /bind|catch|button|canvas/)
  const css = fs.readFileSync(require.resolve('../../pages/play/index.wxss'), 'utf8')
  assert.match(css, /\.chhold--still \.lg-wait__d\s*{\s*animation:none/)
  assert.match(css, /\.lg-wait__d\s*{[^}]*animation:cy-fade-in/)
})

test('交接和骰子未出时等，既有进度、错误、重试、角色、首字和其他步骤不叠加', () => {
  const boot = { on: true, scene: 'boot' }
  assert.ok(shows({ ...first(), order: 'dice', enterIn: {}, dice: boot }))
  for (const patch of [
    { enterIn: {} }, { enterIn: { on: true, short: true } }, { enterIn: { on: true, again: true } },
    { carol: true }, { isPreview: true }, { isMock: true }, { netOff: true }, { showFinish: true },
    { emptyTip: true }, { leavePop: { show: true } }, { cast: { start: { show: true } } },
    { chapterParas: [{}] }, { chapterGate: { show: true } }, { storyIntro: { show: true } },
    ...['fly', 'gate', 'read'].map(order => ({ order })),
    ...['lost', 'plain', 'note', 'fall'].map(k => ({ order: 'dice', dice: { ...boot, [k]: true } })),
    ...['open', 'points', 'story', 'passport'].map(scene => ({ order: 'dice', dice: { on: true, scene } }))
  ]) assert.equal(shows({ ...first(), ...patch }), false, JSON.stringify(patch))
})

// 只替换画图和平台。用真实进场时钟、落地门、预读复用和开局请求。分包已热，每帧 20ms。
function game(t, raf) {
  const file = require.resolve('../../subpackagePass/enter/game.js')
  const m = new Module(file)
  m.filename = file
  const canvas = { requestAnimationFrame: raf, getContext: () => ({ isContextLost: () => false }) }
  const keep = global.wx
  t.after(() => { global.wx = keep })
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createSelectorQuery: () => ({
      in() { return this }, select() { return this }, fields() { return this },
      exec(fn) { fn([{ node: canvas }]) }
    })
  }
  const graphics = {
    './stuff.js': { stuff: () => ({ buddy: {} }) },
    './land.js': { create: () => ({ off() {} }) }
  }
  const real = m.require.bind(m)
  m.require = k => graphics[k] || real(k)
  t.mock.method(star, 'back', () => ({ draw() {}, wait() {}, off() {} }))
  m._compile(fs.readFileSync(file, 'utf8'), file)
  return m.exports
}

test('后半段第一帧一直没回话：交接图盖到可以落地，迟到的帧不能重新挂住', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const frames = [], enter = game(t, f => frames.push(f)), data = first()
  let landed = 0
  const page = {
    data, selectComponent: () => null,
    setData(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith('enterIn.')) data.enterIn[k.slice(8)] = v
        else data[k] = v
      }
    }
  }
  data.order = 'enter'
  enter.create(page, { note: { look: 'STARDUST', pic: 'sample' }, done() { landed++; data.order = 'read'; data.chapterParas = [{}] } })
  await new Promise(setImmediate)
  assert.ok(frames.length)
  t.mock.timers.tick(5000)
  assert.ok(shows(data))
  data.loading = false
  for (let i = 0; i < 100; i++) t.mock.timers.tick(50)
  assert.equal(landed, 1)
  assert.equal(data.enterIn.on, false)
  frames.forEach(f => f())
  assert.equal(landed, 1)
  assert.equal(shows(data), false)
})

for (const retry of ['', 'nodes', 'state']) test('星尘首进每次 300ms，' + (retry ? retry + ' 断一次再读' : '一次成功'), async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const raf = fn => setTimeout(fn, 20)
  const enter = game(t, raf)
  const calls = [], times = {}, data = first()
  let failed = false
  const reply = (url, method) => new Promise(resolve => {
    const op = url.split('/').pop()
    calls.push([op, method, Date.now()])
    setTimeout(() => {
      if (op === retry && !failed) { failed = true; resolve({ netFail: true }); return }
      times[op] = Date.now()
      resolve({ code: 200, data: { enabled: true, phase: { state: 'START', start: 'POINTS', points: 'PLAY' }[op] } })
    }, 300)
  })
  // 模拟节点回包边界，分包就绪；游戏页负责失败后何时再读。
  function load() {
    data.loading = true
    data.emptyTip = ''
    reply('/api/play/nodes', 'GET').then(res => {
      data.loading = false
      if (res.netFail) { data.emptyKind = 'error'; data.emptyTip = true; return }
      data.dice = { on: true, ready: true, scene: 'boot', pet: 1 }
      page._diceEarly()
      page._orderFrom('enter')
      assert.ok(shows(data))
    })
  }
  const page = {
    ...dice.methods(reply, {}), ...order.methods, data, _enterOn: true,
    _diceSoonOf: () => null, reloadPlay: load,
    setData(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith('enterIn.')) data.enterIn[k.slice(8)] = v
        else data[k] = v
      }
      if (patch.enterIn && !patch.enterIn.on) {
        times.off = Date.now()
        // 只量串行请求。玩家动作、飞越、章节门均立即完成，不计入设备耗时。
        api.start(data.dice.pet).then(r => {
          assert.equal(r.run.phase, 'POINTS')
          return api.points({ hp: 1, sta: 1, luck: 1 })
        }).then(r => {
          assert.equal(r.run.phase, 'PLAY')
          page._orderDone('dice')
          assert.equal(data.order, 'fly')
          page._orderDone('fly')
        })
      }
    },
    selectComponent: () => ({ selectComponent: () => ({ geo: () => true }) }),
    _orderFly: () => true, _briefOut: done => done(),
    openChapterFull() {
      data.chapterGate = { show: true }
      data.chapterParas = [{}]
      this._orderLand()
      times.read = Date.now()
    },
    _diceOpen() {
      times.land = Date.now()
      api.state(data.dice.pet).then(() => { data.dice.scene = 'open' })
      return true
    }
  }
  data.topicId = 1
  const api = createRunApi({ send: page._diceSend.bind(page), topicId: data.topicId })
  run.play({
    kit: star, half: { draw() {} }, side: 'front', raf, now: Date.now, ready: () => true,
    onEnd(how) {
      assert.equal(how, 'turn')
      times.turn = Date.now()
      enter.create(page, { note: { look: 'STARDUST' }, done() { page._enterOn = false; page._orderDone('enter') } })
      load()
    }
  })
  for (let ms = 0; ms < 7600; ms += 20) {
    t.mock.timers.tick(20)
    await new Promise(resolve => setImmediate(resolve))
  }
  t.diagnostic(JSON.stringify({ times, calls }))
  const nodes = retry === 'nodes' ? 5020 : 3700
  const state = nodes + 300 + (retry === 'state' ? 1300 : 0)
  // 20ms 一帧，稳定后第 1320ms 放行，余下 150ms 的最后一帧向上取整。
  const off = state + 1480
  assert.deepEqual(times, { turn: 3400, nodes, state, land: state + 20, off, start: off + 300, points: off + 600, read: off + 600 })
  assert.deepEqual(calls, [
    ['nodes', 'GET', 3400], ...(retry === 'nodes' ? [['nodes', 'GET', 4720]] : []),
    ['state', 'GET', nodes], ...(retry === 'state' ? [['state', 'GET', 5000]] : []),
    ['start', 'POST', off], ['points', 'POST', off + 300]
  ])
  assert.equal(data.order, 'read')
  assert.equal(shows(data), false)
})
