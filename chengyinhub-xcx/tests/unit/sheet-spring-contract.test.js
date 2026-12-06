// cy-sheet · 弹簧进场 / 松手契约(sheet-spring,2026-12-05)
//
// 业主批准的 HTML 原型 §6(底部弹层):升起是 k260 / c26 / m1 的真弹簧(解析解步进,与帧率无关),
// 升起途中能被手指接住并甩回去;松手从手指速度起跑;甩关同刚度临界阻尼、不过冲;
// 往上过冲视觉上限 8rpx;遮罩透明度跟着面板位置走;减动效只淡入 150ms、不位移、不震。
//
// 钉法同 sheet-handle-drag-contract:在 Node 里按真实触摸序列 + 逐帧时钟驱动 utils/wxs/gesture.wxs,
// 断言面板 / 遮罩每一帧被写成了什么、宿主收到了什么;每条关键约束配一条负控。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const Module = require('node:module')
const test = require('node:test')
const { loadWxs, makeEl, makeOwner, runFrames, offsetOf } = require('./helpers/gesture-wxs-harness.js')
const P = require('../helpers/gesture-physics-oracle.js')

const ROOT = path.resolve(__dirname, '../..')
const SHEET_JS = path.join(ROOT, 'components/cy/sheet/index.js')
const SHEET_WXML = path.join(ROOT, 'components/cy/sheet/index.wxml')
const SHEET_WXSS = path.join(ROOT, 'components/cy/sheet/index.wxss')
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '')

const WIN_W = 375
const WIN_H = 800
const CAP = P.OVERSHOOT_RPX * WIN_W / 750   // 8rpx @ 375 宽 = 4px

/* 一个 600 高的面板,静止时顶边在 154(底部留 46 的悬浮页边距);进场类把它推下 100vh ⇒ 挂载时 top = 954 */
function rig({ raf = true, top = 954 } = {}) {
  const panel = makeEl({ height: 600, rect: { top }, dataset: { mask: '.sh__mask', spring: '1', rm: false } })
  const mask = makeEl({ width: WIN_W, height: WIN_H })
  const root = makeEl()
  const owner = makeOwner({ '.sh__panel': panel, '.sh__mask': mask, '.sh': root }, { raf })
  return { panel, mask, root, owner }
}
const GRIP = { panel: '.sh__panel', root: '.sh', dragcls: 'sh--dragging', whsel: '.sh__mask', spring: '1', off: false, blocked: false, rm: false }
const last = (el) => el.styles[el.styles.length - 1] || {}
const offsets = (el) => el.styles.map(offsetOf).filter((v) => typeof v === 'number')
const opac = (el) => el.styles.map((s) => s.opacity).filter((v) => typeof v === 'number')
const called = (owner, name, action) => owner.calls.filter((c) => c.name === name && (!action || (c.detail && c.detail.action === action)))

function touch(gs, owner, kind, y, t, ds = GRIP) {
  const ev = { currentTarget: { dataset: ds }, touches: kind === 'sheetEnd' ? [] : [{ clientX: 100, clientY: y }], timeStamp: t }
  return gs[kind](ev, owner)
}

/* ——— 进场 ——— */

test('进场:从屏外起跑,弹簧拉到 0;过冲被软收在 8rpx 以内;停稳通知逻辑层摘进场类', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel)
  const first = offsets(panel)[0]
  assert.equal(first, 654, '起点 = 屏高 − 静止顶边 + 8 —— 面板刚好整块藏在屏幕下沿外')
  assert.equal(mask.styles[0].opacity, 0, '遮罩从透明开始')
  const n = runFrames(owner)
  assert.ok(n > 10 && n < 120, `应在 0.2–2s 内停稳,实际 ${n} 帧`)
  const ys = offsets(panel)
  const minY = Math.min(...ys)
  assert.ok(minY < 0, '欠阻尼弹簧应有一点向上过冲(原型的手感)')
  assert.ok(minY >= -CAP - 0.05, `向上过冲必须 ≤ 8rpx(${CAP}px),实际 ${minY}`)
  assert.deepEqual(last(panel), { transform: 'translate3d(0,0,0)', transition: 'none' }, '进场类还在时钉在原位,不能撤成空串(会退回屏外)')
  assert.equal(called(owner, '_onSpringSettled').length, 1)
  gs.sheetSpring('s1', 'o1', owner, panel)
  assert.deepEqual(last(panel), { transform: '', transition: '', opacity: '' }, '摘类后撤掉行内值,交还给叠层景深 / 退场关键帧')
  assert.deepEqual(last(mask), { opacity: '', transition: '' })
})

