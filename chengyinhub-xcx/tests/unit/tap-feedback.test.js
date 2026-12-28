'use strict'
// 按下去就有反应：能点的都有按下的样子；看不见的层不吃点击；故事页和总控把「等着、再试一次、又点了」接上
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')
const { sheet, last } = require('../playrun/guard/layers.js')

const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : /\.wxml$/.test(e.name) ? [d + '/' + e.name] : []))
const FILES = ['pages/play', 'pages/playrun', 'pages/playkit', 'subpackagePass/run-passport'].flatMap(walk)
const attr = (a, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(a); return m ? m[1] : null }
/** 一个文件里能点的：标签、点了叫谁、按下的样子（没写是 null）、类名、第几行 */
function taps(src) {
  const s = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')), out = []
  for (const m of s.matchAll(/<([\w-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const t = /(?:^|\s)(?:capture-)?(?:mut-)?(?:bind|catch):?tap="([^"]*)"/.exec(m[2])
    if (t) out.push({ tag: m[1], to: t[1], hover: attr(m[2], 'hover-class'), cls: attr(m[2], 'class') || '', line: s.slice(0, m.index).split('\n').length })
  }
  return out
}
const pressed = (x) => !!x.hover && !/^(none)?$/.test(x.hover.trim())

// 整屏的遮罩、点哪都往下走的阅读面：press-feedback-coverage-contract 定了它们要明写 hover-class="none"（一按整屏闪一下）。
// 这里连文件带名字写死：多一处就红，少了要从这里划掉
const WHOLE = [
  'pages/play/components/play-verdict/index.wxml onTap', 'pages/play/index.wxml onStoryTap', 'pages/play/index.wxml onKitAreaTap', 'pages/play/index.wxml closeRoleCard', 'pages/play/index.wxml closeHeroPic',
  'pages/play/play-stage.wxml closeKitStart', 'pages/play/play-stage.wxml closePlayKit', 'pages/play/play-stage.wxml onKitAreaTap', 'pages/play/play-topbar.wxml closeStoryTasks', 'pages/play/theme-backpack.wxml closeCoopHelp',
  'pages/playkit/components/carol-arrive/index.wxml close', 'pages/playkit/components/chapter-flip/index.wxml onRecapClose', 'pages/playkit/components/play-stage/index.wxml onStageTap',
  'pages/playkit/components/playkit-accusation/index.wxml onConfirmCancel', 'pages/playkit/components/playkit-accusation/index.wxml onCloseClue', 'pages/playkit/components/team-social/index.wxml onToggle', 'pages/playkit/components/playkit-stopwatch/index.wxml onSurface',
  'pages/playkit/components/run-map/index.wxml onTap',
  'pages/play/index.wxml onNextTap', 'pages/play/index.wxml onNextTap',   // 下一站那张卡（顶栏一张、正文里一张）：手指落下由 bindtouchstart 交给卡，按下的样子卡自己画
    'pages/playkit/components/xmas-finale/index.wxml skip', 'pages/playkit/components/xmas-finale/index.wxml backToDone',
]
// 画布题上的透明点击块：手指先落在 bindtouchstart 上，按下的样子由画布画
const CANVAS = {
  'pages/playrun/components/q-choice/index.wxml': ['onPick'], 'pages/playrun/components/q-dot/index.wxml': ['onTap'], 'pages/playrun/components/q-image/index.wxml': ['onPick'], 'pages/playrun/components/q-match/index.wxml': ['onKey'],
  'pages/playrun/components/q-order/index.wxml': ['onKey', 'onRun'], 'pages/playrun/components/q-sorting/index.wxml': ['onTap'], 'pages/playrun/components/q-story/index.wxml': ['onTap'],
  'pages/playrun/components/q-table/index.wxml': ['onRule', 'onPick', 'onCut'], 'pages/playrun/components/run-ground/index.wxml': ['onTap'],
}

test('能点的都有 hover-class；挡板、自己带样子的组件、画布上的透明块除外', () => {
  const bare = [], whole = [], canvas = {}
  FILES.forEach((f) => taps(read(f)).forEach((x) => {
    if (x.to === 'noop' || pressed(x) || x.tag === 'input') return   // 输入框点了就起键盘,微信也不给它 hover-class
    if (x.tag === 'cy-btn' || x.tag === 'cy-merchant-card') return   // 下一条核对它们自己有
    if (x.hover === 'none' && /(rolemask|-mask|-scrim|-tapsurface)(\s|$)/.test(x.cls.replace(/\{\{[^}]*\}\}/g, ' '))) { whole.push(f + ' ' + x.to); return }
    if (x.hover === null && (CANVAS[f] || []).includes(x.to)) { (canvas[f] = canvas[f] || new Set()).add(x.to); return }
    bare.push(`${f}:${x.line} <${x.tag}> ${x.to}`)
  }))
  assert.deepEqual(bare, [])
  assert.deepEqual(whole.sort(), WHOLE.slice().sort())
  assert.deepEqual(Object.fromEntries(Object.entries(canvas).map(([k, v]) => [k, [...v].sort()])), Object.fromEntries(Object.entries(CANVAS).map(([k, v]) => [k, v.slice().sort()])))
})

