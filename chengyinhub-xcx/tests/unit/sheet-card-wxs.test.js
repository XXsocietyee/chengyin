// 悬浮卡 · 分页 · 长成整页(业主 2026-12-05 第二条:「带切换的弹窗都长这样」)
//
// 在 Node 里直接跑 utils/wxs/fit.wxs(分页 pg*)与 utils/wxs/gesture.wxs(长成整页 grow*),假视图层 + 可控时钟 + 手动推帧。
// 钉的是每一帧「看起来」是什么样:
//   · 横向拖到一半:当前页与相邻页 1:1 跟手,卡片高度正好在两页高度的正中间(不是松手后才变)
//   · 松手过半 / 甩够快:同一根弹簧把页和高度一起送到位,回调逻辑层换页;逻辑层换完那一下撤干净、高度不跳
//   · 没过闸:页和高度一起弹回,不回调
//   · 页签 / 按钮(改 page):同一根弹簧;减动效:不滑,直接换页
//   · 首页往右:25% 阻尼,没有邻居、高度不动;竖着拖:不接
//   · 长成整页:进度一半时插边距 / 顶边 / 遮罩压暗都在一半;落定回调;往回拉还原
//   · 只写 transform / opacity / visibility / clip-path / 一次性 min-height;新样式里没有过渡与关键帧
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function load(rel, clock) {
  const module = { exports: {} }
  vm.runInNewContext(read(rel), { module, Math, String, Number, parseFloat, getDate: () => ({ getTime: () => clock.t }) }, { filename: rel })
  return module.exports
}

/* 合并语义的假节点(真机 setStyle 是否合并不保证,所以 WXS 每次写全一组键;这里按合并模拟,读到的是最后的值) */
function el(props = {}) {
  return Object.assign({
    style: {},
    writes: [],
    classes: new Set(),
    dataset: {},
    setStyle(s) { Object.assign(this.style, s); this.writes.push(Object.assign({}, s)) },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    getDataset() { return this.dataset },
  }, props)
}

const tx = (node) => { const m = /translate3d\((-?[\d.]+)(?:px)?,(-?[\d.]+)(?:px)?,0\)/.exec(node.style.transform || ''); return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 0, y: 0 } }

/* ——— 分页:三页,自然高 200 / 320 / 140;面板 = 120(抓手 + 页签 + 底部按钮)+ 分页高,封顶 700 ——— */
function pagerRig({ heights = [200, 320, 140], rm = false, W = 360 } = {}) {
  const clock = { t: 1000 }
  const view = { on: 0 }
  const pages = heights.map((h) => el({ h, getBoundingClientRect() { return { width: W, height: this.h } } }))
  const pager = el({ getBoundingClientRect() {
    const pin = parseFloat(this.style['min-height']) || 0
    return { width: W, height: Math.max(pages[view.on].h, pin) }
  } })
  pager.dataset = { n: heights.length, rm, off: false }
  const panel = el({ getBoundingClientRect() { return { width: W, height: Math.min(700, 120 + pager.getBoundingClientRect().height) } } })
  panel.dataset = { fit: true, rm, off: false, fithost: '.sh__panel', fitroot: '.sh', fitcls: 'sh--fitting', fitrise: '.sh__shell,.sh__body', fitmode: 'bottom' }
  const root = el()
  const body = el()
  const shell = el()
  const frames = []
  const calls = []
  const state = {}
  const map = { '.sh__panel': panel, '.sh': root, '.sh__body': body, '.sh__shell': shell }
  pages.forEach((p, i) => { map['.sh__page-' + i] = p })
  const owner = {
    getState: () => state,
    selectComponent: (sel) => map[sel] || null,
    requestAnimationFrame: (fn) => { frames.push(fn) },
    callMethod: (name, detail) => { calls.push({ name, detail }) },
  }
  const fit = load('utils/wxs/fit.wxs', clock)
  fit.pgOn(0, undefined, owner, pager)          // 首次挂载
  fit.pgTo(0, undefined, owner, pager)
  const visible = () => panel.getBoundingClientRect().height - tx(body).y
  const step = (ms = 16) => { const batch = frames.splice(0); clock.t += ms; batch.forEach((fn) => fn()); return visible() }
  const run = (max = 300) => { const seen = []; for (let i = 0; i < max && frames.length; i++) seen.push(step()); return seen }
  /* 逻辑层换占位页(_onPageSettled → setData _pageOn) */
  const ack = () => {
    const c = calls.filter((x) => x.name === '_onPageSettled').pop()
    const prev = view.on
    view.on = c.detail.index
    fit.pgOn(view.on, prev, owner, pager)
  }
  let t = 5000
  let x = 200
  const ev = () => ({ currentTarget: { dataset: pager.dataset }, instance: pager, touches: [{ clientX: x, clientY: 400 }], timeStamp: t })
  const touch = {
    start(at = 200) { x = at; fit.pgStart(ev(), owner) },
    move(dx, ms = 16) { x += dx; t += ms; return fit.pgMove(ev(), owner) },
    end() { fit.pgEnd({ currentTarget: { dataset: pager.dataset }, touches: [], timeStamp: t }, owner) },
  }
  return { clock, view, pages, pager, panel, root, body, frames, calls, state, owner, fit, visible, step, run, ack, touch, W }
}