test('进场:遮罩透明度逐帧等于 1 − 位移 / 藏起距离', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel)
  runFrames(owner, { max: 8 })
  const y = offsets(panel).at(-1)
  const o = opac(mask).at(-1)
  assert.ok(y > 0 && y < 654)
  assert.ok(Math.abs(o - Math.max(0, Math.min(1, 1 - y / 654))) < 0.01, `遮罩 ${o} 没跟面板位置 ${y} 走`)
})

test('进场:每一帧都只写 transform / opacity,并关掉 CSS 过渡', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel)
  runFrames(owner)
  for (const s of panel.styles.slice(0, -1)) assert.deepEqual(Object.keys(s).sort(), ['transform', 'transition'])
  for (const s of mask.styles) assert.deepEqual(s.transition, 'none', '逐帧写遮罩时要关掉它的 CSS 过渡,否则落后一拍')
  for (const s of mask.styles) assert.deepEqual(Object.keys(s).sort(), ['opacity', 'transition'])
})

test('帧率无关:120fps 与 30fps 逐步积到同一时刻,位置一致(解析解)', () => {
  const gs = loadWxs()
  const run = (fps, secs) => {
    let s = { x: 654, v: 0 }
    for (let i = 0; i < Math.round(fps * secs); i++) s = gs.springStep(s.x, s.v, 0, 260, 26, 1, 1 / fps)
    return s.x
  }
  for (const t of [0.1, 0.2, 0.5]) assert.ok(Math.abs(run(120, t) - run(30, t)) < 1e-6, `t=${t}s 两种帧率位置不同`)
})

test('交接进场(h):遮罩已经是暗的,进场途中不跟位置', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o2h', '', owner, panel)
  runFrames(owner)
  assert.ok(opac(mask).every((o) => o === 1), '交接进场的遮罩必须一直全暗')
})

test('减动效(r):只淡入 150ms,不写 transform', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o3r', '', owner, panel)
  const n = runFrames(owner, { stepMs: 16 })
  assert.ok(n >= 9 && n <= 11, `150ms / 16ms ≈ 10 帧,实际 ${n}`)
  assert.ok(panel.styles.every((s) => !('transform' in s)), '减动效不许位移')
  const o = opac(panel)
  assert.equal(o.at(-1), 1)
  for (let i = 1; i < o.length; i++) assert.ok(o[i] >= o[i - 1], '淡入单调')
  assert.equal(opac(mask).at(-1), 1)
  assert.equal(called(owner, '_onSpringSettled').length, 1)
})

test('旧基础库没有 requestAnimationFrame:直接到位并通知逻辑层,不会把面板留在屏外', () => {
  const gs = loadWxs(); const { panel, owner } = rig({ raf: false })
  gs.sheetSpring('o1', '', owner, panel)
  assert.equal(last(panel).transform, 'translate3d(0,0,0)')
  assert.equal(called(owner, '_onSpringSettled').length, 1)
})

/* ——— 接住 / 松手 ——— */

