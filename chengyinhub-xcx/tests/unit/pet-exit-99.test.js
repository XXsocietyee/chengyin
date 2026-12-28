'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host.js')
const { createThings } = require('../../pages/playrun/components/run-ground/things.js')
const { createClock } = require('../../pages/playrun/components/run-pet-mode/clock.js')
const { createDie } = require('../../pages/playrun/components/run-pet-mode/die.js')
const fake = require('../../pages/playrun/components/run-die/test/fake.js')
const root = path.resolve(__dirname, '../..')
const dir = 'pages/playrun/components/'

function setup(t, inspect) {
  const env = createEnv({ root, net: () => ({ ms: 60000 }) })
  env.require(path.join(root, 'pages/playrun/core/sound.js')).play = () => {}
  if (inspect) inspect(env)
  const i = env.make(dir + 'run-pet-mode/index', {
    show: true, look: 'stardust', data: { inStory: true, leg: { stop: 1, m: 100, m0: 100 } }
  })
  t.after(() => i.destroy())
  return { env, i, p: i.self }
}

test('宠物页反复开关：取消道具预读和贴图，收回自有画布，旧回调不写入新一轮', async t => {
  const { env, i, p } = setup(t)
  let previous
  for (let j = 0; j < 10; j++) {
    i.props({ show: true })
    await env.clock.wait(200)
    const g = p.selectComponent('#pet'), canvas = g._cv
    assert.notEqual(canvas, previous)
    assert.ok(canvas.width > 1 && canvas.height > 1 && canvas.ops > 0)
    const before = new Set(env.images)
    assert.equal(p.ready(['1', '2']), false)
    const stamp = p.sp.stamp('3', false, 1, 3)
    p.blank()
    const owned = [...env.images].filter(im => !before.has(im))
    assert.equal(owned.length, 3)
    const callbacks = owned.map(im => im.onload)
    i.props({ show: false })
    assert.equal(owned.filter(im => im.src).length, 0)
    for (const c of [stamp, canvas]) assert.deepEqual([c.width, c.height], [1, 1])
    assert.equal(env.clock.count('raf'), 0)
    assert.ok(!g._canvasNode && !p.rc && !p.dot1 && !p.sp && !p.w3 && !p.rd)
    callbacks.forEach(fn => fn())
    previous = canvas
  }
  assert.equal(env.errors.length, 0)
})

test('地面：切后台保留画面，取消后迟到的一帧不续排，返回只跑一条循环', async t => {
  const { env, i, p } = setup(t)
  await env.clock.wait(200)
  const g = p.selectComponent('#pet'), c = g._cv, size = [c.width, c.height]
  const old = env.clock.q.get(g._raf).fn
  i.page('hide')
  old()
  assert.equal(env.clock.count('raf'), 0)
  assert.deepEqual([c.width, c.height], size)
  i.page('show')
  old()
  assert.equal(env.clock.count('raf'), 1)
  await env.clock.wait(50)
  const late = env.clock.q.get(g._raf).fn
  i.destroy()
  late()
  assert.equal(env.clock.count('raf'), 0)
  assert.equal(env.errors.length, 0)
})

test('地面道具：退出后迟到的失败不再重试，不缩外借图片', () => {
  const image = {}, borrowed = { width: 80, height: 60 }
  const things = createThings(() => image)
  things.set([{ img: borrowed }, { src: '1' }])
  const fail = image.onerror
  things.clear()
  fail()
  assert.equal(image.src, '')
  assert.deepEqual(borrowed, { width: 80, height: 60 })
})

test('宠物钟：已取消的周期回调在暂停或恢复后都不再重排', () => {
  const jobs = new Map()
  let id = 0, calls = 0
  const k = createClock({ now: () => 1, set(fn) { jobs.set(++id, fn); return id }, clear(n) { jobs.delete(n) } })
  k.every(16, () => calls++)
  const old = jobs.get(id)
  k.pause()
  old()
  assert.equal(jobs.size, 0)
  k.resume()
  old()
  assert.equal(calls, 0)
  assert.equal(jobs.size, 1)
  k.clear()
  assert.equal(jobs.size, 0)
})

test('宠物骰子：暂停后再显示，销毁后迟到的帧不能重新占用画布或显卡资源', () => {
  const canvas = fake.canvas(), frames = new Map(), pads = []
  let id = 0
  const clock = { now: () => 1, raf(fn) { frames.set(++id, fn); return id }, caf(n) { frames.delete(n) } }
  const die = createDie({ canvas, W: 390, H: 844, dpr: 3, hor: 300, look: 'paper', clock,
    canvas2d(width, height) {
      const c = { width, height, getContext: () => null }
      pads.push(c)
      return c
    }
  })
  assert.ok(die.put({ n: 1, x: 0, d: 20, r: 2 }))
  assert.ok(canvas.live.Texture && canvas.live.Buffer && canvas.live.Program)
  const old = frames.get(id)
  die.stop()
  old()
  assert.equal(frames.size, 0)
  die.start()
  old()
  assert.equal(frames.size, 1)
  const late = frames.get(id)
  die.free()
  die.free()
  late()
  assert.equal(frames.size, 0)
  assert.equal(die.up, false)
  assert.equal(die.scene.gl, null)
  assert.ok(Object.values(canvas.live).every(n => !n))
  for (const c of [canvas, ...pads]) assert.deepEqual([c.width, c.height], [1, 1])
})

test('后台重新打开时不启动时钟和地面，前台恢复仍尊重遮挡', async t => {
  const { env, i, p } = setup(t)
  await env.clock.wait(100)
  i.page('hide')
  i.props({ show: false })
  i.props({ show: true })
  await env.clock.wait(100)
  assert.equal(p.k.paused, true)
  assert.equal(env.clock.count('raf'), 0)
  i.page('show')
  await env.clock.wait(100)
  assert.equal(p.k.paused, false)
  assert.equal(env.clock.count('raf'), 1)
  p.freeze(true)
  i.page('hide')
  i.page('show')
  assert.equal(p.k.paused, true)
  assert.equal(env.clock.count('raf'), 0)
  p.freeze(false)
  assert.equal(env.clock.count('raf'), 1)
})

test('地面退出同时断开离屏画布和画笔', async t => {
  let pad
  const { env, i } = setup(t, host => {
    const painter = host.require(path.join(root, dir + 'run-pet/painter.js'))
    const ready = painter.ready
    painter.ready = (o, h) => { pad = o; return ready(o, h) }
  })
  await env.clock.wait(300)
  const c = pad.c
  assert.ok(pad.x && c.width > 1)
  i.destroy()
  assert.deepEqual([c.width, c.height], [1, 1])
  assert.ok(!pad.c && !pad.x)
})

test('同一玩法重进时旧骰子节点迟到，不接管新一轮也不缩旧节点', async t => {
  const { env, p } = setup(t)
  await env.clock.wait(200)
  const queries = [], c = fake.canvas()
  c.width = 240
  p.createSelectorQuery = () => ({
    select() { return this }, fields() { return this }, exec(fn) { queries.push(fn) }
  })
  const setData = p.setData
  p.setData = (patch, cb) => { Object.assign(p.data, patch); if (cb) cb() }
  p.gs = { id: 'd20' }
  p.dieIn()
  p.dieIn()
  assert.equal(queries.length, 2)
  queries[0]([{ node: c }])
  await Promise.resolve()
  assert.ok(!p.dz && !p._canvasNode)
  assert.equal(c.width, 240)
  p.dieOff()
  p.gs = null
  p.setData = setData
})
