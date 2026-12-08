// proto/pop-1208(POP 车道):弹层 / 底部卡 / 按下反馈对齐 HTML 原型(origin/design/prototype-web prototype/web/src/world)。
// WXS 在 vm 里跑(只给 WXS 运行时有的全局 + getDate),行为用假视图层驱动;结构断言只看本车道的文件和页面上的单行挂钩。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadWxs(rel, clock) {
  const module = { exports: {} }
  const getDate = () => ({ getTime: () => clock.t })
  vm.runInNewContext(read(rel), { module, Math, String, Number, parseFloat, getDate }, { filename: rel })
  return module.exports
}
function makeEl(rect, dataset = {}) {
  const st = {}
  return {
    rect, dataset, style: {}, classes: new Set(), frames: [], paints: [],
    getState() { return st },
    getDataset() { return this.dataset },
    setStyle(s) { this.style = Object.assign({}, s); this.paints.push(this.style) },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    getBoundingClientRect() { const r = this.rect; return Object.assign({ right: r.left + r.width, bottom: r.top + r.height }, r) },
    requestAnimationFrame(fn) { this.frames.push(fn) },
  }
}
function frame(el, clock, ms = 16) { clock.t += ms; const fns = el.frames.splice(0); fns.forEach((f) => f()); return fns.length }
function drain(el, clock, max = 400) { let n = 0; while (el.frames.length && n++ < max) frame(el, clock); return n }

/* 原型 games.css .bag2.morph { transition: height .55s cubic-bezier(.45,0,.2,1) } 的参考解(二分求 t) */
function bezierRef(p) {
  const bx = (u) => 3 * (1 - u) * (1 - u) * u * 0.45 + 3 * (1 - u) * u * u * 0.2 + u * u * u
  let lo = 0, hi = 1
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (bx(mid) < p) lo = mid; else hi = mid }
  const u = (lo + hi) / 2
  return 3 * (1 - u) * u * u + u * u * u
}

test('卡高跟内容走:缓动与原型 .55s cubic-bezier(.45,0,.2,1) 逐点一致,单调、不回弹', () => {
  const M = loadWxs('components/proto-pop/morph.wxs', { t: 0 })
  let prev = 0
  for (let i = 0; i <= 100; i++) {
    const v = M.fitEase(i / 100)
    assert.ok(Math.abs(v - bezierRef(i / 100)) < 1e-4, `t=${i / 100}`)
    assert.ok(v >= prev - 1e-9 && v <= 1 + 1e-9, '单调且不冲过终点')
    prev = v
  }
  assert.deepEqual([M.fitEase(-1), M.fitEase(0), M.fitEase(1), M.fitEase(2)], [0, 0, 1, 1])
})

test('卡高跟内容走:变高 —— 整张卡下移并裁掉同样多的底,可见高从旧高连续走到新高,落定后撤掉全部行内样式', () => {
  const clock = { t: 1000 }
  const M = loadWxs('components/proto-pop/morph.wxs', clock)
  const sh = makeEl({ left: 12, top: 444, width: 366, height: 388 }, { rm: false, rad: 34 })
  M.sheetFit(1, 0, {}, sh)                       // 换内容之前:记下 388
  assert.equal(sh.paints.length, 0, '只是记高度,不画')
  sh.rect = { left: 12, top: 232, width: 366, height: 600 }   // 内容换了,布局一步到位
  frame(sh, clock)                                // 同一帧(绘制前)接住
  assert.equal(sh.style.transform, 'translateY(212px)')
  assert.equal(sh.style['clip-path'], 'inset(0px 0px 212px 0px round 34px)')
  assert.equal(sh.style['min-height'], '', '变高不用钉盒子')
  const seen = []
  while (sh.frames.length) { frame(sh, clock); if (sh.style.transform) seen.push(Number(/translateY\(([\d.]+)px\)/.exec(sh.style.transform)[1])) }
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] <= seen[i - 1] + 1e-6, '位移只减不增(没有回弹)')
  assert.ok(seen.length > 25 && seen.length < 40, `约 0.55s(${seen.length} 帧)`)
  assert.deepEqual([sh.style.transform, sh.style['clip-path'], sh.style['min-height']], ['', '', ''])
})

