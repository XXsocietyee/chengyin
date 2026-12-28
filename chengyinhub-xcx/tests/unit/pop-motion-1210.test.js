'use strict'
// POP-MOTION 1210:弹层开 / 关动效对齐原型(spring.js liquidOpen / liquidClose、stop.js sheet close、core.js pop close、
// moregames.js popup())。逐项表见 docs/handoff/proto-parity-1208/AUDIT-POP-MOTION-1210.md。
//   A 角色卡(proto-sheet):关时先收回(sheetUnmorph)再卸载,380ms
//   B 指认确认 / 线索弹窗:从按下的控件长出(k260 c19),关时缩回(k700 c52)、遮罩 .3s 淡、360ms 卸载;收回途中不挡翻页
//   C 玩法开始卡 / 延伸任务(lk-popwrap):pop() 的长出 / 收回,遮罩 .25s(星尘 / 末世 .3s),250ms 卸载
//   每项都有「减少动态 = 直接到位 / 直接卸」
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function fakeTimers() {
  const q = []
  const real = { set: global.setTimeout, clear: global.clearTimeout }
  global.setTimeout = (fn, ms) => { const t = { fn, ms, dead: false }; q.push(t); return t }
  global.clearTimeout = (t) => { if (t && typeof t === 'object') t.dead = true }
  return {
    q,
    next() { const t = q.shift(); if (t && !t.dead) t.fn(); return t },
    flush() { let n = 0; while (q.length && n++ < 50) this.next() },
    restore() { global.setTimeout = real.set; global.clearTimeout = real.clear },
  }
}
function pathSet(data, patch) {
  Object.keys(patch).forEach((k) => {
    const parts = k.split('.')
    let o = data
    while (parts.length > 1) { const p = parts.shift(); o[p] = Object.assign({}, o[p]); o = o[p] }
    o[parts[0]] = patch[k]
  })
}

// ———————— A 角色卡 ————————
test('A 角色卡:proto-sheet 带 out,关时先收回 380ms 再卸载;减少动态直接卸;重开取消待卸', () => {
  const wxml = read('pages/play/cast-play.wxml')
  assert.match(wxml, /<proto-sheet wx:if="\{\{cast\.card\.show\}\}" show out="\{\{cast\.card\.out\}\}"/)
  const src = read('pages/play/utils/cast-play.js')
  const m = /closeCastCard\(\) \{[\s\S]*?\n {4}\},/.exec(src)
  assert.ok(m, 'closeCastCard 在')
  const timers = fakeTimers()
  try {
    const close = vm.runInNewContext('({' + m[0] + '})', { setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, motionScale: () => 1 }).closeCastCard
    const page = { data: { reducedMotion: false, cast: { card: { show: true, id: 'a' } } }, setData(p) { pathSet(this.data, p) } }
    close.call(page)
    assert.equal(page.data.cast.card.out, true, '先收回')
    assert.equal(page.data.cast.card.show, true, '收回途中还挂着')
    assert.equal(timers.q[0].ms, 380, '原型 sheet close:380ms 后移除')
    close.call(page)
    assert.equal(timers.q.length, 1, '收回途中再点不重排')
    timers.flush()
    assert.equal(page.data.cast.card.show, false)
    assert.equal(page.data.cast.card.out, false)
    const rm = { data: { reducedMotion: true, cast: { card: { show: true, id: 'a' } } }, setData(p) { pathSet(this.data, p) } }
    close.call(rm)
    assert.equal(rm.data.cast.card.show, false, '减少动态直接卸')
    assert.equal(timers.q.length, 0)
  } finally { timers.restore() }
  assert.match(src, /clearTimeout\(this\._castCardT\);\n {6}this\.setData\(\{ 'cast\.card': Object\.assign\(card, \{ in: !!this\.data\.reducedMotion, out: false \}\) \}/, '重开先取消待卸、out 归零')
})

// ———————— B 指认确认 / 线索 ————————
function accusation(reducedMotion) {
  let def
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx }
  global.Component = (d) => { def = d }
  global.Behavior = (o) => o
  global.wx = { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}), vibrateShort() {}, getStorageSync: () => '' }
  const file = require.resolve('../../pages/playkit/components/playkit-accusation/index.js')
  delete require.cache[file]
  require(file)
  Object.assign(global, prev)
  const events = []
  const inst = Object.assign({}, def.methods, {
    data: Object.assign({}, def.data, { reducedMotion, inline: false, suspects: [{ id: 'A', name: '甲' }, { id: 'B', name: '乙' }], cur: 0, pins: [{ name: '票根' }] }),
    setData(p) { Object.assign(this.data, p) },
    triggerEvent(n, d) { events.push([n, d]) },
  })
  return { inst, events }
}