test('升起途中被接住:就地停下(不跳),跟手;往下甩 ⇒ 关闭并从松手速度临界阻尼落到屏外,不过冲', () => {
  const gs = loadWxs(); const { panel, mask, owner, root } = rig()
  gs.sheetSpring('o1', '', owner, panel)
  runFrames(owner, { max: 6 })
  const caughtAt = offsets(panel).at(-1)
  assert.ok(caughtAt > 100, '还在半路')
  let t = 5000
  touch(gs, owner, 'sheetStart', 300, t)
  const framesBefore = panel.styles.length
  runFrames(owner, { max: 5 })
  assert.equal(panel.styles.length, framesBefore, '接住后旧帧链必须停下')
  touch(gs, owner, 'sheetMove', 320, (t += 16))
  assert.ok(root.classes.has('sh--dragging'))
  assert.equal(offsetOf(last(panel)), Math.round((caughtAt + 20) * 10) / 10, '从画面上的位置接着跟手,不跳')
  touch(gs, owner, 'sheetMove', 360, (t += 16))
  touch(gs, owner, 'sheetEnd', 360, t)
  assert.equal(called(owner, '_onGestureRelease', 'dismiss').length, 1)
  const releasedAt = offsetOf(last(panel))
  runFrames(owner)
  const fall = offsets(panel).slice(offsets(panel).indexOf(releasedAt))
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] >= fall[i - 1] - 0.05, '临界阻尼退场不许往回弹')
  assert.ok(Math.max(...fall) <= 654 + 0.1, '不许冲过屏外终点')
  assert.ok(fall.at(-1) > 640, '落到屏外')
  assert.ok(opac(mask).at(-1) < 0.05, '遮罩跟着面板淡到 0')
  assert.equal(called(owner, '_onSpringSettled').length, 0, '甩关不该当成进场停稳')
})

test('甩出去之后(等宿主关)不再接手势', () => {
  const gs = loadWxs(); const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner)
  let t = 9000
  touch(gs, owner, 'sheetStart', 300, t)
  touch(gs, owner, 'sheetMove', 340, (t += 16)); touch(gs, owner, 'sheetMove', 380, (t += 16))
  touch(gs, owner, 'sheetEnd', 380, t)
  const n = panel.styles.length
  touch(gs, owner, 'sheetStart', 300, (t += 16)); touch(gs, owner, 'sheetMove', 360, (t += 16))
  assert.equal(panel.styles.length, n)
})

test('接住后只是按了一下:弹簧从原地接着跑完、照常停稳', () => {
  const gs = loadWxs(); const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel)
  runFrames(owner, { max: 5 })
  touch(gs, owner, 'sheetStart', 300, 7000)
  touch(gs, owner, 'sheetEnd', 300, 7050)
  runFrames(owner)
  assert.equal(last(panel).transform, 'translate3d(0,0,0)')
  assert.equal(called(owner, '_onSpringSettled').length, 1)
  assert.equal(called(owner, '_onGestureRelease').length, 0, '轻点不是拖拽,不震')
})

test('松手吸回:弹簧从手指速度起跑(往上甩回去比慢放更快到位),只通知一次 snap', () => {
  const settleFrames = (lastStep, stepMs) => {
    const gs = loadWxs(); const { panel, owner } = rig()
    gs.sheetSpring('o1', '', owner, panel); runFrames(owner); gs.sheetSpring('s1', 'o1', owner, panel)
    let t = 20000
    touch(gs, owner, 'sheetStart', 300, t)
    for (const dy of [30, 30, 30]) touch(gs, owner, 'sheetMove', (300 + dy * 3), (t += 100))
    touch(gs, owner, 'sheetMove', 390 + lastStep, (t += stepMs))
    touch(gs, owner, 'sheetEnd', 0, t)
    assert.equal(called(owner, '_onGestureRelease', 'snap').length, 1)
    assert.equal(called(owner, '_onGestureRelease').length, 1)
    let reached = 0
    runFrames(owner, { onFrame: (i) => { if (!reached && offsetOf(last(panel)) <= 1) reached = i } })
    assert.deepEqual(last(panel), { transform: '', transition: '', opacity: '' }, '回到最高档且进场类已摘 ⇒ 撤掉行内值')
    return reached
  }
  const slow = settleFrames(0, 100)
  const flick = settleFrames(-60, 16)   // 末段往上 3.75 px/ms
  assert.ok(flick < slow, `往上甩(${flick} 帧)应比慢放(${slow} 帧)更快回到顶`)
})