test('卡高跟内容走:变矮 —— 先把盒子钉在旧高(一次),上沿往下走,到位同一帧撤钉;没有 height 过渡', () => {
  const clock = { t: 5000 }
  const M = loadWxs('components/proto-pop/morph.wxs', clock)
  const sh = makeEl({ left: 12, top: 232, width: 366, height: 600 }, { rm: false, rad: 34 })
  M.sheetFit(1, 0, {}, sh)
  sh.rect = { left: 12, top: 444, width: 366, height: 388 }
  frame(sh, clock)
  assert.equal(sh.style['min-height'], '600px')
  assert.equal(sh.style.transform, 'translateY(0px)')
  const pins = new Set()
  let last = 0
  while (sh.frames.length) { frame(sh, clock); if (sh.style['min-height']) { pins.add(sh.style['min-height']); last = Number(/translateY\(([\d.]+)px\)/.exec(sh.style.transform)[1]) } }
  assert.deepEqual([...pins], ['600px'], '钉子全程同一个值,不逐帧改布局')
  assert.ok(last > 200 && last <= 212, '最后一帧已接近差值 212')
  assert.deepEqual([sh.style.transform, sh.style['clip-path'], sh.style['min-height']], ['', '', ''])
  const src = read('components/proto-pop/morph.wxs')
  assert.doesNotMatch(src, /['"]height['"]\s*:|transition:[^;'"\n]*\bheight\b/, '不写 height,也不给 height 做过渡')
})

test('卡高跟内容走:减少动态效果不滑;滑到一半再换从当前可见高接着走;长出 / 收回途中不抢', () => {
  const clock = { t: 0 }
  const M = loadWxs('components/proto-pop/morph.wxs', clock)
  const rm = makeEl({ left: 12, top: 444, width: 366, height: 388 }, { rm: true, rad: 34 })
  M.sheetFit(1, 0, {}, rm); rm.rect = { left: 12, top: 232, width: 366, height: 600 }; drain(rm, clock)
  assert.equal(rm.paints.length, 0, '减少动态效果:高度一步到位,什么都不写')

  const sh = makeEl({ left: 12, top: 444, width: 366, height: 388 }, { rm: false, rad: 34 })
  M.sheetFit(1, 0, {}, sh); sh.rect = { left: 12, top: 232, width: 366, height: 600 }
  for (let i = 0; i < 12; i++) frame(sh, clock)
  const mid = 600 - Number(/translateY\(([\d.]+)px\)/.exec(sh.style.transform)[1])
  assert.ok(mid > 388 && mid < 600)
  M.sheetFit(2, 1, {}, sh)                        // 又换一次
  sh.rect = { left: 12, top: 532, width: 366, height: 300 }
  frame(sh, clock)
  assert.equal(sh.style['min-height'], mid.toFixed(1).replace(/\.0$/, '') + 'px', '从当前可见高起步')
  drain(sh, clock)
  assert.deepEqual([sh.style.transform, sh.style['clip-path'], sh.style['min-height']], ['', '', ''])

  const opening = makeEl({ left: 8, top: 92, width: 374, height: 744 }, { rm: false, rad: 34 })
  M.sheetCmd('open|1|330,52,44,44', '', {}, opening)
  const before = opening.frames.length
  M.sheetFit(1, 0, {}, opening)
  assert.equal(opening.frames.length, before, '正在长出:不起高度滑动')
})

test('弹窗 list 模式(原型 games.css .pop.pop--list)+ 禁用行;弹窗 / 底部卡 / 背包 / 导航的按钮接真弹簧而不是 hover 过渡近似', () => {
  const wxml = read('components/proto-pop/index.wxml')
  assert.match(wxml, /class="pp pp--\{\{_kind\}\} \{\{list \? 'pp--list' : ''\}\}"/)
  assert.match(wxml, /catchtouchstart="\{\{press\.down\}\}" catchtouchend="\{\{press\.up\}\}" catchtouchcancel="\{\{press\.up\}\}" data-press-sel="\.pp__go, \.pp__x" data-press-origin="1"/)
  assert.match(wxml, /data-press-off="\{\{item\.disabled\}\}"/)
  const css = read('components/proto-pop/index.wxss')
  assert.match(css, /\.pp--list \.pp__acts \{ flex-direction: column;[^}]*gap: 15rpx/)
  assert.match(css, /\.pp--list \.pp__go \{[^}]*height: 92rpx; padding: 0 35rpx;[^}]*font-size: 29rpx/)
  for (const f of ['components/proto-pop/index.wxss', 'components/proto-pop/sheet/index.wxss', 'pages/play/components/map-popup/index.wxss']) {
    const c = read(f)
    assert.doesNotMatch(c, /--on \{[^}]*transform: scale/, `${f}:按下不再用 CSS scale 近似(会和弹簧写的 scale 叠乘)`)
    assert.doesNotMatch(c, /@keyframes|transition:\s*all/, f)
  }
  assert.match(read('components/proto-pop/sheet/index.wxml'), /class="sh__x" catchtap="onX" catchtouchstart="\{\{press\.down\}\}"/)
  assert.match(read('pages/playkit/components/proto-bag/index.wxml'), /data-press-sel="\.pb-x, \.pb-tab, \.pb-sbtn, \.pb-btn, \.pb-back, \.pb-slot\.has" data-press-origin="1"/)
  // 弹层里按下的控件矩形记到栈顶页(原型 LAST_PRESS 是整页一个)
  const saved = global.getCurrentPages
  const page = {}
  global.getCurrentPages = () => [{}, page]
  try {
    delete require.cache[require.resolve('../../components/proto-pop/press.js')]
    const b = require('../../components/proto-pop/press.js')
    b.methods.onPressOrigin.call({}, { left: 1, top: 2, width: 30, height: 40 })
    assert.deepEqual([page._pressOrigin.left, page._pressOrigin.top, page._pressOrigin.width, page._pressOrigin.height], [1, 2, 30, 40])
  } finally { global.getCurrentPages = saved }
})

