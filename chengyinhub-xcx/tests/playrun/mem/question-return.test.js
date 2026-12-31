'use strict'
// 同一页反复进退，不走 onUnload。模拟驱动有时拿到 WebGL 但编不过片元着色器。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const wall = { now: Date.now, wait: setTimeout }
const { open, X, sleep } = require('../story-gate/kit.js')
const { component } = require('../story-page/mount.js')
const { createBook } = require('./book.js')
const { watch } = require('./nodes.js')
const { phone, quiz } = require('./parts.js')
const read = file => fs.readFileSync(X + '/pages/' + file + '.wxml', 'utf8')
const go = read('play/dice-card').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const back = read('playrun/components/q-shell/index').match(/class="qs__back"[^>]*bindtap="(\w+)"/)[1]
const screen = {
  getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, pixelRatio: 3, statusBarHeight: 47, safeArea: { top: 47, bottom: 810 } }),
  getDeviceInfo: () => ({ platform: 'android', memorySize: 8192 }),
}

function trace(book) {
  const make = book.canvas
  const count = { contexts: 0, failures: 0, shaders: 0, draws: 0, failAt: 0 }
  book.canvas = (options, name) => {
    const cv = make(options, name), get = cv.getContext
    if (!name?.startsWith('q-') || name === 'q-shell' && options.type !== 'webgl') return cv
    let pen
    cv.getContext = (type, attrs) => {
      if (type === 'webgl' && count.unavailable) return null
      const ctx = get(type, attrs)
      if (!ctx || pen) return pen || ctx
      if (type === 'webgl') count.contexts++
      pen = new Proxy(ctx, { get(target, key) {
        if (key === 'getExtension' && count.noLoss) return () => null
        if (key === 'getShaderParameter') return (...a) => {
          if (!count.failAt || --count.failAt) return target[key](...a)
          count.failures++
          return false
        }
        if (key === 'texImage2D' && count.failTone) return (...a) => {
          if (a.length === 6 && a[5].width === 48 && a[5].height === 48) {
            count.failures++
            throw new Error('模拟明暗采样上传失败')
          }
          return target[key](...a)
        }
        if (key === 'createShader' || key === 'deleteShader') return (...a) => {
          count.shaders += key === 'createShader' ? 1 : -1
          return target[key](...a)
        }
        if (key === 'drawArrays' || key === 'drawImage' || key === 'fillRect' || key === 'fill' || key === 'fillText') return (...a) => {
          count.draws++
          return target[key](...a)
        }
        return target[key]
      } })
      return pen
    }
    return cv
  }
  return count
}