test('纯函数:高度按进度线性插值;松手判定 = 甩动方向 / 过半', () => {
  const { fit } = pagerRig()
  assert.equal(fit.pageHeight(320, 440, 0), 320)
  assert.equal(fit.pageHeight(320, 440, 0.5), 380)
  assert.equal(fit.pageHeight(320, 440, 1), 440)
  assert.equal(fit.pageRelease(-200, 0, 360, true), true, '过半换页')
  assert.equal(fit.pageRelease(-100, 0, 360, true), false, '没过半弹回')
  assert.equal(fit.pageRelease(-60, -0.8, 360, true), true, '往目标方向甩够快:换页')
  assert.equal(fit.pageRelease(-250, 0.8, 360, true), false, '往回甩:取消')
  assert.equal(fit.pageRelease(-300, 0, 360, false), false, '那一侧没有页')
})

test('横向拖到一半:两页 1:1 跟手,卡片高度正好在两页之间(拖动途中就在变,不等松手)', () => {
  const r = pagerRig()
  assert.equal(r.visible(), 320)
  r.touch.start()
  r.touch.move(-10)                               // 过死区:从这里起算
  const seen = []
  for (let i = 0; i < 9; i++) { r.touch.move(-20); seen.push(r.visible()) }   // 共 -180 = 半页
  assert.equal(tx(r.pages[0]).x, -180, '当前页 1:1 跟手')
  assert.equal(tx(r.pages[1]).x, 180, '相邻页贴在右边')
  assert.equal(r.pages[1].style.visibility, 'visible')
  assert.equal(r.visible(), 380, '高度 = 320 与 440 的正中间')
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], '拖动途中高度逐帧跟着变')
  assert.ok(r.root.classes.has('sh--fitting'), '背景壳接手画卡片底')
  assert.equal(r.pager.style['min-height'], '320px', '只钉一次:两页较高者')
  const pins = r.pager.writes.filter((w) => 'min-height' in w).length
  assert.equal(pins, 1, '拖动途中不逐帧改布局')
  assert.equal(r.calls.length, 0)
})

test('松手过半:页和高度同一根弹簧到位,回调换页;逻辑层换完那一下撤干净,高度不跳', () => {
  const r = pagerRig()
  r.touch.start(); r.touch.move(-10)
  for (let i = 0; i < 11; i++) r.touch.move(-20)   // -220
  r.touch.end()
  const seen = r.run()
  const last = seen[seen.length - 1]
  assert.ok(Math.abs(last - 440) < 0.6, `落到新页高度 440,实际 ${last}`)
  assert.deepEqual(r.calls.map((c) => c.name), ['_onPageSettled'])
  assert.equal(r.calls[0].detail.index, 1)
  assert.equal(r.calls[0].detail.swipe, true)
  r.ack()
  assert.ok(Math.abs(r.visible() - 440) < 0.6, '换占位页的同一帧:高度不跳')
  assert.equal(r.pages[0].style.transform, '')
  assert.equal(r.pages[1].style.transform, '')
  assert.equal(r.pages[1].style.visibility, '')
  assert.equal(r.pager.style['min-height'], '')
  assert.equal(r.body.style.transform, '')
  assert.ok(!r.root.classes.has('sh--fitting'))
  r.run()
  assert.equal(r.visible(), 440, '估算与实测一致:高度弹簧什么都不做')
})