test('查法自己是好的：没写、写空、写 none 都算没有', () => {
  const [a, b, c, d] = taps('<view bindtap="x"></view><view bindtap="x" hover-class=""></view><view hover-class="none" catch:tap="x"></view><view bindtap="x" hover-class="cy-pressed"></view><!-- <view bindtap="y"></view> -->')
  assert.deepEqual([a, b, c, d].map(pressed), [false, false, false, true])
})

test('cy-btn、cy-merchant-card 按下的样子一直在', () => {
  assert.match(read('components/cy/btn/index.wxml'), /hover-class="\{\{[^"]*'btn--press'\}\}"/)
  assert.match(read('components/cy/btn/index.wxss'), /\.btn--press \{ transform: scale/)
  assert.match(read('components/cy/merchant-card/index.wxml'), /hover-class="\{\{[^"]*'photo-card--pressed'\}\}"/)
})

test('画布上的透明块：手指落下那一刻就交给画布，不等抬手', () => {
  Object.keys(CANVAS).forEach((f) => {
    const wxml = read(f), js = read(f.replace(/wxml$/, 'js'))
    assert.match(wxml, /bindtouchstart="onDown"/, f)
    const down = js.slice(js.search(/^ {4}onDown\(e\) \{/m)).split(/\n {4}\w/)[0]
    assert.match(down, /\.down\(|this\.press\(/, f + ' 的 onDown 没把手指交给画布')
  })
})

test('看不见的层点得穿：藏起来、淡出以后不吃点击，也不留能点的孩子', () => {
  const css = ['index', 'play-topbar', 'theme-backpack'].map((n) => read('pages/play/' + n + '.wxss')).join('\n')
  // 同一个选择器写在几处、和别的写在一组，都算上
  const rule = (s) => { const own = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((x) => x.trim() === s)).map((m) => m[2]); assert.ok(own.length, s); return own.join(';') }
  // 孩子自己写了 pointer-events: auto，外层写 none 管不住它：藏起来的要连 visibility 一起收
  assert.match(rule('.dice-stage.is-hid'), /visibility: hidden/)
  ;['.dice-stage', '.dice-stage.is-back', '.dice-stage.is-hid', '.dice-stage.is-late', '.dice-shade', '.dice-veil', '.dice-ghost', '.dice-bar'].forEach((s) => assert.match(rule(s), /pointer-events: none/, s))
  assert.match(css, /^\.is-dz \.fx-story__compass,[^{]*\{ opacity: 0; pointer-events: none;/m)
  const stage = read('pages/playrun/components/run-stage/index.wxss')
  assert.match(stage, /\.rs\.is-back \{[^}]*visibility: hidden; pointer-events: none/)
  assert.match(stage, /\.rs__q\.is-under \{[^}]*pointer-events: none/)
  const top = read('pages/play/dice-top.wxml')
  assert.ok(taps(top).every((x) => pressed(x)), 'dice-top 上能点的都有样子')
})

test('playkit、playrun 里整屏盖着的层：淡没了的那一档不接手指', () => {
  const bad = []
  // 只划出圣诞颂歌的片子这一个文件：圣诞颂歌一处不动，这条检查是后加的（总负责 2026-12-25 定）。别的文件照查
  FILES.filter((f) => /components\//.test(f) && !/^pages\/play\//.test(f) && f !== 'pages/playkit/components/carol-film/index.wxml').forEach((f) => {
    const css = (() => { try { return read(f.replace(/wxml$/, 'wxss')) } catch (e) { return '' } })().replace(/\/\*[\s\S]*?\*\//g, '')
    const base = sheet(css), outer = (/<view[^>]*class="([\w-]+)/.exec(read(f)) || [])[1]
    if (/pointer-events:\s*none/.test(base[outer] || '')) return   // 最外层就不接手指
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) m[1].split(',').forEach((s) => {
      const hit = /^\.([\w-]+)\.(is-out|out|is-hid|is-off|is-bye|is-gone)$/.exec(s.trim())
      if (!hit || last(m[2], 'opacity') !== '0' || new RegExp('\\.' + hit[1] + '\\.' + hit[2] + '\\s*\\{[^}]*pointer-events:\\s*none').test(css)) return
      const d = base[hit[1]] || '', full = /^(absolute|fixed)$/.test(last(d, 'position')) && ['left', 'top'].every((k) => last(d, k) === '0' || last(d, 'inset') === '0')
      if (full && !/pointer-events:\s*none|visibility:\s*hidden|display:\s*none/.test(d + ';' + m[2])) bad.push(f + ' ' + s.trim())
    })
  })
  assert.deepEqual(bad, [])
})

/* ---------- tap.js ---------- */
const tap = require('../../pages/play/utils/tap.js')
const motion = require('../../utils/motion.js')
const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve() }
function page(t, dice) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 })
  motion.haptic.at = 0
  const buzz = [], old = global.wx
  global.wx = { vibrateShort: (o) => { buzz.push(o.type) }, getStorageSync: () => '' }
  t.after(() => { global.wx = old })
  const p = { data: { dice: { on: dice } }, hits: [], onGo(e) { this.hits.push(e); return 7 }, noop() {}, onStoryTap() {}, _inner() {},
    setData(d) { Object.keys(d).forEach((k) => { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: d[k] }) }) } }
  return { p, buzz, go: async (ms) => { t.mock.timers.tick(ms); await flush() } }
}