test('B 指认确认:从按下的「指认」长出,关时缩回,遮罩淡 .3s,360ms 后卸载;收回途中可翻页', () => {
  const timers = fakeTimers()
  try {
    const { inst } = accusation(false)
    inst.onPressOrigin({ left: 200, top: 700, width: 160, height: 48 })
    inst.onConfirm()
    assert.equal(inst.data.confirmOpen, true)
    assert.equal(inst.data.cfOn, false, '先落起点')
    timers.next()
    assert.equal(inst.data.cfOn, true)
    assert.equal(inst.data.cfCmd, 'open|1|200,700,160,48', 'morph.wxs popCmd 从按钮矩形长出')
    inst.onConfirmCancel()
    assert.equal(inst.data.cfOut, true)
    assert.equal(inst.data.cfOn, false, '遮罩淡出')
    assert.equal(inst.data.cfCmd, 'close|1', '缩回起点')
    assert.equal(inst.data.confirmOpen, true, '收回途中还挂着')
    const out = timers.q[timers.q.length - 1]
    assert.equal(out.ms, 360, '原型 popup close:360ms 后移除')
    inst.onFlipNext()
    assert.equal(inst.data.inIdx, 1, '原型 close 时 cfOpen 当场置假:收回途中「再想想」照常翻')
    timers.flush()
    assert.equal(inst.data.confirmOpen, false)
    assert.equal(inst.data.cfOut, false)
    assert.equal(inst.data.cfCmd, '')
  } finally { timers.restore() }
})

test('B 指认确认:「确认指认」收回与提交同时起;收回途中再点不重交', () => {
  const timers = fakeTimers()
  try {
    const { inst, events } = accusation(false)
    inst.onConfirm(); timers.next()
    inst.onConfirmGo()
    assert.deepEqual(events, [['submit', { optionId: 'A' }]])
    assert.equal(inst.data.cfOut, true)
    inst.onConfirmGo()
    assert.equal(events.length, 1)
    timers.flush()
    assert.equal(inst.data.confirmOpen, false)
  } finally { timers.restore() }
})

test('B 线索弹窗:同一条长出 / 收回;起点超过 2s 不用(中心药丸);减少动态直接开关', () => {
  const timers = fakeTimers()
  const realNow = Date.now
  try {
    const { inst } = accusation(false)
    let now = 10000
    Date.now = () => now
    inst.onPressOrigin({ left: 10, top: 20, width: 30, height: 40 })
    now += 2500
    inst.onOpenClue({ currentTarget: { dataset: { i: 0 } } })
    timers.next()
    assert.equal(inst.data.clueOpen, 0)
    assert.equal(inst.data.cfCmd, 'open|1|', '旧起点不用,morph.wxs 从中心 80×44 药丸长')
    inst.onCloseClue()
    assert.equal(inst.data.cfCmd, 'close|1')
    assert.equal(inst.data.clueOpen, 0, '收回途中内容还在')
    timers.flush()
    assert.equal(inst.data.clueOpen, -1)
    const r = accusation(true).inst
    r.onConfirm()
    assert.equal(r.data.cfOn, true); assert.equal(r.data.cfCmd, '')
    r.onConfirmCancel()
    assert.equal(r.data.confirmOpen, false, '减少动态直接卸')
    assert.equal(timers.q.filter((t) => !t.dead).length, 0)
  } finally { timers.restore(); Date.now = realNow }
})