test('确认框:页面带主题外观时走原型弹窗材质(只看 lookClass,不看主题 id);带输入 / 客服按钮的仍走 cy-modal', () => {
  const src = read('components/cy/modal-host/index.js')
  assert.doesNotMatch(src, /topicId|topic_id/, '外观由 look_json → lookClass 决定,不按主题 id 分支')
  let def = null
  const saved = { Component: global.Component, getCurrentPages: global.getCurrentPages }
  global.Component = (d) => { def = d }
  let pageData = { lookClass: 'look--paper look-palette--yellow' }
  global.getCurrentPages = () => [{ data: pageData }]
  try {
    delete require.cache[require.resolve('../../components/cy/modal-host/index.js')]
    require('../../components/cy/modal-host/index.js')
    const make = () => { const c = Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o) }, selectComponent: () => null }, def.methods); return c }
    const got = []
    let c = make()
    c.open({ title: '回到主题列表？', content: '进度会保存。', confirmText: '回到主题', cancelText: '留在故事里', success: (r) => got.push(r.confirm) })
    assert.equal(c.data.look, 'look--paper look-palette--yellow')
    assert.deepEqual(c.data.acts, [{ text: '留在故事里', value: 0, ghost: true }, { text: '回到主题', value: 1 }], '原型:次要在左(ghost),主动作在右')
    c.onPopAction({ detail: { value: 1 } })
    assert.deepEqual([got, c.data.show], [[true], false])
    c = make(); c.open({ title: 't', showCancel: false, success: (r) => got.push(r.cancel) })
    assert.deepEqual(c.data.acts, [{ text: '确定', value: 1 }])
    c.onPopAction({ detail: { value: 0 } })
    assert.equal(got[1], true)
    c = make(); c.open({ title: 't', editable: true })
    assert.equal(c.data.look, '', '带输入框:cy-modal')
    pageData = { lookClass: '' }
    c = make(); c.open({ title: 't' })
    assert.equal(c.data.look, '', '没有外观的页面照旧')
  } finally { global.Component = saved.Component; global.getCurrentPages = saved.getCurrentPages }
  const wxml = read('components/cy/modal-host/index.wxml')
  assert.match(wxml, /<proto-pop wx:if="\{\{look\}\}" show="\{\{show\}\}" look="\{\{look\}\}"[^>]*modal="\{\{!maskClosable\}\}" bind:action="onPopAction" bind:close="onCancel" \/>\n<cy-modal wx:else /)
})