test('从往上拽的阻尼位置松手:松手那一帧不跳(阻尼段原样显示)', () => {
  const gs = loadWxs(); const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner); gs.sheetSpring('s1', 'o1', owner, panel)
  touch(gs, owner, 'sheetStart', 300, 30000)
  touch(gs, owner, 'sheetMove', 200, 30100)
  assert.equal(offsetOf(last(panel)), -25)
  touch(gs, owner, 'sheetEnd', 0, 30100)
  runFrames(owner, { max: 1 })
  assert.ok(Math.abs(offsetOf(last(panel)) - -25) < 6, '第一帧应从 -25 附近继续,不能跳到 -4')
  runFrames(owner)
  assert.equal(offsetOf(last(panel)), null)
})

test('blocked(dirty / 不许随手关):过阈值也弹回 0,只通知 blocked', () => {
  const gs = loadWxs(); const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner); gs.sheetSpring('s1', 'o1', owner, panel)
  const ds = Object.assign({}, GRIP, { blocked: true })
  let t = 40000
  touch(gs, owner, 'sheetStart', 300, t, ds)
  for (let i = 1; i <= 10; i++) touch(gs, owner, 'sheetMove', 300 + 25 * i, (t += 100), ds)
  touch(gs, owner, 'sheetEnd', 0, t, ds)
  assert.deepEqual(owner.calls.filter((c) => c.name === '_onGestureRelease').map((c) => c.detail.action), ['blocked'])
  runFrames(owner)
  assert.deepEqual(last(panel), { transform: '', transition: '', opacity: '' })
})

test('宿主没接这次关闭(gcmd):从屏外弹回最高档,遮罩跟着回暗', () => {
  const gs = loadWxs(); const { panel, mask, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner); gs.sheetSpring('s1', 'o1', owner, panel)
  let t = 50000
  touch(gs, owner, 'sheetStart', 300, t); touch(gs, owner, 'sheetMove', 340, (t += 16)); touch(gs, owner, 'sheetMove', 390, (t += 16))
  touch(gs, owner, 'sheetEnd', 0, t); runFrames(owner)
  gs.sheetCmd(1, 0, owner, panel)
  runFrames(owner)
  assert.deepEqual(last(panel), { transform: '', transition: '', opacity: '' })
  assert.deepEqual(last(mask), { opacity: '', transition: '' })
})

/* ——— 负控 ——— */

test('负控:拿掉过冲软收,8rpx 上限用例必须判红', () => {
  const gs = loadWxs((s) => s.replace('var disp = raw ? y : overshootDisplay(y, sp.floor, sp.cap);', 'var disp = y;'))
  const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner)
  assert.ok(Math.min(...offsets(panel)) < -CAP - 0.05, '不软收时原始过冲应超过 8rpx —— 否则上面那条用例是恒真的')
})

test('负控:退场改用欠阻尼(c=26),不过冲用例必须判红', () => {
  const gs = loadWxs((s) => s.replace('spGo(ins, st, sp.hid, springCritical(SPRING_K, SPRING_M), vs > 0 ? vs : 0);', 'spGo(ins, st, sp.hid, SPRING_C, vs > 0 ? vs : 0);'))
  const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner)
  let t = 60000
  touch(gs, owner, 'sheetStart', 300, t); touch(gs, owner, 'sheetMove', 340, (t += 16)); touch(gs, owner, 'sheetMove', 420, (t += 16))
  touch(gs, owner, 'sheetEnd', 0, t); runFrames(owner)
  assert.ok(Math.max(...offsets(panel)) > 654 + 0.1, '欠阻尼退场应冲过终点 —— 否则不过冲用例是恒真的')
})

