'use strict'
/* 2026-12-14 业主:「边走边听的按钮要有动画:先往下滑成一个圆,再变成播放器;点一下暂停,再点继续;
 * 播放时要有透明的动态水波」「弹窗两颗按钮点了没有反应」;同日复核:「离开小程序要有微信悬浮窗,故事流里要有暂停、继续的按钮,没有新的一页」
 * 「只要播放时有水波,不需要声音」「白色的按钮都被改成透明的了,也没看到播放键;水位和每章剩余时间的倒计时要像沙漏」。
 *   · cy-walk-player(pages/playkit,pages/play 体积闸):形态机 pill → drop → dot → player,点按只发 toggle;一直是白色实心;没在念 / 暂停 ▶,在念 ❚❚;
 *   · 页面:本章有配音才出胶囊;点一下 = 旁白在手上就暂停 ⇄ 继续,不在手上就从屏上这一段念到本章末;边走边听那一屏不再打开;
 *   · 水位 = 本章旁白还剩多少(沙漏);在念起波、暂停收平停在当前水位;减少动态效果不演;
 *   · proto-pop 按钮:手指一落就有按下态,留到弹窗收完;不按时和原来一样。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
// sky-d 1220:proto-pop 的动作行挪进 acts.wxml(<include>,Skyline 长列表包 scroll-view),读弹窗 wxml 时把 include 一起读
const readRaw = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const read = (p) => readRaw(p) + (p === 'components/proto-pop/index.wxml' ? readRaw('components/proto-pop/acts.wxml') : '')
const css = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '')   // 去掉注释再查
const DIR = 'pages/playkit/components/walk-player/'
const machine = require('../../' + DIR + 'machine.js')
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js')
const flow = require('../../pages/play/utils/flow-walk.js')

let DEF = null
const mounted = []
/** 挂一个组件实例。fresh = false:不重新加载模块(弹层开关后的重挂,模块里的记录还在)。 */
function mount(props, fresh) {
  if (fresh !== false || !DEF) {
    const saved = global.Component
    global.Component = (d) => { DEF = d }
    try {
      delete require.cache[require.resolve(path.join(ROOT, DIR + 'index.js'))]
      require(path.join(ROOT, DIR + 'index.js'))
    } finally { global.Component = saved }
  }
  const def = DEF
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
  mounted.push(inst)
  return inst
}
test.afterEach(() => { mounted.splice(0).forEach((p) => p.detach()) })   // 水位的半秒取数别留到测试之后
const timers = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })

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

test('点按:不管哪种形态都只发 toggle(念 / 停由页面做);没有长按、没有打开另一屏', () => {
  const p = mount()
  p.setData({ on: true })
  p.onTap()
  p.setData({ min: true }); p.onTap()
  p.setData({ held: true, playing: true }); p.onTap()
  assert.deepEqual(p.events, ['toggle', 'toggle', 'toggle'])
  assert.equal(typeof p.onLong, 'undefined')
  assert.equal(machine.tapEvent, undefined)
  assert.doesNotMatch(read(DIR + 'index.wxml'), /bindlongpress|open/)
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
})

test('旁白没在念:往下读收成圆钮,往回放开;不自己变', (t) => {
  timers(t)
  const p = mount()
  p.setData({ on: true })
  p.setData({ min: true })
  assert.equal(p.data.stage, 'mini')
  p.setData({ min: false })
  assert.equal(p.data.stage, 'pill')
  t.mock.timers.tick(10000)
  assert.deepEqual(p.stages, ['mini', 'pill'])
})