test('同一故事页从站卡开题、返回 30 次，第三次后不再多留资源', async t => {
  const kind = process.env.GL_KIND || 'spell'
  const inject = kind !== 'order' && process.env.GL_FAULT !== '0'
  const opts = { user: 'back' + process.pid, kinds: [kind], look: { style: 'SURVIVAL', palette: 'DEFAULT' }, lookClass: 'look--survival look-dice' }
  const first = await open({ ...opts, wx: x => Object.assign(x, screen) })
  await first.opening()
  await first.ready(1)
  const store = first.kept()
  first.close()
  first.stage.c.gone()

  const old = { setInterval, clearInterval, setTimeout }, now = Date.now, before = component.before
  // 启动夹具快十倍，真画题时改回原速，保留时间连续性。
  const offset = now() - wall.now()
  Date.now = () => wall.now() + offset
  global.setTimeout = wall.wait
  t.after(() => { Date.now = now; Object.assign(global, old); component.before = before })
  const book = createBook(), count = trace(book)
  const w = await open({ ...opts, store, dead: true, wx(x) {
    book.into(x)
    Object.assign(x, screen)
    watch(book)
    const mount = component.before
    component.before = (name, c) => {
      mount(name, c)
      if (name !== 'q-shell') return
      // mount 默认把每个节点都量成整屏，这里是单行题干。
      const query = c.createSelectorQuery
      c.createSelectorQuery = () => {
        const q = query(), select = q.select
        q.select = s => s === '.qs__stem' ? { boundingClientRect(f) { f({ height: c.data.stem.lh }); return q } } : select(s)
        return q
      }
    }
  } })
  const p = w.page, d = p.data, find = p.selectComponent
  global.getCurrentPages = () => [{}, p]
  p.selectComponent = id => {
    const c = find(id)
    if (id === '#diceStage' && c && c.data.modern !== d.modern) c.setData({ modern: d.modern })
    return c
  }
  await w.enter()
  await w.ready(1)
  await w.until(() => w.up().seat, '站卡')
  assert.equal(p._orderFlies(), false)
  assert.ok(!p._flyDrawn && !p._flyLocal, '续玩站卡不预烘路线底图')
  const stage = w.stage.c, samples = []
  for (let i = 1; i <= 30; i++) {
    await w.until(() => w.up().seat, '站卡')
    const card = d.dice.cards[d.dice.seat.id], draws = count.draws
    assert.ok(card.place && !card.done && !card.lead)
    count.failAt = inject && i % 2 === 0 ? 2 : 0
    p[go]({ currentTarget: { dataset: { nodeid: card.id, ch: card.ch } } })
    await w.until(() => w.can() && !w.shell.data.entry && count.draws > draws, '题已画出')
    assert.equal(w.shell.data.kind, kind)
    assert.ok(book.list().some(x => x.what === '画布' && x.by === (kind === 'order' || inject && i % 2 === 0 ? 'q-' + kind : 'q-shell')))
    // 等题内宠物的共用图也热好，避免机器快慢决定哪次才读到第二、三张。
    if (i === 1) await w.until(() => book.list().filter(x => x.what === '图' && x.by.includes('run-pet/pool')).length === 3, '共用宠物图')
    w.shell[back]()
    await w.until(() => !w.shell?.data.on && !w.kit.quiz && w.scene === 'story' && w.up().seat, '回到原站')
    await sleep(100)
    assert.equal(w.stage.c, stage)
    const live = book.list()
    assert.deepEqual(live.filter(x => x.by === 'q-shell').map(x => x.what).sort(), kind === 'order' ? [] : ['WebGL 画笔', '画布'])
    samples.push(live.length)
    if (i === 3 || i % 10 === 0) t.diagnostic(JSON.stringify({ i, kind, live: live.length, ...count }))
  }
  assert.equal(count.contexts, kind === 'order' ? 0 : 1)
  assert.equal(count.failures, inject ? 15 : 0)
  assert.ok(samples.slice(3).every(n => n <= samples[2]), samples.join(','))
  assert.equal(count.shaders, 0)
  assert.deepEqual(book.list().map(x => x.what === '图' && x.by.includes('run-pet/pool') ? '共用图' : x.by).sort(),
    [...(kind === 'order' ? [] : ['q-shell', 'q-shell']), 'run-pet', '共用图', '共用图', '共用图'])
  assert.deepEqual(book.used, [])
  p.onUnload()
  stage.gone()
  assert.ok(!book.list().some(x => x.by === 'q-shell'))
})

async function failed(t, kind, options) {
  const old = { setInterval, clearInterval }, before = component.before
  t.after(() => { Object.assign(global, old); component.before = before })
  const book = createBook(), count = trace(book)
  phone(book)
  Object.assign(count, options)
  await quiz(book, 'paper', kind, 900)
  assert.deepEqual(book.used, [])
  return { book, count }
}

for (const kind of ['spell', 'match', 'image', 'sorting', 'choice', 'story']) {
  test(kind + ' 片元编译失败也归还废弃的画布、上下文和顶点着色器', async t => {
    const { book, count } = await failed(t, kind, { failAt: 2 })
    assert.equal(count.failures, 1)
    assert.deepEqual({ left: book.left(), shaders: count.shaders }, { left: [], shaders: 0 })
  })
}

for (const kind of ['image', 'story']) {
  test(kind + ' 第二个程序编译失败且无丢弃上下文扩展，前一个程序也要显式删除', async t => {
    const { book, count } = await failed(t, kind, { failAt: 4, noLoss: true })
    assert.equal(count.failures, 1)
    assert.deepEqual(book.list().map(x => x.what), ['WebGL 画笔'])
    assert.equal(count.shaders, 0)
  })
}

test('分类拿不到上下文，转二维时原节点也缩回去', async t => {
  const { book, count } = await failed(t, 'sorting', { unavailable: true })
  assert.ok(count.draws > 0)
  assert.deepEqual(book.left(), [])
})

test('选图明暗采样上传失败且无丢弃上下文扩展，归还临时贴图和帧缓冲', async t => {
  const { stage } = require('../../../pages/playrun/components/q-kit/stage.js')
  const { openGl } = require('../../../pages/playrun/components/q-image/engine/draw.js')
  const book = createBook(), count = trace(book)
  const old = global.wx
  t.after(() => { global.wx = old })
  global.wx = { createOffscreenCanvas: options => book.canvas(options) }
  count.noLoss = count.failTone = true
  const canvas = book.canvas({ type: 'webgl', node: 1 }, 'q-image')
  const st = stage(canvas, { type: 'webgl', w: 390, h: 500 })
  const pen = openGl(st, 'paper', 'default', 0, 0, true)
  const pic = st.make2d(160, 120).canvas
  assert.throws(() => pen.pics([pic], [pic]), /明暗采样上传失败/)
  pen.free()
  st.free(true)
  assert.equal(count.failures, 1)
  assert.deepEqual(book.list().map(x => x.what), ['WebGL 画笔'])
})