test('负控:接住时不停旧帧链,用例必须判红', () => {
  const gs = loadWxs((s) => s.replace('sp.run = false; sp.tok = sp.tok + 1;\n      caught = true;', 'caught = true;'))
  const { panel, owner } = rig()
  gs.sheetSpring('o1', '', owner, panel); runFrames(owner, { max: 6 })
  touch(gs, owner, 'sheetStart', 300, 5000)
  const n = panel.styles.length
  runFrames(owner, { max: 5 })
  assert.notEqual(panel.styles.length, n)
})

/* ——— 组件侧 ——— */

function loadComponent() {
  const src = fs.readFileSync(SHEET_JS, 'utf8')
  let captured = null
  const fn = vm.compileFunction(src, ['require', 'module', 'exports', 'Component', 'getApp', 'wx'], { filename: SHEET_JS })
  const prevBehavior = global.Behavior
  global.Behavior = (o) => o
  try {
    fn(Module.createRequire(SHEET_JS), { exports: {} }, {}, (o) => { captured = o }, () => ({ globalData: {} }),
      { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20 }) })
  } finally { global.Behavior = prevBehavior }
  return captured
}
function instance(def, data) {
  const events = []
  const propDefaults = {}
  for (const [k, v] of Object.entries(def.properties || {})) propDefaults[k] = v && v.value
  const inst = {
    data: Object.assign({}, propDefaults, def.data, { _closing: false, show: true, _handoffIn: false, reducedMotion: false, anchorSelector: '' }, data),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() },
    triggerEvent(name, detail) { events.push({ name, detail }) },
    createSelectorQuery() { return { select() { return { boundingClientRect(cb) { return { exec() { cb({ height: 300 }) } } } } } } },
    events,
  }
  for (const [k, v] of Object.entries(def.methods)) inst[k] = v.bind(inst)
  return inst
}
function clearTimers(inst) { clearTimeout(inst._springTimer); clearTimeout(inst._dragOutTimer) }

test('组件:普通弹层走弹簧进场;morph 不走(减动效下 morph 也走 150ms 淡入)', () => {
  const def = loadComponent()
  assert.equal(instance(def, {})._enterData()._springIn, true)
  assert.equal(instance(def, { anchorSelector: '#fab' })._enterData()._springIn, false)
  assert.equal(instance(def, { anchorSelector: '#fab', reducedMotion: true })._enterData()._springIn, true)
})

test('组件:挂载渲染完才发进场指令(贴内容高的等量完档位),停稳摘类并发撤样式指令', () => {
  const prevWx = global.wx
  global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }
  try {
    const def = loadComponent()
    const a = instance(def, {})
    a.setData(a._enterData())
    assert.equal(a.data._springCmd, '', '挂载那一帧不能起跑(视图层还没上屏)')
    a._afterEnter()
    assert.equal(a.data._measuring, false)
    assert.match(a.data._springCmd, /^o\d+$/)
    a._onSpringSettled()
    assert.equal(a.data._springIn, false)
    assert.match(a.data._springCmd, /^s\d+$/)
    clearTimers(a)
    const b = instance(def, { fixed: 'full', reducedMotion: true, _handoffIn: true })
    b.setData(b._enterData()); b._afterEnter()
    assert.match(b.data._springCmd, /^o\d+rh$/)
    clearTimers(b)
  } finally { global.wx = prevWx }
})

test('组件:视图层一直没回报停稳 ⇒ 兜底计时器摘掉进场类,面板不会卡在屏外', async () => {
  const def = loadComponent()
  const a = instance(def, { fixed: 'half' })
  a.setData(a._enterData()); a._afterEnter()
  await new Promise((r) => setTimeout(r, 1600))
  assert.equal(a.data._springIn, false)
})

