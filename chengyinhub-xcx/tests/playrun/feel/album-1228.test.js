'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')

function album(t, reduced = false) {
  const env = createEnv({ root: path.resolve(__dirname, '../../..') })
  env.wx.getStorageSync = key => key === 'play_reduced_motion' && reduced
  const images = [0, 1, 2, 3].map(i => ({ url: String(i), line: '照片' + i }))
  const a = env.make('pages/playkit/components/album-glass/index', { images, cur: 0 })
  t.after(() => a.destroy())
  const frames = []
  // 记录真实交给绘制器的位置，省去逐像素投影。
  a.self._paint = () => frames.push(a.self._pos)
  const glass = () => a.find(n => n.at['aria-role'] === 'button')[0]
  const fire = (type, x, y = 200) => a.fire(glass(), 'touch' + type, { x, y })
  const tap = x => a.tap(glass(), { x, y: 200 })
  return { fire, tap, frames, follow: x => a.fire(glass(), 'tap', { x }), wait: ms => env.clock.wait(ms), line: () => a.text().trim(),
    changes: () => a.events.filter(e => e.n === 'change').map(e => e.d.cur) }
}

test('相册拖到下一张被取消，退回原图，不换说明', async t => {
  const a = album(t)
  a.fire('start', 320)
  a.fire('move', 98)
  a.fire('cancel', 86)
  await a.wait(500)
  assert.deepEqual(a.changes(), [])
  assert.equal(a.line(), '照片0')
  assert.equal(a.frames.at(-1), 0)
})

test('相册转动中同侧连点只翻一次，点另一侧从已选照片往回翻', async t => {
  const a = album(t)
  a.tap(355)
  await a.wait(75)
  a.tap(355)
  assert.deepEqual(a.changes(), [1])
  a.tap(60)
  assert.deepEqual(a.changes(), [1, 0])
  await a.wait(500)
  assert.equal(a.frames.at(-1), 0)
  assert.equal(a.line(), '照片0')
})

test('相册减弱动态时图与说明一起换，不等回弹结束', async t => {
  const a = album(t, true)
  await a.wait(40)
  a.tap(355)
  assert.equal(a.line(), '照片1')
  assert.equal(a.frames.at(-1), 1)
  await a.wait(500)
  assert.ok(a.frames.every(x => Number.isInteger(x)))
})

test('相册侧卡纵向划走和系统取消后补来的 tap 不翻页，下一次新点有效', async t => {
  const a = album(t)
  a.fire('start', 340)
  a.fire('move', 338, 85)
  a.fire('end', 338, 85)
  a.follow(338)
  a.fire('start', 340)
  a.fire('cancel', 340)
  a.follow(340)
  assert.deepEqual(a.changes(), [])
  a.tap(340)
  await a.wait(500)
  assert.equal(a.line(), '照片1')
})

for (const reducedMotion of [true, false]) test('整屏相册同方向连点只翻一页，反向立即回原图，减弱动态 ' + reducedMotion, async t => {
  const env = createEnv({ root: path.resolve(__dirname, '../../..') })
  const images = ['a', 'b', 'c', 'd'].map(url => ({ url }))
  const a = env.make('pages/playkit/components/playkit-album/index', { show: true, images, reducedMotion })
  t.after(() => a.destroy())
  // 测试宿主没有父组件，补上整屏玩法的标记。
  // 宿主按 JS 求值，空的 gres.ok 需要空对象。
  a.self.setData({ fullPlay: true, gres: {} })
  const tap = name => a.tap(a.find(n => n.at.bindtap === name)[0])
  const photo = () => a.find(n => n.tag === 'image' && n.at.src)[0].at.src
  for (const [name, url] of [['onNext', 'b'], ['onPrev', 'a']]) {
    tap(name)
    assert.equal(photo(), url)
    await env.clock.wait(75)
    tap(name)
    assert.equal(photo(), url)
  }
  await env.clock.wait(500)
  tap('onPrev')
  assert.equal(photo(), 'd')
  a.props({ show: false })
  a.props({ show: true })
  a.self.setData({ gres: {} })
  tap('onPrev')
  assert.equal(photo(), 'd')
})

for (const reducedMotion of [true, false]) test('整屏相册侧划被系统取消不退出，再划松手能退出，减弱动态 ' + reducedMotion, t => {
  const env = createEnv({ root: path.resolve(__dirname, '../../..') })
  const a = env.make('pages/playkit/components/playkit-album/index', { show: true, reducedMotion })
  t.after(() => a.destroy())
  a.self.setData({ fullPlay: true })
  const layer = a.find(n => n.at['data-glayer'])[0].at
  const state = {}, calls = [], dataset = {}
  for (const key in layer) if (key.startsWith('data-')) dataset[key.slice(5)] = layer[key]
  const ins = { getState: () => state, callMethod: name => calls.push(name), setStyle() {}, getBoundingClientRect: () => ({ width: 390 }) }
  const fire = (type, x, timeStamp) => {
    const target = { dataset }
    layer['bind' + type]({ type, target, currentTarget: target, instance: ins, timeStamp, touches: [{ clientX: x, clientY: 100 }] }, ins)
  }
  for (const end of ['touchcancel', 'touchend']) {
    fire('touchstart', 5, 10)
    fire('touchmove', 230, 140)
    fire(end, 230, 170)
    if (!reducedMotion) fire('transitionend', 230, 600)
    assert.deepEqual(calls, end === 'touchcancel' ? [] : ['close'])
  }
})