test('没过闸就松手:页和高度一起弹回,不回调、样式清干净', () => {
  const r = pagerRig()
  r.touch.start(); r.touch.move(-10)
  for (let i = 0; i < 5; i++) r.touch.move(-20, 60)   // -100,慢
  assert.ok(Math.abs(r.visible() - (320 + 120 * 100 / 360)) < 0.1, '拖了 100 / 360,高度走了同样比例')
  r.touch.end()
  r.run()
  assert.equal(r.calls.length, 0)
  assert.equal(r.visible(), 320)
  assert.equal(r.pages[0].style.transform, '')
  assert.equal(r.pager.style['min-height'], '')
  assert.ok(!r.root.classes.has('sh--fitting'))
})

test('变矮的页:盒子钉在高的那页,上沿往下走;一半时同样在正中间', () => {
  const r = pagerRig()
  r.fit.pgOn(1, 0, r.owner, r.pager); r.view.on = 1   // 先停在 320 那页(面板 440)
  r.touch.start(); r.touch.move(-10)
  for (let i = 0; i < 9; i++) r.touch.move(-20)
  assert.equal(r.visible(), (440 + 260) / 2)
  assert.equal(r.panel.getBoundingClientRect().height, 440, '布局盒仍是高的那页')
})

test('页签 / 按钮改 page:同一根弹簧,隔页直接把目标页放在旁边;落定回调', () => {
  const r = pagerRig()
  r.fit.pgTo(2, 0, r.owner, r.pager)
  assert.equal(tx(r.pages[2]).x, 360, '目标页放在右边')
  const seen = r.run()
  assert.ok(seen.length > 5, '有过程,不是一步到位')
  assert.ok(Math.abs(seen[seen.length - 1] - 260) < 0.6)
  assert.equal(r.calls[0].detail.index, 2)
  assert.equal(r.calls[0].detail.swipe, false)
  r.ack()
  assert.equal(r.visible(), 260)
})

test('弹到一半被手指接住:从画面上的位置接着跟手,不跳', () => {
  const r = pagerRig()
  r.fit.pgTo(1, 0, r.owner, r.pager)
  for (let i = 0; i < 4; i++) r.step()
  const x0 = tx(r.pages[0]).x
  const h0 = r.visible()
  r.touch.start()
  assert.equal(tx(r.pages[0]).x, x0)
  r.touch.move(1)
  assert.ok(Math.abs(tx(r.pages[0]).x - (x0 + 1)) < 0.2, '接住后 1:1')
  assert.ok(Math.abs(r.visible() - h0) < 1)
})

test('首页往右:25% 阻尼,没有邻居、高度不动;竖着拖不接', () => {
  const r = pagerRig()
  r.touch.start(); r.touch.move(10)
  for (let i = 0; i < 5; i++) r.touch.move(20)
  assert.equal(tx(r.pages[0]).x, 25)
  assert.equal(r.visible(), 320)
  assert.ok(!r.root.classes.has('sh--fitting'))
  r.touch.end(); r.run()
  assert.equal(r.pages[0].style.transform, '')

  const v = pagerRig()
  v.touch.start()
  const before = v.pages[0].writes.length
  v.fit.pgMove({ currentTarget: { dataset: v.pager.dataset }, touches: [{ clientX: 198, clientY: 420 }], timeStamp: 6000 }, v.owner)
  v.fit.pgMove({ currentTarget: { dataset: v.pager.dataset }, touches: [{ clientX: 150, clientY: 500 }], timeStamp: 6016 }, v.owner)
  assert.equal(v.pages[0].writes.length, before, '竖向手势交给正文滚动')
})

