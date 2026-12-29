'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const world = require('../../../pages/play/utils/proto-world.js')
const { createLook } = require('../../../pages/playrun/story/look.js')
const { build } = require('../../../pages/playrun/components/story-air/model.js')
const { createBook } = require('./book.js')

function visits(t) {
  const old = global.wx, book = createBook(), canvases = [], files = new Set(), saves = []
  const size = { windowWidth: 390, windowHeight: 844 }
  const pending = { replies: [] }
  let count = 0
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => { global.wx = old })
  global.wx = {
    getWindowInfo: () => size,
    getFileSystemManager: () => ({ access(o) { files.has(o.path) ? o.success() : o.fail() } }),
    createOffscreenCanvas(o) {
      const c = book.canvas(o)
      canvases.push(c)
      return c
    },
    canvasToTempFilePath(o) {
      const path = 'wxfile://tmp/weather-' + ++count
      files.add(path)
      saves.push([o.canvas.width, o.canvas.height])
      if (count === pending.at) pending.replies.push(() => o.success({ tempFilePath: path }))
      else o.success({ tempFilePath: path })
    },
  }
  async function enter(style, kind, { late, seed = 1, extra, top = 150 } = {}) {
    const look = { style, palette: 'DEFAULT', dice: true, seed, extra }
    const dice = { on: true, look: style.toLowerCase(), scene: 'story' }
    const page = {
      data: { chapterFull: true, dice }, _sky: true, _look: look, _lookKey: JSON.stringify(look),
      _chapterWeather: () => kind, _skyBind() {}, selectComponent: () => null,
      _diceSet(p) { Object.assign(dice, p) },
      setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
      createSelectorQuery() {
        return { select() { return this }, boundingClientRect() { return this },
          exec(cb) { cb(late ? [] : [{ top: 0, height: size.windowHeight }, { width: 90, height: 40, bottom: top - 3 }]) } }
      },
    }
    const story = createLook({ world, page })
    story.laid()
    for (let i = 0; i < 45; i++) {
      t.mock.timers.tick(50)
      await new Promise(resolve => setImmediate(resolve))
    }
    story.free()
    for (const c of canvases) assert.deepEqual([c.width, c.height], [0, 0])
    assert.deepEqual(book.used, [])
    return dice.air
  }
  return { enter, size, canvases, files, saves, pending }
}

for (const [style, kind, n] of [['SURVIVAL', 'storm', 4], ['SURVIVAL', 'fog', 2], ['STARDUST', 'storm', 3]]) {
  test(style + ' ' + kind + ' 正文连续进出九次，整层图路径复用，量框未回也能存', async t => {
    const { enter, canvases, saves } = visits(t)
    const first = await enter(style, kind, { late: true })
    const css = air => build(air, '').list.map(item => item.css)
    assert.equal(css(first).filter(s => s.includes('wxfile://')).length, n)
    const before = [canvases.length, saves.length]
    for (let i = 1; i < 9; i++) {
      const next = await enter(style, kind, { late: true })
      assert.deepEqual(css(next), css(first))
      assert.deepEqual([canvases.length, saves.length], before)
    }
  })
}

test('同色同尺寸只复用有效的星图，外观附加信息不参与校验，换种子、尺寸或丢图重烘', async t => {
  const { enter, size, files } = visits(t)
  const stars = async opts => (await enter('STARDUST', 'storm', { seed: 3, ...opts })).stars
  const first = await stars({ extra: 'wxfile://tmp/unrelated' })
  assert.deepEqual(await stars({ extra: 'another' }), first)
  files.delete(first[0])
  const second = await stars()
  assert.notDeepEqual(second, first)
  size.windowHeight++
  const third = await stars()
  assert.notDeepEqual(third, second)
  assert.notDeepEqual(await stars({ seed: 2 }), third)
})

test('首帧量到顶边，正文只导出实际铺的雷雨图，重进复用，换天气重画', async t => {
  const { enter, saves } = visits(t)
  const first = await enter('SURVIVAL', 'storm', { seed: 4 })
  assert.ok(first.far.u && first.near.u && first.flash.u)
  assert.equal(saves.length, 5) // 静底、天、远云、近云、闪电
  assert.deepEqual(await enter('SURVIVAL', 'storm', { seed: 4 }), first)
  assert.equal(saves.length, 5)
  const moved = await enter('SURVIVAL', 'storm', { seed: 4, top: 195 })
  assert.deepEqual([moved.bg, moved.far.u, moved.near.u], [first.bg, first.far.u, first.near.u])
  assert.equal(saves.length, 6)
  assert.notEqual(moved.flash.u, first.flash.u, '闪电亮度受顶边高度影响')
  assert.ok((await enter('SURVIVAL', 'fog')).haze.u)
})

test('近云导出中离场，所有画布立即归零，迟到的回执不能缓存半套图', async t => {
  const { enter, pending, canvases } = visits(t)
  pending.at = 4
  assert.equal(await enter('SURVIVAL', 'storm', { seed: 9 }), undefined)
  assert.equal(pending.replies.length, 1)
  pending.replies[0]()
  await new Promise(resolve => setImmediate(resolve))
  for (const c of canvases) assert.deepEqual([c.width, c.height], [0, 0])
  assert.ok((await enter('SURVIVAL', 'storm', { seed: 9 })).flash.u)
})
