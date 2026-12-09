'use strict'
/* AUDIT-PLAY 3.5 / 3.6:主题配乐渐入渐出(原型 music.js:9-13 —— 渐入每 90ms 加 5%,渐出每 60ms 降 0.05)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const fade = require('../../pages/play/utils/bgm-fade.js')
const run = (t, each, n) => { for (let i = 0; i < n; i++) t.mock.timers.tick(each) }   // 链式计时器一拍一拍推
const js = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.js'), 'utf8')

test('原型定值', () => {
  assert.match(fs.readFileSync(require.resolve('../../pages/play/utils/bgm-fade.js'), 'utf8'), /const IN_TICK_MS = 90, OUT_TICK_MS = 60, START_MS = 1200/)
})

test('渐入:从 0 起,每 90ms 一步,20 步(1.8 秒)到目标音量;之后 level = 1', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ctx = { volume: 0.25 }
  fade.fadeIn(ctx, () => 0.25)
  assert.equal(ctx.volume, 0); assert.equal(fade.level(ctx), 0)
  t.mock.timers.tick(90); assert.equal(ctx.volume, 0.013)
  run(t, 90, 9); assert.equal(ctx.volume, 0.125)
  run(t, 90, 10); assert.equal(ctx.volume, 0.25)
  assert.equal(fade.level(ctx), 1)
  run(t, 90, 10); assert.equal(ctx.volume, 0.25)
})

test('渐入途中旁白压低:每一步按此刻的目标音量算', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ctx = {}
  let target = 0.25
  fade.fadeIn(ctx, () => target)
  run(t, 90, 10)
  target = 0.1
  t.mock.timers.tick(90); assert.equal(ctx.volume, 0.055)
  run(t, 90, 10); assert.equal(ctx.volume, 0.1)
})

test('渐出:每 60ms 降 0.05,到 0 才调 done;中途的渐入被取消', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ctx = {}
  fade.fadeIn(ctx, () => 0.25)
  run(t, 90, 20)
  let done = 0
  fade.fadeOut(ctx, () => { done++ })
  t.mock.timers.tick(60); assert.equal(ctx.volume, 0.2)
  run(t, 60, 3); assert.equal(ctx.volume, 0.05); assert.equal(done, 0)
  t.mock.timers.tick(60); assert.equal(done, 1)
  run(t, 60, 10); assert.equal(done, 1)
})

test('已经无声:直接 done;cancel 停掉计时', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let done = 0
  fade.fadeOut({ volume: 0 }, () => { done++ }); assert.equal(done, 1)
  const ctx = {}
  fade.fadeIn(ctx, () => 0.25); fade.cancel(ctx)
  t.mock.timers.tick(1000); assert.equal(ctx.volume, 0)
})

test('慢放钩子乘到每一步上', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.getApp = () => ({ globalData: { motionScale: 10 } })
  try {
    const ctx = {}
    fade.fadeIn(ctx, () => 0.2)
    t.mock.timers.tick(899); assert.equal(ctx.volume, 0)
    t.mock.timers.tick(1); assert.equal(ctx.volume, 0.01)
  } finally { delete global.getApp }
})

test('页面接线:开配乐渐入;玩家关音乐渐出,离开页面立刻停;压低乘渐入进度', () => {
  assert.match(js, /this\._themeBgm = ctx;\n\s+ctx\.play\(\);\n\s+bgmFade\.fadeIn\(ctx, /)
  assert.match(js, /this\._stopStationBgm\(\); this\._fadeOutThemeBgm\(\);/)
  assert.match(js, /_fadeOutThemeBgm\(\) \{[\s\S]{0,260}bgmFade\.fadeOut\(ctx, \(\) => \{ try \{ ctx\.stop\(\); ctx\.destroy\(\); \} catch \(e\) \{\} \}\);/)
  assert.match(js, /_stopThemeBgm\(\) \{[\s\S]{0,200}bgmFade\.cancel\(this\._themeBgm\);/)
  assert.match(js, /\* bgmFade\.level\(this\._themeBgm\)/)
})

test('3.8 开章 1.2 秒后才起播;点「开始」不再立刻起播;离开页面清掉', () => {
  assert.equal(fade.START_MS, 1200)
  assert.match(js, /if \(freshOpen && !this\._themeBgm\) \{ clearTimeout\(this\._bgmSoonT\); this\._bgmSoonT = setTimeout\(\(\) => \{ if \(!this\._playDisposed && this\.data\.chapterFull\) this\._startThemeBgm\(\); \}, bgmFade\.ms\(bgmFade\.START_MS\)\); \}/)
  const intro = js.slice(js.indexOf('  startStoryIntro() {'), js.indexOf('  startStoryIntro() {') + 400)
  assert.doesNotMatch(intro, /this\._startThemeBgm\(\)/)
  assert.match(js, /this\._stopStationBgm\(\);\n\s+if \(this\._bgmSoonT\) clearTimeout\(this\._bgmSoonT\);\n\s+this\._stopThemeBgm\(\);/)
})