test('减动效:不滑不跟手;过闸 / 点页签直接换页,新页淡入', () => {
  const r = pagerRig({ rm: true })
  r.fit.pgTo(1, 0, r.owner, r.pager)
  assert.equal(r.calls[0].detail.index, 1, '点页签立刻换')
  assert.equal(r.pages[1].writes.filter((w) => w.transform).length, 0)
  r.ack()
  assert.equal(r.pages[1].style.opacity, '0')
  r.run()
  assert.equal(r.pages[1].style.opacity, '1')
  assert.match(r.pages[1].style.transition, /^opacity 150ms/)

  const s = pagerRig({ rm: true })
  s.touch.start(); s.touch.move(-10)
  for (let i = 0; i < 8; i++) s.touch.move(-20)
  assert.equal(s.pages[0].writes.filter((w) => w.transform).length, 0, '不跟手')
  s.touch.end()
  assert.equal(s.calls[0].detail.index, 1)
})

/* ——— 长成整页(gesture.wxs) ——— */
function growRig() {
  const clock = { t: 1000 }
  // 卡片:左右插 12,底边离屏 20,顶 460,高 320;窗口 800;面板上限 max-height 640(full 80%)⇒ 整页顶 160 ⇒ G = 300
  const panel = el({
    getBoundingClientRect() { return { top: 460, left: 12, width: 366, height: 320 } },
    getComputedStyle(keys) { return keys[0] === 'max-height' ? { 'max-height': '640px' } : {} },
  })
  panel.dataset = { fitrise: '.sh__grip,.sh__body', grow: true, rm: false, off: false }
  const map = { '.sh__panel': panel, '.sh': el(), '.sh__grip': el(), '.sh__body': el(), '.sh__footer': el(), '.sh__veil': el(), '.sh__mask': el({ getBoundingClientRect() { return { width: 390, height: 800 } } }) }
  const frames = []
  const calls = []
  const state = {}
  const owner = {
    getState: () => state,
    selectComponent: (sel) => map[sel] || null,
    requestAnimationFrame: (fn) => { frames.push(fn) },
    callMethod: (name, detail) => { calls.push({ name, detail }) },
  }
  const gs = load('utils/wxs/gesture.wxs', clock)
  gs.growOn(false, undefined, owner, panel)
  const run = (max = 300) => { let n = 0; while (frames.length && n < max) { const b = frames.splice(0); clock.t += 16; b.forEach((f) => f()); n++ } return n }
  const ds = (extra) => Object.assign({ panel: '.sh__panel', root: '.sh', dragcls: 'sh--dragging', off: false, blocked: false, rm: false, wh: 800, grow: true, grown: false }, extra)
  const drag = (steps, extra = {}, stepMs = 16) => {
    const dataset = ds(extra)
    let t = 1000; let y = 500
    const ev = () => ({ currentTarget: { dataset }, touches: [{ clientX: 100, clientY: y }], timeStamp: t })
    gs.sheetStart(ev(), owner)
    for (const dy of steps) { y += dy; t += stepMs; gs.sheetMove(ev(), owner) }
    return () => gs.sheetEnd({ currentTarget: { dataset }, touches: [], timeStamp: t }, owner)
  }
  return { clock, panel, map, frames, calls, state, owner, gs, run, drag }
}