test('故事页的按钮：开了掷骰按下先震，参数和返回值原样；正文、挡板、代码里自己叫的不震', async (t) => {
  const { p, buzz, go } = page(t, true)
  tap.feel(p); tap.feel(p)
  const e = { type: 'tap' }
  assert.equal(p.onGo(e), 7); assert.equal(p.hits[0], e); assert.equal(buzz.length, 1)
  await go(100)
  p.onGo(); p.onGo({ detail: {} }); p.noop(e); p.onStoryTap(e)
  assert.equal(buzz.length, 1)
  p.data.dice.on = false
  p.onGo(e); assert.equal(buzz.length, 1)
})

test('没开掷骰：请求原样还回去，页面数据一处不写', async (t) => {
  const { p, go } = page(t, false), job = Promise.resolve({ netFail: true })
  assert.equal(tap.wait(p, 'arrive', job), job)
  tap.busy(p, 'arrive')
  await go(9000)
  assert.deepEqual(p.data, { dice: { on: false } })
})

test('等着、8 秒、又点了、晚到：都只跟着那一条请求走，不再发', async (t) => {
  const { p, go } = page(t, true)
  let ok
  tap.wait(p, 'arrive', new Promise((r) => { ok = r }))
  await go(610); assert.equal(p.data.act.arrive, 'wait')
  tap.busy(p, 'arrive'); assert.equal(p.data.act.arriveNo, 'no')
  await go(7400); assert.equal(p.data.act.arrive, 'again')
  tap.busy(p, 'arrive'); assert.equal(p.data.act.arrive, 'wait', '还在路上：转回等着，不再发')
  ok({ code: 200 }); await go(0)
  assert.equal(p.data.act.arrive, '')
  tap.busy(p, 'arrive'); assert.equal(p.data.act.arrive, '')
  tap.wait(p, 'arrive', Promise.resolve({ netFail: true })); await go(0)
  assert.equal(p.data.act.arrive, 'again')
})