test('B 指认 WXML / WXSS:两个面板挂 morph.wxs popCmd,按钮与便签报起点,收回途中点击穿过', () => {
  const wxml = read('pages/playkit/components/playkit-accusation/index.wxml')
  assert.match(wxml, /<wxs module="mo" src="\.\.\/\.\.\/\.\.\/\.\.\/components\/proto-pop\/morph\.wxs" \/>/)
  assert.equal((wxml.match(/class="ac-cf__panel[^"]*" change:cmd="\{\{mo\.popCmd\}\}" cmd="\{\{cfCmd\}\}" data-ms="\{\{cfMs\}\}" data-rm="\{\{reducedMotion\}\}"/g) || []).length, 2)
  assert.equal((wxml.match(/class="g-btn ac__go" bindtap="onConfirm" bindtouchstart="\{\{press\.down\}\}"[^>]*data-origin="1"/g) || []).length, 2, '两处「指认 X」都报起点(原型 .sbtn2 在 LIQ_PRESS)')
  assert.match(wxml, /class="ac__pin"[^>]*bindtap="onOpenClue" bindtouchstart="\{\{press\.down\}\}" data-off="1" data-origin="1"/, '便签只报起点不挤(原型便签不在 LIQ_PRESS)')
  assert.equal((wxml.match(/\{\{cfOut \? 'is-out' : ''\}\}/g) || []).length, 2)
  assert.equal((wxml.match(/class="ac-cf__mask ac-scrim"[^>]*style="--ms:\{\{cfMs\}\}"/g) || []).length, 2, '慢放倍数进遮罩 --ms(遮罩淡出跟着慢放)')
  const css = read('pages/playkit/components/playkit-accusation/index.wxss')
  assert.match(css, /\.ac-cf\.is-out \{ pointer-events: none; \}/, '原型 .mg-popw.out')
  assert.match(css, /\.ac-cf__mask \{ background: rgba\(0, 0, 0, \.5\); transition: opacity calc\(\.3s \* var\(--ms, 1\)\); \}/, '原型 .mg-popw background .3s')
})

test('B playkit press.wxs:data-origin 先报矩形(在 off / rm 之前),再按原值挤', () => {
  const mod = { exports: {} }
  vm.runInNewContext(read('pages/playkit/utils/wxs/press.wxs'), { module: mod, Math, getDate: () => ({ getTime: () => 0 }) })
  const calls = []
  const owner = { callMethod(n, r) { calls.push([n, r]) }, requestAnimationFrame() {} }
  const el = (ds) => { const st = {}; return { getDataset: () => ds, getState: () => st, setStyle() {}, getBoundingClientRect: () => ({ left: 1, top: 2, width: 3, height: 4 }) } }
  const pin = el({ origin: 1, off: 1 })
  mod.exports.down({ instance: pin }, owner)
  assert.equal(JSON.stringify(calls), JSON.stringify([['onPressOrigin', { left: 1, top: 2, width: 3, height: 4 }]]))
  assert.equal(pin.getState().live, undefined, 'off:只报起点不挤')
  const go = el({ origin: 1, rm: 0 })
  mod.exports.down({ instance: go }, owner)
  assert.equal(calls.length, 2)
  assert.equal(go.getState().tx, 0.93); assert.equal(go.getState().k, 520)
  mod.exports.down({ instance: el({}) }, owner)
  assert.equal(calls.length, 2, '没有 data-origin 不报')
})

// ———————— C lk-popwrap ————————
function lkHost(reducedMotion) {
  delete require.cache[require.resolve('../../pages/play/utils/lk-pop-motion.js')]
  return { data: { reducedMotion }, _pressOrigin: { left: 30, top: 400, width: 330, height: 90, at: Date.now() }, setData(p) { pathSet(this.data, p) } }
}
test('C lk-popwrap:开 30ms 后 is-on + 从按下的站卡长出;关缩回 + 250ms 卸载;减少动态直接开关', () => {
  const timers = fakeTimers()
  try {
    const { lkPopIn, lkPopOut, OUT_MS, IN_DELAY_MS } = require('../../pages/play/utils/lk-pop-motion.js')
    assert.equal(OUT_MS, 250, '原型 core.js pop close:250ms 后移除')
    assert.equal(IN_DELAY_MS, 30, '原型 pop:30ms 后加 .on')
    const page = lkHost(false)
    lkPopIn(page)
    assert.deepEqual(page.data.lkMo, { on: false, out: false, cmd: '', ms: 1 })
    assert.equal(timers.q[0].ms, 30)
    timers.next()
    assert.equal(page.data.lkMo.on, true)
    assert.equal(page.data.lkMo.cmd, 'open|1|30,400,330,90')
    let gone = 0
    assert.equal(lkPopOut(page, () => { gone++ }), true)
    assert.equal(page.data.lkMo.out, true); assert.equal(page.data.lkMo.on, false); assert.equal(page.data.lkMo.cmd, 'close|1')
    assert.equal(lkPopOut(page, () => { gone++ }), false, '收回途中再点不重复')
    assert.equal(timers.q[timers.q.length - 1].ms, 250)
    timers.flush()
    assert.equal(gone, 1); assert.equal(page.data.lkMo.out, false)
    const rm = lkHost(true)
    lkPopIn(rm)
    assert.equal(rm.data.lkMo.on, true); assert.equal(rm.data.lkMo.cmd, '')
    let g2 = 0
    lkPopOut(rm, () => { g2++ })
    assert.equal(g2, 1, '减少动态直接卸')
  } finally { timers.restore() }
})

test('C lk-popwrap 接线:两张弹窗挂 lkmo.popCmd,开走 lkPopIn、关走 lkPopOut;遮罩时长按外观', () => {
  assert.match(read('pages/play/index.wxml'), /<wxs src="\.\.\/\.\.\/components\/proto-pop\/morph\.wxs" module="lkmo" \/>/)
  for (const [f, show] of [['pages/play/play-stage.wxml', 'kitStart'], ['pages/play/play-topbar.wxml', 'storyTasks']]) {
    const w = read(f)
    const at = w.indexOf('wx:if="{{' + show + '.show}}"')
    assert.ok(at > 0, f)
    const block = w.slice(w.lastIndexOf('<view', at), w.indexOf('<view class="ks__h"', at))
    assert.match(block, /class="lk-popwrap lk-popwrap--mo \{\{lkMo\.on \? 'is-on' : ''\}\} \{\{lkMo\.out \? 'is-out' : ''\}\} \{\{reducedMotion \? 'is-rm' : ''\}\}"/, f)
    assert.match(block, /<view class="lk-pop ks" change:cmd="\{\{lkmo\.popCmd\}\}" cmd="\{\{lkMo\.cmd\}\}" data-ms="\{\{lkMo\.ms \|\| 1\}\}" data-rm="\{\{reducedMotion\}\}">/, f)
  }
  const pops = read('pages/play/utils/play-stage-pops.js') + read('subpackagePass/play/utils/play-stage-pops-acts.js')
  assert.match(pops, /closeKitStart\(\) \{ lkPopOut\(this, \(\) => this\.setData\(\{ 'kitStart\.show': false \}\)\); \}/)
  assert.match(pops, /\} \}, \(\) => lkPopIn\(this\)\);/)
  const kc = read('pages/play/utils/story-kit-card.js')
  assert.match(kc, /closeStoryTasks\(\) \{ lkPopOut\(this, \(\) => this\.setData\(\{ 'storyTasks\.show': false \}\)\); \}/)
  assert.match(kc, /extDeck: \{ idx: 0, flipping: false \} \}, \(\) => lkPopIn\(this\)\)/)
  const css = read('pages/play/play-stage.wxss')
  assert.match(css, /\.lk-popwrap--mo \.lk-pop-mask \{ opacity: 0; transition: opacity calc\(\.25s \* var\(--ms, 1\)\); \}/, '原型 .popw fadeIn / fadeOut .25s')
  assert.match(css, /\.look--stardust \.lk-popwrap--mo \.lk-pop-mask, \.look--survival \.lk-popwrap--mo \.lk-pop-mask \{ transition-duration: calc\(\.3s \* var\(--ms, 1\)\); \}/, '原型 popskin:星尘 / 末世进场只淡底色 .3s')
  assert.match(css, /\.lk-popwrap--mo\.is-out \{ pointer-events: none; \}/)
  assert.match(css, /\.lk-popwrap--mo\.is-rm \.lk-pop-mask, \.lk-popwrap--mo\.is-rm \.lk-pop \{ opacity: 1; transition: none; \}/, '减少动态')
  assert.doesNotMatch(read('pages/play/play-stage.wxml'), /lk-popwrap--branch lk-popwrap--mo/, '岔路弹窗(原型 .gpopw)另有规格,不在这一组')
})