test('胶囊已经在屏上够久:点一下开始念(held 变真)→ 立刻 下滑 → 圆 → 播放器', (t) => {
  timers(t)
  const p = mount()
  t.mock.timers.tick(1000)   // 模拟时钟从 0 起,先走一点(真机上 Date.now() 不会是 0)
  p.setData({ on: true })
  t.mock.timers.tick(5000)
  p.onTap()
  p.setData({ held: true, playing: true })   // 页面开始念之后给回来的状态
  assert.equal(p.data.stage, 'drop')
  t.mock.timers.tick(machine.T.DROP); t.mock.timers.tick(machine.T.DOT)
  assert.equal(p.data.stage, 'player')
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
  assert.match(tpl, /wave="\{\{reducedMotion \? 2 : \(playing \? 1 : 0\)\}\}"/)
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

test('模板:可点的只有一个按钮;没在念 / 暂停是 ▶、在念是 ❚❚,哪种形态都看得见;按钮一直是实心的', () => {
  const tpl = read(DIR + 'index.wxml')
  assert.equal((tpl.match(/bindtap=/g) || []).length, 1)
  assert.match(tpl, /bindtap="onTap" bindtouchstart="\{\{press\.down\}\}"/)
  assert.match(tpl, /aria-role="button" aria-label="\{\{playing \? '暂停旁白' : \(held \? '继续旁白' : '边走边听'\)\}\}" hover-class="wp--on" hover-start-time="0"/)
  assert.match(tpl, /class="wp__gl \{\{playing \? 'is-cur' : ''\}\}"><view class="wp__bar">/, '在念 = 两竖(暂停)')
  assert.match(tpl, /class="wp__gl \{\{playing \? '' : 'is-cur'\}\}"><view class="wp__tri">/, '没在念 / 暂停着 = 三角(播放)')
  const sheet = css(DIR + 'index.wxss')
  assert.match(sheet, /\.wp__gl\.is-cur \{ opacity: 1; transform: none; \}/, '图形不看形态:胶囊、圆钮、播放器上都在')
  // 2026-12-14 业主看 HTML 定稿:任何主题都是白色、整块略透,按下压暗用亮度(不让底下的字透出来),弹簧缩到 86%
  assert.match(sheet, /\.wp--on \{ --dim: \.86; --pt: var\(--cy-motion-press\); \}/)
  assert.match(sheet, /\.wp__solid \{ opacity: \.82; filter: brightness\(var\(--dim, 1\)\);/)
  assert.match(sheet, /\.wp__cap, \.wp__mid \{ background: #F2F2F0; \}/)
  assert.doesNotMatch(sheet, /bg-elevated/, '无外观主题不再用深灰底(黑底上看不见)')
  assert.match(tpl, /data-sx="\.86" data-sy="\.86"/)
  assert.doesNotMatch(sheet, /cubic-bezier\(|@keyframes/)
  // 业主「白色的按钮都被改成透明的了」:没有玻璃、没有背景模糊,实心圆在任何形态都不隐掉
  assert.doesNotMatch(sheet, /backdrop-filter|wp__glass/)
  assert.doesNotMatch(sheet, /\.is-player \.wp__solid|\.wp__solid[^{]*\{[^}]*opacity: 0/)
  assert.match(sheet, /\.wp--proto \.wp__cap, \.wp--proto \.wp__mid \{ background: var\(--lk-ink, #F2F2F0\); \}/)
  const texts = tpl.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, '')
  assert.equal(texts, '边走边听', '模板里只有这四个字:没有文字倒计时,水位就是倒计时')
})

test('沙漏 machine.remaining:开头是满的,念到章末流空;知道时长按秒,不知道的按已知的平均,一段都不知道按段数', () => {
  const keys = ['a', 'b', 'c', 'd']
  assert.equal(machine.remaining(keys, {}, 0, 0), 1, '开头是满的')
  assert.equal(machine.remaining(keys, {}, 4, 0), 0, '念完流空')
  assert.equal(machine.remaining(keys, {}, 1, 0), 0.75, '按段数:第 2 段刚开始,还剩 3/4')
  assert.equal(machine.remaining(keys, {}, 1, 0.5), 0.625)
  // 时长都知道:10 + 30 + 40 + 20 = 100 秒;第 2 段念了一半 → 还剩 15 + 40 + 20 = 75
  const dur = { a: 10, b: 30, c: 40, d: 20 }
  assert.equal(machine.remaining(keys, dur, 1, 0.5), 0.75)
  assert.equal(machine.remaining(keys, dur, 3, 0.5), 0.1)
  // 只知道前两段(10、30 → 平均 20):总长按 10 + 30 + 20 + 20 = 80;第 2 段念完 → 还剩 40 / 80
  assert.equal(machine.remaining(keys, { a: 10, b: 30 }, 2, 0), 0.5)
  assert.equal(machine.remaining([], {}, 0, 0), 1)
  assert.equal(machine.remaining(keys, dur, 0, 7), 0.9, '越界的比例收在 0–1')
  assert.deepEqual([1, 0.5, 0].map(machine.level), [-2, 43, 88], '水面:满 = 圆顶下 10%(-2 + 波层自带的 12%),空 = 圆底')
})

test('水位:在念时每半秒按后台播放器的进度取一次;暂停停在当前水位;没在念停在上一段之后;重挂后接着算', (t) => {
  timers(t)
  const mgr = { src: 'x', duration: 20, currentTime: 0 }
  global.wx = { getBackgroundAudioManager: () => mgr }
  try {
    const p = mount({ on: true, min: true, voice: 'a\nb', held: '', playing: false })
    assert.equal(p.data._lv, machine.level(1), '还没开始:满的')
    p.setData({ held: 'a', playing: true })
    mgr.currentTime = 10
    t.mock.timers.tick(machine.T.POLL)
    assert.equal(p.data._lv, machine.level(0.75), '两段各 20 秒(第二段按平均),第一段念了一半 → 还剩 3/4')
    p.setData({ playing: false })
    mgr.currentTime = 15
    t.mock.timers.tick(5000)
    assert.equal(p.data._lv, machine.level(0.75), '暂停:水位不动')
    p.setData({ playing: true })
    assert.equal(p.data._lv, machine.level(0.625))
    p.setData({ held: '', playing: false })
    assert.equal(p.data._lv, machine.level(0.5), '第一段念完:停在第二段之前')
    p.detach()
    const again = mount({ on: true, min: true, voice: 'a\nb', held: '', playing: false }, false)   // 弹层开关后的重挂
    assert.equal(again.data._lv, machine.level(0.5), '重挂后水位接着算,不回到满的')
  } finally { delete global.wx }
})

test('水位:拿不到后台播放器(InnerAudioContext 兜底)= 按段数走;换了一章从满的开始', (t) => {
  timers(t)
  const p = mount({ on: true, min: true, voice: 'a\nb\nc\nd', held: 'b', playing: true })
  assert.equal(p.data._lv, machine.level(0.75), '第 2 段在念,按段数:还剩 3/4')
  p.setData({ held: 'c' })
  assert.equal(p.data._lv, machine.level(0.5))
  p.setData({ held: '', playing: false })
  assert.equal(p.data._lv, machine.level(0.25))
  p.setData({ voice: 'x\ny' })
  assert.equal(p.data._lv, machine.level(1), '新的一章:满的')
  p.detach()
})

test('页面接线:playkit 异步组件;本章有配音且音频开着才出;held 由章节配音给;点按接 onWalkVoice', () => {
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-walk-player'], '/pages/playkit/components/walk-player/index')
  assert.equal(json.componentPlaceholder['cy-walk-player'], 'view')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-walk-player class="\{\{lookOn \? lookClass : ''\}\}" wx:if="\{\{kitReady && chapterFull && \(!order \|\| order === 'read'\) && walkPill\.voice && themeBgmOn && !storyMap[^"]*\}\}" on="\{\{walkPill\.on\}\}" min="\{\{walkPill\.min \|\| playKit\.kit\.type === 'compass' && !playKit\.kit\.done\}\}" ms="\{\{walkPill\.ms\}\}" look="\{\{lookOn \? lookClass : ''\}\}" voice="\{\{walkPill\.voice\}\}" held="\{\{walkPill\.held\}\}" playing="\{\{!!narrKey\}\}" reduced-motion="\{\{reducedMotion\}\}" bind:toggle="onWalkVoice" id="walkPill" style="\{\{dice\.tall \|\| dice\.far && dice\.way \|\| dice\.on && playKit\.quiz && quiz\.veil \? 'opacity:0;pointer-events:none' : ''\}\}\{\{dice\.on \? [^"]* : ''\}\}" \/>/)
  assert.doesNotMatch(wxml, /flow-pill/)
  assert.match(read('pages/play/index.js'), /onHeld: \(h\) => \{ if \(!this\._playDisposed\) this\.setData\(\{ 'walkPill\.held': h \}\); \},/)
  assert.equal(flow.data.walkPill.held, '')
  assert.equal(flow.data.walkPill.voice, '')
})

test('没有新的一页:边走边听那一屏不再从故事流打开(游玩页不引用 cy-walk-mode,也没有 openWalk 的入口)', () => {
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-walk-mode'], undefined)
  assert.equal(json.componentPlaceholder['cy-walk-mode'], undefined)
  const wxml = read('pages/play/index.wxml').replace(/<!--[\s\S]*?-->/g, '')
  assert.doesNotMatch(wxml, /cy-walk-mode|openWalk/)
})

test('胶囊只在本章有配音时出:每次重铺按 chapterParas 算 walkPill.voice;滚动收放也只在有胶囊时写', () => {
  const page = Object.assign({ data: JSON.parse(JSON.stringify(Object.assign({}, flow.data, { chapterFull: true, chapterGate: { show: false }, chapterParas: [{ kind: 'text', text: '一' }] }))) }, flow.methods())
  page.setData = function (patch) { Object.keys(patch).forEach((k) => { const ks = k.split('.'); let o = this.data; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = patch[k] }) }
  page._walkPillArm(false)
  assert.equal(page.data.walkPill.voice, '')
  page._flowScroll({ detail: { scrollTop: 400, scrollHeight: 4000 } }); page._flowScroll({ detail: { scrollTop: 500, scrollHeight: 4000 } })
  assert.equal(page.data.walkPill.min, false, '没有胶囊:不写')
  page.data.chapterParas.push({ kind: 'text', text: '二', narrationVoice: 'https://cdn.example.cn/a.m4a', voiceKey: 'c1|a' })
  page.data.chapterParas.push({ kind: 'text', text: '三', narrationVoice: 'https://cdn.example.cn/b.m4a', voiceKey: 'c1|b' })
  page._walkPillArm(false)
  assert.equal(page.data.walkPill.voice, 'c1|a\nc1|b', '带配音的段的 key,按顺序')
  assert.equal(page.data.walkPill.on, 0, '同一章重铺不重新出场')
  global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }
  try {
    page._flowScroll({ detail: { scrollTop: 600, scrollHeight: 4000 } }); page._flowScroll({ detail: { scrollTop: 700, scrollHeight: 4000 } })
  } finally { delete global.wx }
  assert.equal(page.data.walkPill.min, true)
  clearTimeout(page._walkPillT)
})

test('onWalkVoice:旁白在念 → pause;暂停着 → resume;不在手上 → 从屏上这一段念到本章末', () => {
  const calls = []
  let playing = 'c1|a'
  let held = 'c1|a'
  const page = Object.assign({ data: {}, measureChapter() { calls.push('measure') }, _storyNarration: { held: () => held, playing: () => playing, pause: () => { calls.push('pause'); playing = '' }, resume: () => { calls.push('resume'); playing = 'c1|a' } } }, flow.methods())
  page.onWalkVoice(); page.onWalkVoice()
  assert.deepEqual(calls, ['pause', 'resume'])
  held = ''; playing = ''
  page._narrAt = Date.now() + 4200
  page.onWalkVoice()
  assert.deepEqual(calls, ['pause', 'resume', 'measure'])
  assert.equal(page._narrAt, 0, '不再等开章那 4.2 秒')
  // 这一拍念哪些:屏上(第 2 段)到本章末,念过的也再念;只生效一次
  const lines = [{ narrationVoice: 'https://x/1', voiceKey: 'k1' }, { narrationVoice: 'https://x/2', voiceKey: 'k2' }, { kind: 'cover' }, { narrationVoice: 'https://x/3', voiceKey: 'k3' }]
  const list = [{ top: -300, bottom: -20 }, { top: 100, bottom: 300 }, { top: 300, bottom: 700 }, { top: 900, bottom: 1100 }]
  const box = { top: 0, bottom: 800 }
  assert.deepEqual(page._narrPick(lines, list, box), [[{ key: 'k2', url: 'https://x/2' }, { key: 'k3', url: 'https://x/3' }], true])
  assert.deepEqual(page._narrPick(lines, list, box), [[{ key: 'k2', url: 'https://x/2' }], false], '平时只念视口里的')
  page._carolLead = true
  lines[1].narrationVoice = 'https://x/xmas-narr-1-91bcda-s1.m4a?sig=a'
  assert.equal(page._narrPick(lines, list, box)[0][0].startTime, 10.1)
  assert.equal(page._narrPick(lines, list, box)[0][0].startTime, undefined)
  page._carolLead = true
  lines[1].narrationVoice = 'https://x/2'
  assert.equal(page._narrPick(lines, list, box)[0][0].startTime, undefined)
  // 屏上和后面都没有配音段(读到章末):从本章头念
  page._narrAgain = Date.now() + 1500
  const end = [{ top: -900, bottom: -700 }, { top: -700, bottom: -500 }, { top: -500, bottom: 60 }, { top: -400, bottom: -100 }]
  assert.deepEqual(page._narrPick(lines, end, box)[0].map((x) => x.key), ['k1', 'k2', 'k3'])
  const js = read('pages/play/index.js')
  assert.match(js, /that\._narration\(\)\.reveal\(\.\.\.that\._narrPick\(lines, list, box\)\);/)
})

test('章节配音 reveal(list, again):念过的段平时不再念,点「边走边听」时再念,并按序接下去', () => {
  const srcs = []
  const audio = { play() { srcs.push(this.src) }, pause() {}, stop() {}, destroy() {}, onEnded(f) { this.end = f }, onError() {} }
  const n = createStoryNarration({ wx: {}, createAudio: () => audio })
  const A = { key: 'a', url: 'https://cdn.example.cn/a.m4a' }
  const B = { key: 'b', url: 'https://cdn.example.cn/b.m4a' }
  assert.equal(n.reveal([A, B]), true)
  audio.end(); audio.end()
  assert.equal(n.held(), '')
  assert.equal(n.reveal([A, B]), false, '念过的不再念')
  assert.equal(n.reveal([A, B], true), true)
  assert.equal(n.playing(), 'a')
  audio.end()
  assert.equal(n.playing(), 'b')
  assert.deepEqual(srcs, [A.url, B.url, A.url, B.url])
})

test('章节配音 onHeld:给手上那一段的 key —— 开始念 / 接下一段给新的 key;暂停不变;暂停后停掉、念完给空', () => {
  const audio = { play() {}, pause() {}, stop() {}, destroy() {}, onEnded(f) { this.end = f }, onError() {} }
  const held = []
  const keys = []
  const n = createStoryNarration({ wx: {}, createAudio: () => audio, onHeld: (h) => held.push(h), onChange: (k) => keys.push(k) })
  n.reveal([{ key: 'a', url: 'https://cdn.example.cn/a.m4a' }])
  n.pause()
  assert.deepEqual(held, ['a'])
  n.stop()
  assert.deepEqual(held, ['a', ''])
  assert.deepEqual(keys, ['a', ''], 'onChange 口径不变')
  n.reveal([{ key: 'b', url: 'https://cdn.example.cn/b.m4a' }, { key: 'c', url: 'https://cdn.example.cn/c.m4a' }])
  n.pause(); n.resume()
  audio.end()
  assert.deepEqual(held, ['a', '', 'b', 'c'])
  audio.end()
  assert.deepEqual(held, ['a', '', 'b', 'c', ''])
})

test('水:收成圆之后才有,水位由模板往下推(只动 transform);波只在念的时候走;没有声音、没有震动', () => {
  const tpl = read(DIR + 'index.wxml')
  assert.match(tpl, /class="wp__tank" change:wave="\{\{water\.wave\}\}" wave="\{\{reducedMotion \? 2 : \(playing \? 1 : 0\)\}\}"/)
  assert.match(tpl, /class="wp__water" style="transform:translateY\(\{\{_lv\}\}%\)"/)
  const sheet = css(DIR + 'index.wxss')
  assert.match(sheet, /\.wp__tank \{ border-radius: 50%; overflow: hidden; opacity: 0;/)
  assert.match(sheet, /\.is-round \.wp__tank \{ opacity: 1; \}/)
  assert.match(sheet, /\.wp__water \{ transition: transform calc\(\.6s \* var\(--ms, 1\)\) linear; \}/)
  assert.match(sheet, /\.wp--proto \{[^}]*--wc: var\(--lk-bg-rgb, 10,10,10\);/, '白底上的水取外观的底色,看得见')
  for (const f of ['index.js', 'machine.js', 'water.wxs', 'index.wxml']) {
    assert.doesNotMatch(read(DIR + f), /vibrate|createInnerAudioContext|playSfx|sfx|haptic/i, f)
  }
})

test('水面 water.wxs:在念起波并一直走;暂停很快收平、循环停掉(水不动);减少动态效果不排帧', () => {
  const src = read(DIR + 'water.wxs')
  let clock = 0
  const m = { exports: {} }
  new Function('module', 'getDate', src)(m, () => ({ getTime: () => clock }))
  const water = m.exports
  const w = { a: 0, ta: 1, pa: 0, pb: 0.37, t: 0, live: true }
  for (let i = 0; i < 120; i++) water.advance(w, 1 / 60)   // 2 秒
  assert.ok(w.a > 0.99, '波幅起来了 ' + w.a)
  assert.ok(w.pa > 0.4 && w.pa < 0.6, '前层 2 秒走了半个波长上下 ' + w.pa)
  w.ta = 0
  const before = w.pa
  for (let i = 0; i < 60; i++) water.advance(w, 1 / 60)   // 1 秒
  assert.ok(water.atRest(w), '1 秒内收平 ' + w.a)
  assert.ok(Math.abs(w.pa - before) < 0.06, '收平过程里几乎不再走')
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
  for (let i = 0; i < 120; i++) frame()
  assert.equal(queued.length, 1, '在念:一直排下一帧')
  assert.ok(Number(styles.a.opacity) > 0.95 && Number(styles.f.opacity) < 0.05)
  assert.match(styles.a.transform, /^translateX\(-\d+\.\d+%\)$/)
  water.wave(0, 1, owner, inst)
  for (let i = 0; i < 80; i++) frame()   // 1.3 秒
  assert.equal(queued.length, 0, '暂停:收平后循环停掉')
  assert.equal(styles.f.opacity, '1.000'); assert.equal(styles.a.opacity, '0.000')
  const still = styles.a.transform
  for (let i = 0; i < 60; i++) frame()
  assert.equal(styles.a.transform, still, '停着不动')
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
  assert.match(css, /\.pp__go::after, \.pp__x::before \{ content: ""; position: absolute; (?:inset: 0;|top:0; right:0; bottom:0; left:0;) border-radius: inherit; background: currentColor; opacity: 0; pointer-events: none; transition: opacity var\(--cy-motion-crossfade\) var\(--cy-ease-out\); \}/)
  assert.match(css, /\.pp__go--on::after, \.pp__x--on::before \{ opacity: \.18; transition-duration: var\(--cy-motion-press\); \}/)
  assert.ok(320 >= 250, '按下态盖过弹窗收回的 250ms(index.js OUT_MS)')
  assert.match(read('components/proto-pop/index.js'), /const OUT_MS = 250;/)
  const modal = read('components/cy/modal/index.wxml')
  assert.equal((modal.match(/hover-class="cy-pressed" hover-stay-time="80" hover-start-time="0"/g) || []).length, 3, 'cy-modal 三颗按钮同样不等 50ms')
})