test('组件:松手一次轻触觉(snap / dismiss / blocked 各一次),减动效不震', () => {
  const def = loadComponent()
  const prevWx = global.wx
  const buzz = []
  global.wx = { vibrateShort: (o) => buzz.push(o.type) }
  try {
    for (const action of ['snap', 'dismiss', 'blocked']) {
      const a = instance(def, {}); a._onGestureRelease({ action }); clearTimers(a)
    }
    assert.deepEqual(buzz, ['light', 'light', 'light'])
    const rm = instance(def, { reducedMotion: true }); rm._onGestureRelease({ action: 'snap' }); clearTimers(rm)
    assert.equal(buzz.length, 3, '减动效下不震')
  } finally { global.wx = prevWx }
})

test('组件:甩关时卸载等临界阻尼弹簧落完(≥ 360ms),减动效照旧立即', () => {
  const def = loadComponent()
  const a = instance(def, {}); a._enterData(); a._onGestureRelease({ action: 'dismiss' })
  assert.ok(a._exitMs >= 360); clearTimers(a)
  const rm = instance(def, { reducedMotion: true }); rm._enterData(); rm._onGestureRelease({ action: 'dismiss' })
  assert.equal(rm._exitMs, 250); clearTimers(rm)
})

/* ——— 接线 ——— */

test('wxml:抓手 / 头部带 data-spring,面板接 gspring 指令;根节点挂进场类', () => {
  const wxml = strip(fs.readFileSync(SHEET_WXML, 'utf8'))
  assert.match(/<view class="sh__grip"[\s\S]*?>/.exec(wxml)[0], /data-spring="1"/)
  assert.match(/<view class="sh__head [\s\S]*?>/.exec(wxml)[0], /data-spring="1"/)
  const panel = /<view class="sh__panel[\s\S]*?>/.exec(wxml)[0]
  assert.match(panel, /change:gspring="\{\{gs\.sheetSpring\}\}" gspring="\{\{_springCmd\}\}"/)
  assert.match(panel, /data-spring="1" data-mask="\.sh__mask"/)
  // #57 的高度跟内容走已在面板上挂了 data-rm,弹簧共用这一个,不重复写
  assert.match(panel, /data-rm="\{\{reducedMotion\}\}"/)
  assert.match(wxml, /\{\{_springIn \? 'sh--spring-in' : ''\}\}/)
})

test('wxss:进场不再占关键帧;起点态只用 transform / opacity;甩关时遮罩不从全暗重播', () => {
  const wxss = strip(fs.readFileSync(SHEET_WXSS, 'utf8'))
  assert.doesNotMatch(wxss, /@keyframes sh-up\b/)
  assert.doesNotMatch(wxss, /@keyframes sh-fade-in\b/)
  assert.doesNotMatch(wxss, /animation:\s*sh-(up|fade-in)\b/)
  assert.match(wxss, /\.sh\.sh--spring-in \.sh__panel \{ transform: translate3d\(0, 100vh, 0\); \}/)
  assert.match(wxss, /\.sh\.sh--spring-in \.sh__mask \{ opacity: 0; \}/)
  assert.match(wxss, /\.sh\.sh--spring-in\.sh--reduced-motion \.sh__panel \{ transform: none; opacity: 0; \}/)
  assert.match(wxss, /\.sh\.sh--drag-out \.sh__mask \{ animation: none; \}/)
  assert.match(wxss, /\.sh\.sh--morph \.sh__mask \{ opacity: 0; \}/)
  assert.match(wxss, /\.sh__mask \{[^}]*transition: opacity var\(--cy-motion-sheet-in\)/, 'morph 遮罩淡入的过渡写在系统静态替代覆盖得到的基础选择器上')
})

test('弹簧常数写在 WXS 里(不改 tokens),与原型 soft 档一致', () => {
  const wxs = fs.readFileSync(path.join(ROOT, 'utils/wxs/gesture.wxs'), 'utf8')
  assert.match(wxs, /var SPRING_K = 260;/)
  assert.match(wxs, /var SPRING_C = 26;/)
  assert.match(wxs, /var SPRING_M = 1;/)
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'style/tokens.wxss'), 'utf8'), /spring-k|spring-stiffness/)
})