test('C 弹窗长出 / 收回的弹簧值就是原型 spring.js(morph.wxs popCmd:开 k260 c19、关 k700 c52、opacity .16s 延 .06s)', () => {
  const src = read('components/proto-pop/morph.wxs')
  assert.match(src, /popRun\(inst, 'in', 260, 19\)/)
  assert.match(src, /popRun\(inst, 'out', 700, 52\)/)
  assert.match(src, /st\.tr = 'opacity ' \+ sec\(0\.16, s\) \+ ' ' \+ sec\(0\.06, s\)/)
  assert.match(src, /if \(m\.dir === 'in' && !m\.shown && t - m\.t0 >= 40\) \{ m\.shown = true; st\.tr = 'opacity ' \+ sec\(0\.18, m\.sc\)/)
})

// ———————— D 按压弹簧补齐(原型 LIQ_PRESS 里有、弹层上还只有 CSS 按下态的三颗)————————
test('D 原型 LIQ_PRESS 里的弹层按钮都挂 press.wxs:章间路线卡「腾讯地图」(.rcard .b)、指认结局「继续」、线索「收起」(.sbtn2)', () => {
  const rf = read('pages/playkit/components/route-fly/index.wxml')
  assert.match(rf, /class="op2__go lg__go2" wx:if="\{\{legNav\}\}" bindtap="onNav" bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-press-rm="\{\{reducedMotion\}\}"/)
  const ac = read('pages/playkit/components/playkit-accusation/index.wxml')
  assert.match(ac, /class="ac__end-btn" bindtap="onClose" bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-big="1" data-rm="\{\{reducedMotion \? 1 : 0\}\}"/)
  assert.match(ac, /class="ac-cf__ghost" bindtap="onCloseClue" bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-big="1" data-rm="\{\{reducedMotion \? 1 : 0\}\}"/)
})