/* ---------- 总控 run-stage ---------- */
const { component } = require('../playrun/story-page/mount.js')
test('总控：同一步还在路上又点了只发一次、晃一下；子组件有 waiting 就告诉它；断了照旧等着、原样补发，满 35 秒才换成再试一次，结束收干净', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const go = async (n) => { for (let i = 0; i < n; i += 50) { t.mock.timers.tick(50); for (let k = 0; k < 4; k += 1) await new Promise((r) => setImmediate(r)) } }
  const G = global, keep = { wx: G.wx, app: G.getApp, pages: G.getCurrentPages }
  const buzz = []
  G.wx = Object.assign({}, G.wx, { vibrateShort: (o) => buzz.push(o.type), getStorageSync: () => '', getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), getMenuButtonBoundingClientRect: () => null, createOffscreenCanvas: () => ({ getContext: () => null }), onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, loadFontFace() {} })
  G.getCurrentPages = () => []
  try {
    const { call } = require('../../../contract/dice-run/mock-server.js')
    const c = component(path.join(ROOT, 'pages/playrun/components/run-stage/index')), posts = [], sent = []
    let hold = null
    const send = (url, method, data) => {
      if (method === 'GET') return Promise.resolve(JSON.parse(JSON.stringify(call('tap1', method, url, data))))
      posts.push(url.split('/').pop()); sent.push(JSON.stringify([url, data]))
      return new Promise((r) => { hold = r })
    }
    c.start({ send, topicId: 4 })
    for (let i = 0; i < 40 && !c.data.d['run-duel']; i += 1) await go(50)
    const told = [], duel = c.selectComponent('#run-duel')
    duel.waiting = (...a) => told.push(a)
    const cast = { detail: { type: 'start', payload: {} } }
    c.onAct(cast); c.onAct(cast); c.onAct(cast)
    assert.deepEqual(posts, ['start'])
    assert.equal(c.data.act.startNo, 'no')
    assert.deepEqual(told[0], ['start', '', true])
    const t0 = Date.now(); await go(700)
    assert.equal(c.data.act.start, 'wait')
    assert.ok(told.some((a) => a[1] === 'wait'))
    // 一直断：每次都补发同一份，满 35 秒之前按钮一直是「等着」
    while (Date.now() - t0 < 34500) { if (hold) { const h = hold; hold = null; h({ netFail: true, code: 520, intentNotExecuted: true }) } await go(100); assert.equal(c.data.act.start, 'wait', `${Date.now() - t0} 毫秒就不等了`) }
    assert.ok(sent.length >= 3, '没有补发'); sent.forEach((q) => assert.equal(q, sent[0], '补发的和头一次不一样'))
    assert.ok(!told.some((a) => a[1] === 'again'))
    await go(1000)
    assert.equal(c.data.act.start, 'again')
    c.stop()
    assert.deepEqual(c.data.act, {})
  } finally { G.wx = keep.wx; G.getApp = keep.app; G.getCurrentPages = keep.pages }
})