test('长成整页:拉到一半,插边距 / 顶边 / 下圆角 / 遮罩压暗都在一半;整页布局只在起手换一次', () => {
  const r = growRig()
  const end = r.drag([-5, ...Array(10).fill(-15)])  // 过死区后再走 150 = G 的一半
  assert.ok(r.map['.sh'].classes.has('sh--page'), '起手换成整页布局')
  assert.match(r.panel.style['clip-path'], /^inset\(150px 6px 10px 6px round 24px 24px 24px 24px\)$/)
  assert.equal(r.map['.sh__body'].style.transform, 'translate3d(0,150px,0)', '内容跟着顶边')
  assert.equal(r.map['.sh__footer'].style.transform, 'translate3d(0,-10px,0)', '按钮区跟着底边')
  assert.equal(r.map['.sh__veil'].style.opacity, 0.2)
  end()
  r.run()
  assert.deepEqual(r.calls.map((c) => c.name), ['_onGrowSettled'])
  assert.equal(r.calls[0].detail.expanded, true)
  assert.match(r.panel.style['clip-path'], /^inset\(0px 0px 0px 0px/)
  r.gs.growOn(true, false, r.owner, r.panel)          // 逻辑层挂上 sh--grown
  assert.equal(r.panel.style['clip-path'], '')
  assert.equal(r.map['.sh__body'].style.transform, '')
  assert.ok(!r.map['.sh'].classes.has('sh--page'))
})

test('长成整页:没过半慢慢松手,弹回卡片,不回调;已是整页往下拉,收回卡片', () => {
  const r = growRig()
  r.drag([-5, ...Array(4).fill(-15)], {}, 60)()
  r.run()
  assert.equal(r.calls.length, 0)
  assert.equal(r.panel.style['clip-path'], '')
  assert.ok(!r.map['.sh'].classes.has('sh--page'))

  // 先长上去
  r.drag([-5, ...Array(15).fill(-20)])(); r.run(); r.gs.growOn(true, false, r.owner, r.panel)
  r.calls.length = 0
  const end = r.drag([5, ...Array(10).fill(15)], { grown: true })
  assert.ok(r.map['.sh'].classes.has('sh--page'))
  assert.match(r.panel.style['clip-path'], /^inset\(150px 6px 10px 6px/, '沿用长上去那次量到的卡片几何')
  end(); r.run()
  assert.equal(r.calls[0].detail.expanded, false)
})

test('按钮改 expanded:同一根弹簧长过去;减动效拖拽不跟手', () => {
  const r = growRig()
  r.gs.growTo(true, false, r.owner, r.panel)
  const n = r.run()
  assert.ok(n > 5)
  assert.equal(r.calls[0].detail.expanded, true)

  const s = growRig()
  s.drag([-5, ...Array(10).fill(-15)], { rm: true })()
  assert.equal(s.panel.writes.length, 0, '减动效:不写一帧')
  assert.equal(s.calls[0].detail.expanded, true)
})

test('样式:新加的悬浮卡 / 分页 / 整页规则没有过渡、关键帧;遮罩压暗与 token 同值;token 存在', () => {
  const css = read('components/cy/sheet/index.wxss')
  const tail = css.slice(css.lastIndexOf('/*', css.indexOf('悬浮卡 · 分页 · 长成整页')))
  assert.ok(tail.length > 100)
  const code = tail.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(code, /transition|animation|@keyframes/)
  const tokens = read('style/tokens.wxss')
  for (const k of ['--cy-comp-sheet-float-inset', '--cy-comp-sheet-float-radius-top', '--cy-comp-sheet-float-radius-bottom', '--cy-comp-sheet-page-radius-bottom', '--cy-comp-sheet-grow-veil']) {
    assert.match(tokens, new RegExp(k + ':'), k)
  }
  assert.match(tokens, /--cy-comp-sheet-float-radius-bottom:[^;]*env\(safe-area-inset-bottom\)/, '下圆角按安全区取')
  const veil = /--cy-comp-sheet-grow-veil:\s*([\d.]+)/.exec(tokens)[1]
  assert.match(read('utils/wxs/gesture.wxs'), new RegExp('GROW_VEIL = ' + veil.replace('.', '\\.') + '|GROW_VEIL = 0' + veil.replace('.', '\\.')))
})

test('接线:cy-sheet 有 float / pages / page / grow / expanded;分页与长成整页都挂在视图层', () => {
  const wxml = read('components/cy/sheet/index.wxml')
  const js = read('components/cy/sheet/index.js')
  for (const p of ['float:', 'pages:', 'page:', 'grow:', 'expanded:']) assert.ok(js.includes(p), p)
  assert.match(wxml, /change:pgto="\{\{ft\.pgTo\}\}" pgto="\{\{page\}\}"/)
  assert.match(wxml, /bindtouchmove="\{\{ft\.pgMove\}\}"/)
  assert.match(wxml, /change:gwto="\{\{gs\.growTo\}\}" gwto="\{\{expanded\}\}"/)
  for (let i = 0; i < 6; i++) assert.ok(wxml.includes(`<slot name="page${i}">`), 'page' + i)
  // 自动悬浮卡:里面有 cy-tabs / cy-pane / 分页
  assert.match(js, /pages > 1 \|\| this\._switchKids > 0/)
  // 每次完成的切换震一次:落定回调里震,页签在分页弹层里不再自己震
  assert.match(js, /_onPageSettled[\s\S]*?haptic\(/)
  assert.match(read('components/cy/tabs/index.js'), /contentWillChange\([^)]*\)\) !== false\) haptic/)
})
