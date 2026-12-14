'use strict'
/* 2026-12-14 业主:「边走边听的按钮要有动画:先往下滑成一个圆,再变成播放器;点一下暂停,再点继续;
 * 播放时要有透明的动态水波」「弹窗两颗按钮点了没有反应」。
 *   · cy-walk-player(pages/playkit,pages/play 体积闸):形态机 pill → drop → dot → player,点按发 toggle / open;
 *   · 页面只给状态:walkPill.held 由章节配音的 onHeld 写,点按接已有的 onWalkVoice(暂停 ⇄ 继续);
 *   · 水面 water.wxs:在念起波、暂停收平后停掉循环;减少动态效果不演;
 *   · proto-pop 按钮:手指一落就有按下态,留到弹窗收完。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const css = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '')   // 去掉注释再查
const DIR = 'pages/playkit/components/walk-player/'
const machine = require('../../' + DIR + 'machine.js')
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js')
const flow = require('../../pages/play/utils/flow-walk.js')

function mount(props) {
  let def = null
  const saved = global.Component
  global.Component = (d) => { def = d }
  try {
    delete require.cache[require.resolve(path.join(ROOT, DIR + 'index.js'))]
    require(path.join(ROOT, DIR + 'index.js'))
  } finally { global.Component = saved }
  const zero = new Map([[Boolean, false], [String, ''], [Number, 0]])
  const inst = Object.assign({ data: {}, events: [], stages: [] }, def.methods)
  Object.keys(def.properties).forEach((k) => { inst.data[k] = zero.get(def.properties[k]) })
  Object.assign(inst.data, JSON.parse(JSON.stringify(def.data)), props || {})
  const watch = Object.keys(def.observers).map((k) => [k.split(',').map((s) => s.trim()), def.observers[k]])
  inst.setData = function (p) {
    const changed = Object.keys(p).filter((k) => this.data[k] !== p[k])
    Object.assign(this.data, p)
    if (changed.includes('stage')) this.stages.push(p.stage)
    watch.forEach(([keys, fn]) => { if (keys.some((k) => changed.includes(k))) fn.call(this) })
  }
  inst.triggerEvent = function (n) { this.events.push(n) }
  def.lifetimes.attached.call(inst)
  inst.detach = () => def.lifetimes.detached.call(inst)
  return inst
}
const timers = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })

test('形态机:去向与路径', () => {
  assert.equal(machine.target({ held: true, min: false }), 'player')
  assert.equal(machine.target({ held: true, min: true }), 'player')
  assert.equal(machine.target({ held: false, min: true }), 'mini')
  assert.equal(machine.target({ held: false, min: false }), 'pill')
  assert.deepEqual(machine.path('pill', 'player').map((s) => s.stage), ['drop', 'dot', 'player'], '先下滑,再收成圆,再变播放器')
  assert.deepEqual(machine.path('pill', 'player').map((s) => s.ms), [machine.T.DROP, machine.T.DOT, 0])
  assert.deepEqual(machine.path('drop', 'player').map((s) => s.stage), ['dot', 'player'])
  assert.deepEqual(machine.path('mini', 'player').map((s) => s.stage), ['player'], '已经是圆:原地换成播放器')
  assert.deepEqual(machine.path('player', 'pill').map((s) => s.stage), ['dot', 'pill'])
  assert.deepEqual(machine.path('player', 'mini').map((s) => s.stage), ['mini'])
  assert.deepEqual(machine.path('pill', 'mini').map((s) => s.stage), ['mini'])
  assert.deepEqual(machine.path('player', 'player'), [])
})

test('点按:胶囊 / 圆钮打开边走边听,播放器(含正在变的那两拍)暂停 ⇄ 继续', () => {
  assert.equal(machine.tapEvent('pill', false), 'open')
  assert.equal(machine.tapEvent('pill', true), 'open', '字还在:仍是「边走边听」')
  assert.equal(machine.tapEvent('mini', false), 'open')
  assert.equal(machine.tapEvent('drop', true), 'toggle')
  assert.equal(machine.tapEvent('dot', true), 'toggle')
  assert.equal(machine.tapEvent('dot', false), 'open')
  assert.equal(machine.tapEvent('player', true), 'toggle')
  assert.equal(machine.tapEvent('player', false), 'toggle')
})

test('旁白在念:胶囊滑上来先留 2.1 秒,再 下滑 → 圆 → 播放器', (t) => {
  timers(t)
  const p = mount()
  p.setData({ held: true, playing: true })
  assert.equal(p.data.stage, 'pill', '胶囊还没上来,不变')
  p.setData({ on: true })
  t.mock.timers.tick(machine.T.DWELL - 1)
  assert.equal(p.data.stage, 'pill', '先让人读到「边走边听」')
  t.mock.timers.tick(1)
  assert.equal(p.data.stage, 'drop')
  t.mock.timers.tick(machine.T.DROP)
  assert.equal(p.data.stage, 'dot')
  t.mock.timers.tick(machine.T.DOT)
  assert.equal(p.data.stage, 'player')
  assert.deepEqual(p.stages, ['drop', 'dot', 'player'])
  p.onTap()
  assert.deepEqual(p.events, ['toggle'])
  p.onLong()
  assert.deepEqual(p.events, ['toggle', 'open'], '长按播放器仍能打开边走边听')
})

test('没有旁白:和原来一样 —— 往下读收成圆钮,往回放开,点一下打开边走边听', (t) => {
  timers(t)
  const p = mount()
  p.setData({ on: true })
  p.setData({ min: true })
  assert.equal(p.data.stage, 'mini')
  p.onTap()
  p.setData({ min: false })
  assert.equal(p.data.stage, 'pill')
  p.onTap(); p.onLong()
  assert.deepEqual(p.events, ['open', 'open'], '不是播放器时长按不另发事件')
  t.mock.timers.tick(10000)
  assert.deepEqual(p.stages, ['mini', 'pill'])
})

test('已经收成圆钮时旁白开始:原地变播放器,不等、不下滑', (t) => {
  timers(t)
  const p = mount()
  p.setData({ on: true }); p.setData({ min: true })
  p.setData({ held: true, playing: true })
  assert.equal(p.data.stage, 'player')
})

test('两段旁白之间不来回变:念完留 1.5 秒,期间接上下一段就一直是播放器;真停了才回去', (t) => {
  timers(t)
  const p = mount()
  p.setData({ on: true }); p.setData({ min: true }); p.setData({ held: true, playing: true })
  p.setData({ held: false, playing: false })
  t.mock.timers.tick(machine.T.LINGER - 1)
  assert.equal(p.data.stage, 'player')
  p.setData({ held: true, playing: true })
  t.mock.timers.tick(5000)
  assert.equal(p.data.stage, 'player')
  p.setData({ held: false, playing: false })
  t.mock.timers.tick(machine.T.LINGER)
  assert.equal(p.data.stage, 'mini')
  // 没收起时回到胶囊:先回屏底中间的圆,再放开
  p.setData({ held: true, playing: true })
  p.setData({ min: false })
  assert.equal(p.data.stage, 'player')
  p.setData({ held: false, playing: false })
  t.mock.timers.tick(machine.T.LINGER)
  assert.equal(p.data.stage, 'dot')
  t.mock.timers.tick(machine.T.BACK)
  assert.equal(p.data.stage, 'pill')
})

test('暂停不离开播放器(旁白还在手上);慢放钩子乘到每一拍上', (t) => {
  timers(t)
  global.getApp = () => ({ globalData: { motionScale: 10 } })
  try {
    const p = mount()
    p.setData({ on: true }); p.setData({ held: true, playing: true })
    t.mock.timers.tick(machine.T.DWELL * 10 - 1); assert.equal(p.data.stage, 'pill')
    t.mock.timers.tick(1); assert.equal(p.data.stage, 'drop')
    t.mock.timers.tick(machine.T.DROP * 10 - 1); assert.equal(p.data.stage, 'drop')
    t.mock.timers.tick(1); assert.equal(p.data.stage, 'dot')
    t.mock.timers.tick(machine.T.DOT * 10); assert.equal(p.data.stage, 'player')
    p.setData({ playing: false })
    t.mock.timers.tick(60000)
    assert.equal(p.data.stage, 'player')
  } finally { delete global.getApp }
})

test('减少动态效果:不等、不走中间形态,直接换状态;模板把时长乘 0、水面不排帧', (t) => {
  timers(t)
  const p = mount({ reducedMotion: true })
  p.setData({ on: true })
  p.setData({ held: true, playing: true })
  assert.equal(p.data.stage, 'player')
  assert.deepEqual(p.stages, ['player'])
  const tpl = read(DIR + 'index.wxml')
  assert.match(tpl, /style="\{\{reducedMotion \? '--ms:0;' : ms\}\}"/)
  assert.match(tpl, /wave="\{\{reducedMotion \? 2 : \(stage === 'player' && playing \? 1 : 0\)\}\}"/)
  assert.match(tpl, /data-press-rm="\{\{reducedMotion\}\}"/)
})

test('新开一章(on 归 0)回到胶囊;弹层收起后重新挂上直接落在该在的形态;卸载清掉计时', (t) => {
  timers(t)
  const p = mount()
  p.setData({ on: true }); p.setData({ min: true }); p.setData({ held: true, playing: true })
  p.setData({ on: false })
  assert.equal(p.data.stage, 'pill')
  const again = mount({ on: true, min: true, held: true, playing: false })
  assert.equal(again.data.stage, 'player')
  const q = mount()
  q.setData({ on: true }); q.setData({ held: true })
  q.detach()
  t.mock.timers.tick(60000)
  assert.equal(q.data.stage, 'pill')
})

test('模板:可点的只有一个按钮,带按下类 / 朗读标签;图形只读状态', () => {
  const tpl = read(DIR + 'index.wxml')
  assert.equal((tpl.match(/bindtap=/g) || []).length, 1)
  assert.match(tpl, /bindtap="onTap" bindlongpress="onLong"/)
  assert.match(tpl, /aria-role="button" aria-label="\{\{stage !== 'player' \? '边走边听' : \(held && !playing \? '继续旁白' : '暂停旁白'\)\}\}" hover-class="wp--on" hover-start-time="0"/)
  assert.match(tpl, /class="wp__gl \{\{playing \|\| !held \? 'is-cur' : ''\}\}"><view class="wp__bar">/, '在念 = 两竖(暂停)')
  assert.match(tpl, /class="wp__gl \{\{playing \|\| !held \? '' : 'is-cur'\}\}"><view class="wp__tri">/, '暂停着 = 三角(播放)')
  const sheet = css(DIR + 'index.wxss')
  assert.match(sheet, /\.wp--on \{ --dim: \.84; --lit: \.22; --pt: var\(--cy-motion-press\); \}/)
  assert.doesNotMatch(sheet, /cubic-bezier\(|@keyframes/)
  assert.match(sheet, /backdrop-filter: blur\(14rpx\)/, '透明玻璃')
})

test('页面接线:playkit 异步组件;held 由章节配音给,点按接已有的暂停 ⇄ 继续', () => {
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-walk-player'], '/pages/playkit/components/walk-player/index')
  assert.equal(json.componentPlaceholder['cy-walk-player'], 'view')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-walk-player class="\{\{lookOn \? lookClass : ''\}\}" wx:if="\{\{chapterFull && nextNode\.lat && !walk\.show[^"]*\}\}" on="\{\{walkPill\.on\}\}" min="\{\{walkPill\.min\}\}" ms="\{\{walkPill\.ms\}\}" look="\{\{lookOn \? lookClass : ''\}\}" held="\{\{walkPill\.held\}\}" playing="\{\{!!narrKey\}\}" reduced-motion="\{\{reducedMotion\}\}" bind:open="openWalk" bind:toggle="onWalkVoice" \/>/)
  assert.doesNotMatch(wxml, /flow-pill/)
  assert.match(read('pages/play/index.js'), /onHeld: \(h\) => \{ if \(!this\._playDisposed\) this\.setData\(\{ 'walkPill\.held': h \}\); \},/)
  assert.equal(flow.data.walkPill.held, false)
})

test('onWalkVoice:旁白在念 → pause;暂停着 → resume(播放器点一下 / 再点一下)', () => {
  const calls = []
  let playing = 'c1|a'
  const page = Object.assign({ data: { walk: { show: false } }, _storyNarration: { held: () => 'c1|a', playing: () => playing, pause: () => { calls.push('pause'); playing = '' }, resume: () => { calls.push('resume'); playing = 'c1|a' } } }, flow.methods())
  page.onWalkVoice(); page.onWalkVoice()
  assert.deepEqual(calls, ['pause', 'resume']);
  (page._walkTimers || []).forEach((x) => clearTimeout(x))
})

test('章节配音 onHeld:开始念 true;暂停仍 true;暂停后停掉 false(键没变也要说);念完 false', () => {
  const audio = { play() {}, pause() {}, stop() {}, destroy() {}, onEnded(f) { this.end = f }, onError() {} }
  const held = []
  const keys = []
  const n = createStoryNarration({ wx: {}, createAudio: () => audio, onHeld: (h) => held.push(h), onChange: (k) => keys.push(k) })
  n.reveal([{ key: 'a', url: 'https://cdn.example.cn/a.m4a' }])
  n.pause()
  assert.deepEqual(held, [true])
  n.stop()
  assert.deepEqual(held, [true, false])
  assert.deepEqual(keys, ['a', ''], 'onChange 口径不变')
  n.reveal([{ key: 'b', url: 'https://cdn.example.cn/b.m4a' }])
  n.pause(); n.resume()
  audio.end()
  assert.deepEqual(held, [true, false, true, false])
})

test('水面 water.wxs:在念起波并一直走;暂停收平、走速慢下来,收平后循环停掉', () => {
  const src = read(DIR + 'water.wxs')
  let clock = 0
  const m = { exports: {} }
  new Function('module', 'getDate', src)(m, () => ({ getTime: () => clock }))
  const water = m.exports
  const w = { a: 0, ta: 1, pa: 0, pb: 0.37, t: 0, live: true }
  for (let i = 0; i < 120; i++) water.advance(w, 1 / 60)   // 2 秒
  assert.ok(w.a > 0.98, '波幅起来了 ' + w.a)
  assert.ok(w.pa > 0.4 && w.pa < 0.7, '前层 2 秒走了半个多波长 ' + w.pa)
  assert.equal(water.atRest(w), false)
  w.ta = 0
  const before = w.pa
  for (let i = 0; i < 240; i++) water.advance(w, 1 / 60)   // 4 秒
  assert.ok(water.atRest(w), '收平 ' + w.a)
  assert.ok(Math.abs(w.pa - before) < 0.45, '收平过程中走得慢')
  // 逐帧驱动:wave=1 开始排帧,wave=0 收平后不再排
  const styles = {}
  const node = (k) => ({ setStyle: (o) => { styles[k] = Object.assign(styles[k] || {}, o) } })
  const parts = { '.wp__wv--a': node('a'), '.wp__wv--b': node('b'), '.wp__fl': node('f') }
  const state = {}
  let queued = []
  const inst = { getState: () => state, requestAnimationFrame: (f) => queued.push(f) }
  const owner = { selectComponent: (s) => parts[s] }
  const frame = () => { clock += 16; const q = queued; queued = []; q.forEach((f) => f()) }
  water.wave(0, undefined, owner, inst)
  assert.equal(queued.length, 0, '没在念:不排帧')
  assert.equal(styles.f.opacity, '1.000'); assert.equal(styles.a.opacity, '0.000')
  water.wave(1, 0, owner, inst)
  for (let i = 0; i < 180; i++) frame()
  assert.equal(queued.length, 1, '在念:一直排下一帧')
  assert.ok(Number(styles.a.opacity) > 0.95 && Number(styles.f.opacity) < 0.05)
  assert.match(styles.a.transform, /^translateX\(-\d+\.\d+%\)$/)
  water.wave(0, 1, owner, inst)
  for (let i = 0; i < 400; i++) frame()
  assert.equal(queued.length, 0, '收平后循环停掉')
  assert.equal(styles.f.opacity, '1.000'); assert.equal(styles.a.opacity, '0.000')
  water.wave(1, 0, owner, inst); frame(); frame()
  water.wave(2, 1, owner, inst)
  frame(); frame()
  assert.equal(queued.length, 0, '减少动态效果:立刻平,不排帧')
  assert.equal(styles.a.opacity, '0.000')
})

test('proto-pop 按钮:手指一落就有按下态(不等 50ms),留到弹窗收回之后;✕ 同样', () => {
  const tpl = read('components/proto-pop/index.wxml')
  assert.match(tpl, /hover-class="\{\{item\.disabled \? 'none' : 'pp__go--on'\}\}" hover-start-time="0" hover-stay-time="320"/)
  assert.match(tpl, /hover-class="pp__x--on" hover-start-time="0" hover-stay-time="320"/)
  const css = read('components/proto-pop/index.wxss')
  assert.match(css, /\.pp__go::after, \.pp__x::before \{ content: ""; position: absolute; inset: 0; border-radius: inherit; background: currentColor; opacity: 0; pointer-events: none; transition: opacity var\(--cy-motion-crossfade\) var\(--cy-ease-out\); \}/)
  assert.match(css, /\.pp__go--on::after, \.pp__x--on::before \{ opacity: \.18; transition-duration: var\(--cy-motion-press\); \}/)
  assert.ok(320 >= 250, '按下态盖过弹窗收回的 250ms(index.js OUT_MS)')
  assert.match(read('components/proto-pop/index.js'), /const OUT_MS = 250;/)
  const modal = read('components/cy/modal/index.wxml')
  assert.equal((modal.match(/hover-class="cy-pressed" hover-stay-time="80" hover-start-time="0"/g) || []).length, 3, 'cy-modal 三颗按钮同样不等 50ms')
})