test('导航弹层 = 原型 mapPopup(中性底部卡,从雷达长出来),不是路线卡;卡里的按钮按本外观', () => {
  const wxml = read('pages/play/components/map-popup/index.wxml')
  assert.match(wxml, /<proto-sheet show="\{\{on\}\}" out="\{\{out\}\}" look="\{\{look\}\}" neutral light="\{\{light\}\}" kicker="\{\{title\}\}" anchor="\.fx-story__compass"/)
  for (const cls of ['nav2__arr', 'mapv__img', 'mapv__lab', 'nav2__foot', 'sbtn2 pri']) assert.ok(wxml.includes(cls), cls)
  assert.ok(wxml.indexOf('导航去这里') < wxml.indexOf('>好的<'), '原型按钮顺序:导航去这里 · 好的')
  assert.doesNotMatch(wxml.replace(/<!--[\s\S]*?-->/g, ''), /<map\b|rcard/, '不放腾讯 <map>,也不是 vmap 的路线卡')
  const css = read('pages/play/components/map-popup/index.wxss')
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.mpv--' + k + ' \\.sbtn2'), k)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /\d(px)\b/, '版式一律 rpx(px×750/390)')
  const sheet = read('components/proto-pop/sheet/index.wxss')
  assert.match(sheet, /\.sh--neutral \{ background: #1C1C1E;/)
  assert.match(sheet, /\.sh--neutral\.is-light \{ background: #F2F2F7; color: #111111;/)
  assert.match(sheet, /\.sh--float \{ left: 24rpx; right: 24rpx; bottom: 24rpx; \}/, '带切换的弹层:悬浮卡离两侧和底 24rpx')
  assert.match(read('pages/play/index.wxml'), /<cy-map-popup id="mapPopup" wx:if="\{\{mapPopup\.show\}\}" info="\{\{mapPopup\.info\}\}" look="\{\{lookClass\}\}" reduced-motion="\{\{reducedMotion\}\}"/)
})

test('剧情全文卡:带外观时用本外观的底部卡材质,从按下的那一行长出来;外观变量经页面一层带 lookClass 的包裹传进组件', () => {
  const wxml = read('pages/play/components/story-sheet/index.wxml')
  assert.match(wxml, /class="sts__panel sts__panel--\{\{kind\}\}" catchtap="noop" change:cmd="\{\{mo\.sheetCmd\}\}" cmd="\{\{cmd\}\}" data-rm="\{\{reduced\}\}" data-rad="\{\{kind === 'cyber' \? 22 : \(kind === 'paper' \? 0 : 34\)\}\}"/)
  assert.match(wxml, /wx:if="\{\{on\}\}"/, '收回动画跑完才卸')
  const css = read('pages/play/components/story-sheet/index.wxss')
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.sts__panel--' + k + '\\b'), k)
  assert.match(css, /\.sts--look \.sts__panel \{ animation: none; left: 15rpx; right: 15rpx; bottom: 15rpx;/, '悬浮卡,四角都圆;不再用旧的关键帧入场')
  assert.equal((css.match(/@keyframes/g) || []).length, 2, '没有新增关键帧(原有 sts-dim / sts-rise 只给没有外观的页面)')
  assert.match(read('pages/play/index.wxml'), /<view class="\{\{lookClass\}\}"><cy-story-sheet\n[\s\S]*?look="\{\{lookClass\}\}"\n\s*bind:close="closeStory"\n\/><\/view>/)
  // 开 / 关时序:开 = 先挂节点再下发长出命令;关 = 遮罩淡出 + 收回命令,380ms 后才卸
  let def = null
  const saved = { Component: global.Component, getCurrentPages: global.getCurrentPages }
  global.Component = (d) => { def = d }
  global.getCurrentPages = () => []
  try {
    delete require.cache[require.resolve('../../pages/play/components/story-sheet/index.js')]
    require('../../pages/play/components/story-sheet/index.js')
    const c = Object.assign({ data: Object.assign({}, def.data, { show: true, look: 'look--survival look-palette--blue', reduced: false }), _attached: true,
      setData(o, cb) { Object.assign(this.data, o); if (cb) cb() }, createSelectorQuery() { return { select: () => ({ boundingClientRect: () => ({ exec() {} }) }) } } }, def.methods)
    c._open()
    assert.deepEqual([c.data.on, c.data.ready, c.data.dim, c.data.kind, c.data.pal, /^open\|1\|/.test(c.data.cmd)], [true, true, true, 'survival', 'blue', true])
    c.data.show = false
    c._close()
    assert.deepEqual([c.data.on, c.data.ready, c.data.dim, c.data.cmd], [true, true, false, 'close|1'])
    clearTimeout(c._outT)
    const plain = Object.assign({ data: Object.assign({}, def.data, { show: true, look: '' }), _attached: true, setData(o, cb) { Object.assign(this.data, o); if (cb) cb() } }, def.methods)
    plain._open()
    assert.deepEqual([plain.data.on, plain.data.kind, plain.data.cmd], [true, 'base', ''], '没有外观:保持原来的全屏叙事页')
  } finally { global.Component = saved.Component; global.getCurrentPages = saved.getCurrentPages }
})
