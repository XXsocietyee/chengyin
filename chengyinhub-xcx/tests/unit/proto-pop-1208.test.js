// proto/pop-1208(POP 车道):弹层 / 底部卡 / 按下反馈对齐 HTML 原型(origin/design/prototype-web prototype/web/src/world)。
// WXS 在 vm 里跑(只给 WXS 运行时有的全局 + getDate),行为用假视图层驱动;结构断言只看本车道的文件和页面上的单行挂钩。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
// sky-d 1220:proto-pop 的动作行挪进 acts.wxml(<include>,Skyline 长列表包 scroll-view),读弹窗 wxml 时把 include 一起读
const readRaw = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const read = (p) => readRaw(p) + (p === 'components/proto-pop/index.wxml' ? readRaw('components/proto-pop/acts.wxml') : '')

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
  assert.match(wxml, /bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-press-sel="\.pp__go, \.pp__x" data-press-origin="1"/)
  assert.match(wxml, /data-press-off="\{\{item\.disabled\}\}"/)
  const css = read('components/proto-pop/index.wxss')
  assert.match(css, /\.pp--list \.pp__acts \{ flex-direction: column;[^}]*gap: 15rpx/)
  assert.match(css, /\.pp--list \.pp__go \{[^}]*height: 92rpx; padding: 0 35rpx;[^}]*font-size: 29rpx/)
  for (const f of ['components/proto-pop/index.wxss', 'components/proto-pop/sheet/index.wxss', 'pages/playkit/components/map-popup/index.wxss']) {
    // map-open 1210:导航弹层唯一的一组关键帧是下一站的脉冲圈(原型 drawMarks 的 pulse,与按压无关,只动 background-size / opacity)
    const c = read(f).replace(/^@keyframes mpPulse \{[^\n]*$/m, '')
    assert.doesNotMatch(c, /--on \{[^}]*transform: scale/, `${f}:按下不再用 CSS scale 近似(会和弹簧写的 scale 叠乘)`)
    assert.doesNotMatch(c, /@keyframes|transition:\s*all/, f)
  }
  // 底部卡的关闭钮不挂弹簧(原型 LIQ_PRESS 不含 .sh__x);主题选了「轻按」(look-press--plain)时各内容委托都不弹
  assert.doesNotMatch(read('components/proto-pop/sheet/index.wxml'), /press\.down/)
  assert.match(read('utils/wxs/press.wxs'), /\('' \+ ds\.pressLook\)\.indexOf\('look-press--plain'\) >= 0\) return;/)
  for (const [f, prop] of [['components/proto-pop/index', 'look'], ['pages/playkit/components/map-popup/index', 'look'], ['pages/playkit/components/proto-bag/index', 'lookClass'], ['pages/play/components/tools-sheet/index', 'look']]) {
    assert.ok(read(f + '.wxml').includes('data-press-rm="{{reducedMotion}}" data-press-look="{{' + prop + '}}"'), f)
  }
  // 弹层里按下的控件矩形记到栈顶页(原型 LAST_PRESS 是整页一个)
  const saved = global.getCurrentPages
  const page = {}
  global.getCurrentPages = () => [{}, page]
  try {
    const b = require('../../components/proto-pop/origin.js').pressOriginBehavior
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
  // routes16 K1:弹窗宿主抬到 --cy-z-modal(900),整屏取景 / 玩法台面(800)上的授权、提示花费、跳过确认不再被压在底下
  assert.match(wxml, /<view wx:if="\{\{look\}\}" class="\{\{hosted && show \? 'mh-layer is-sky' : ''\}\}"><proto-pop hosted="\{\{hosted\}\}" style="\{\{hosted \? '' : 'position:relative;z-index:900'\}\}" show="\{\{show\}\}" look="\{\{look\}\}"[^>]*modal="\{\{!maskClosable\}\}" bind:action="onPopAction" bind:close="onCancel" \/><\/view>\n<cy-modal wx:else /)
})

test('导航弹层 = 原型 mapPopup(中性底部卡,从雷达长出来),不是路线卡;卡里的按钮按本外观', () => {
  const wxml = read('pages/playkit/components/map-popup/index.wxml')
  assert.match(wxml, /<proto-sheet show="\{\{on\}\}" out="\{\{out\}\}" look="\{\{look\}\}" neutral light="\{\{light\}\}" kicker="\{\{title\}\}" anchor="\.fx-story__compass"/)
  for (const cls of ['nav2__arr', 'mapv__img', 'mapv__lab', 'nav2__foot', 'sbtn2 pri']) assert.ok(wxml.includes(cls), cls)
  assert.ok(wxml.indexOf('导航去这里') < wxml.indexOf('>好的<'), '原型按钮顺序:导航去这里 · 好的')
  assert.doesNotMatch(wxml.replace(/<!--[\s\S]*?-->/g, ''), /<map\b|rcard/, '不放腾讯 <map>,也不是 vmap 的路线卡')
  const css = read('pages/playkit/components/map-popup/index.wxss')
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.mpv--' + k + ' \\.sbtn2'), k)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /\d(px)\b/, '版式一律 rpx(px×750/390)')
  const sheet = read('components/proto-pop/sheet/index.wxss')
  assert.match(sheet, /\.sh--neutral \{ background: #1C1C1E;/)
  assert.match(sheet, /\.sh--neutral\.is-light \{ background: #F2F2F7; color: #111111;/)
  // proto/pop-geometry-1208:原型 stats.js openBag 的 .sh 与其他底部卡同一离边 8px(15rpx);24rpx 让背包和工具卡左右边对不齐(业主「左右边距错位」)
  assert.match(sheet, /\.sh--float \{ left: 15rpx; right: 15rpx; bottom: 15rpx; \}/, '带切换的弹层:离边与其他底部卡一致(原型 8px)')
  assert.match(require('../lib/play-wxml').playWxml(), /<cy-map-popup id="mapPopup" wx:if="\{\{mapPopup\.show\}\}" info="\{\{mapPopup\.info\}\}" look="\{\{lookClass\}\}" reduced-motion="\{\{reducedMotion\}\}"/)
})

test('剧情全文卡:带外观时用本外观的底部卡材质,从按下的那一行长出来;外观变量经页面一层带 lookClass 的包裹传进组件', () => {
  const wxml = read('pages/playkit/components/story-sheet/index.wxml')
  assert.match(wxml, /class="sts__panel sts__panel--\{\{kind\}\}" catchtap="noop" change:cmd="\{\{mo\.sheetCmd\}\}" cmd="\{\{cmd\}\}" data-ms="\{\{ms\}\}" data-rm="\{\{reduced\}\}" data-rad="\{\{kind === 'cyber' \? 22 : \(kind === 'paper' \? 0 : 34\)\}\}"/)
  assert.match(wxml, /wx:if="\{\{on\}\}"/, '收回动画跑完才卸')
  const css = read('pages/playkit/components/story-sheet/index.wxss')
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.sts__panel--' + k + '\\b'), k)
  assert.match(css, /\.sts--look \.sts__panel \{ animation: none; left: 15rpx; right: 15rpx; bottom: 15rpx;/, '悬浮卡,四角都圆;不再用旧的关键帧入场')
  assert.ok(css.includes('@import "../../../../style/fade-in.wxss";'))
  assert.match(css, /animation: cy-fade-in 360ms cubic-bezier\(0\.32, 0\.72, 0, 1\) both;/)
  const frames = (css + read('style/fade-in.wxss')).match(/@keyframes [\w-]+/g)
  assert.deepEqual(frames.sort(), ['@keyframes cy-fade-in', '@keyframes sts-rise'], '遮罩淡入与面板升起各一组')
  assert.match(require('../lib/play-wxml').playWxml(), /<view class="\{\{lookClass\}\}"><cy-story-sheet\n[\s\S]*?look="\{\{lookClass\}\}"\n\s*bind:close="closeStory"\n\/><\/view>/)
  // 开 / 关时序:开 = 先挂节点再下发长出命令;关 = 遮罩淡出 + 收回命令,380ms 后才卸
  let def = null
  const saved = { Component: global.Component, getCurrentPages: global.getCurrentPages }
  global.Component = (d) => { def = d }
  global.getCurrentPages = () => []
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/story-sheet/index.js')]
    require('../../pages/playkit/components/story-sheet/index.js')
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

// ---------- 第二轮(lead DevTools 反馈 r2 + AUDIT AU-07 / AU-09 / AU-X5 / AU-X6 / AU-B7) ----------
test('r7 游玩工具:只有一列原型圆角卡(没有带主题名的第二段),顺序照原型 openTools,每行有副行;卡顶让出标题栏;处理函数与行号不动', () => {
  const wxml = require('../lib/play-wxml').playWxml()
  const a = wxml.indexOf('<tools-sheet wx:if'); const blk = wxml.slice(a, wxml.indexOf('</tools-sheet>', a))
  const tagOf = (needle) => { const i = blk.indexOf(needle); assert.ok(i > 0, needle); const m = /data-t="(\w+)"/.exec(blk.slice(i, i + 900)); return m && m[1] }
  assert.deepEqual(['onRunToggleFromTools', 'openStackOrChaptersFromTools', 'openRightsFromTools', 'openBoardFromTools'].map((h) => tagOf('bindtap="' + h + '"')), ['c2', 'c3', 'c5', 'c8'])
  assert.equal(tagOf('bindtap="leadUnlockFromTools"'), 'c0', '领队的行仍在最上面')
  // DevTools r7 复核:卡顶要落在返回钮下面(返回钮比胶囊低 6px),所以让出 sheetTop + 10;卡底的 15rpx 内边距也从最大高度里扣掉
  assert.match(blk, /bind:close="toggleSessionTools" top-gap="\{\{chrome\.sheetTop \+ 10\}\}">/)
  assert.match(read('components/proto-pop/sheet/index.wxml'), /'--sh-max:calc\(100vh - ' \+ topGap \+ 'px - 15rpx\);'/)
  // 原型九行恒在,不随试玩 / 单章 / 没配乐 / 没报名而消失(处理函数各有兜底)
  assert.match(blk, /<view class="tsh-shelf"><view class="drow">\s*<view class="dic pic pic--play"><\/view>\s*<view class="dcopy"><text class="dt">音频/)
  assert.match(blk, /<view class="drow dt-c3" bindtap="openStackOrChaptersFromTools"/)
  assert.match(blk, /<view class="drow dt-c8" wx:if="\{\{mode!=2\}\}" bindtap="openBoardFromTools"/)
  assert.match(wxml, /<view class="drow dt-c5" bindtap="openTicketFromTools"/)
  assert.match(read('pages/play/index.js'), /if \(this\.data\.isPreview \|\| this\.data\.isMock\) \{ cyToast\('试玩里没有入场码/)
  for (const sub of ['旁白、音乐和音效', '计时停下，进度保留', '正在走这条线的人 · 打个招呼', '到站后扫现场的码', '走过的路线画进手记', '快到下一站时轻震一下', "chapter.idxLabel + ' · '", '这条线上的人', '用时、站数和答题']) assert.ok(blk.includes(sub), sub)
  assert.doesNotMatch(blk, /<cy-icon name="clock" size="36" \/><text>我的游玩记录/, '游玩记录也是标题 + 副行的卡')
  assert.match(wxml, /bindtap="openJournalFromTools"[^>]*data-t="c4">[\s\S]{0,160}照片、留言和路过的站/)
  assert.match(wxml, /bindtap="openTicketFromTools"[^>]*data-t="c5">[\s\S]{0,220}我的权益 · 入场码[\s\S]{0,80}这条线附带的优惠和入场凭证/)
  const css = read('pages/play/proto-rows.wxss')
  assert.match(css, /\.tsh-host \.drow \{ gap: 27rpx; margin: 0 0 15rpx; padding: 23rpx 27rpx; min-height: 117rpx;[^}]*border-radius: 35rpx; background: rgba\(127,127,127,\.12\);/, '所有行都是原型 .toolrow--ppl 卡')
  const order = (t) => Number(new RegExp('\\.tsh-host \\.drow\\.dt-' + t + ' \\{ order: (-?\\d+);').exec(css)[1])
  const shelf = Number(/\.tsh-host \.tsh-shelf \{ order: (-?\d+);/.exec(css)[1])
  const seq = [order('c0'), shelf, order('c2'), order('c3'), order('c4'), order('c5'), order('c6'), order('c7'), order('c8')]
  assert.deepEqual(seq, seq.slice().sort((x, y) => x - y), '领队行 → 音频 → 原型七行,顺序一致')
  assert.ok(order('c8') < 0, '原型没有的真实功能(默认 order 0)排在原型行之后')
  const own = read('pages/play/components/tools-sheet/index.wxss')
  assert.match(own, /\.tsh-row \{ order: 3;[^}]*border-radius: 35rpx; background: rgba\(127,127,127,\.12\);/); assert.match(own, /\.tsh-row--leave \{ order: 4; \}/)
  const tw = read('pages/play/components/tools-sheet/index.wxml')
  assert.ok(!tw.includes('tsh-h2') && !/title="\{\{title\}\}"/.test(tw), '不再有带主题名的第二段')
  assert.ok(tw.indexOf('catchtap="openSettings"') < tw.indexOf('catchtap="onLeave"'))
  assert.match(read('pages/play/components/tools-sheet/index.js'), /title: '回到主题列表？', content: '进度已保存，回来后从故事里接着走。', cancelText: '留在故事里', confirmText: '回到主题'/)
})

test('r2 背包:顶上恒有三格(生命值 / 体力 / 幸运值);这条线没开的一项写「—」,不编数字', () => {
  const pb = require('../../pages/playkit/components/proto-bag/index.js')
  assert.deepEqual(pb.statModel([], null).map((r) => [r.key, r.name, r.value, r.off]), [['hp', '生命值', '—', true], ['stamina', '体力', '—', true], ['luck', '幸运值', '—', true]])
  const mixed = pb.statModel([{ key: 'luck', name: '运气', value: 3, max: 5 }], { hp: '心' })
  assert.deepEqual(mixed.map((r) => [r.key, r.name, r.value, !!r.off]), [['hp', '心', '—', true], ['stamina', '体力', '—', true], ['luck', '运气', 3, false]])
  assert.equal(pb.statModel([{ key: 'hp', value: 1 }]).length, 1, '不传 names 的旧调用不补格')
  assert.match(read('pages/playkit/components/proto-bag/index.js'), /stats: statModel\(b\.valueRows, b\.names \|\| null\)/)
})

test('r2 导航弹层:没有烘好的平面图也出(只写站名和定位算得出的距离,不画图、不估);AU-B7 弹层开着时返回键先关这一层', () => {
  const fly = read('pages/play/utils/play-fly.js') + read('subpackagePass/play/utils/play-fly-acts.js')
  // mapsheet-r7(REVIEW-r7 #2/#9):原型 mapPopup 总画嵌入地图,所以只有连路线都没有时才退成无图卡;烘图没到也画(底色 + 这一段 + 站针 + 我)
  assert.match(fly, /if \(!L \|\| !L\.path \|\| !nodeLL\(node\)\) \{ this\.setData\(\{ mapPopup: \{ show: true, info: mapPopupPlain\(node, ni,/)
  assert.match(fly, /imgSrc: L\.img \? this\._flyFlat : ''/)
  let def = null
  const saved = { Component: global.Component, getCurrentPages: global.getCurrentPages }
  global.Component = (d) => { def = d }; global.getCurrentPages = () => []
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/map-popup/index.js')]
    require('../../pages/playkit/components/map-popup/index.js')
    const c = Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o) } }, def.methods)
    c._plain({ si: 1, plain: true, stop: { num: 2, name: '老银行', m: 210, min: 3 } })
    assert.deepEqual([c.data.title, c.data.turn, c.data.sub, c.data.left, c.data.eta, c.data.map], ['导航 · 第 2 站', '210 米后到达', '老银行', '210 米', '约 3 分钟 · 老银行', ''])
    c._plain({ si: 0, plain: true, stop: { num: 1, name: '老银行', m: 0, min: 0 } })
    assert.deepEqual([c.data.turn, c.data.left, c.data.eta], ['前往下一站', '', '老银行'], '没有定位:不写距离')
  } finally { global.Component = saved.Component; global.getCurrentPages = saved.getCurrentPages }
  assert.match(read('pages/playkit/components/map-popup/index.wxml'), /<view class="mapv" wx:if="\{\{map\}\}"/)
  assert.match(read('components/proto-pop/index.wxml'), /<cy-back-guard show="\{\{show\}\}" back-guard="\{\{backGuard\}\}" bind:back="onBack" \/>/)   // 默认开(backGuard 缺省 true),圣诞颂歌弹窗由页面守卫兜底时关
  assert.match(read('components/proto-pop/index.js'), /backGuard: \{ type: Boolean, value: true \}/)
  assert.match(read('components/proto-pop/sheet/index.wxml'), /<cy-back-guard show="\{\{show && !out\}\}" bind:back="onBack" \/>/)
  assert.match(read('pages/playkit/components/story-sheet/index.wxml'), /<cy-back-guard show="\{\{show\}\}" bind:back="onClose" \/>/)
})

test('AU-09 轻提示:带外观的游玩页按原型 .toast(600 / 行高 1.5 / 只淡入);别处的 cy-toast 不变', () => {
  const css = read('components/cy/toast/index.wxss')
  assert.match(css, /line-height: var\(--cy-toast-lh, 1\.4\);/)
  assert.match(css, /font-weight: var\(--cy-toast-weight, inherit\);/)
  assert.match(css, /transform: translate\(-50%, var\(--cy-toast-rise, 16rpx\)\);/)
  assert.match(read('pages/play/proto-rows.wxss'), /\[class\*="look--"\] #cy-toast \{[^}]*--cy-toast-weight: 600; --cy-toast-lh: 1\.5; --cy-toast-rise: 0rpx; \}/)
})

test('r7 背包空态:照原型 stats.js 的文案', () => {
  const wxml = read('pages/playkit/components/proto-bag/index.wxml')
  assert.match(wxml, /<text class="pb-empty__b">背包还是空的<\/text><text wx:if="\{\{!dice\}\}" class="pb-empty__s">一次答对的站会送你一件东西：吃的能回体力，护身符涨幸运。<\/text>/)
})

test('桌面确认首笔同时亮罩和卡片，渲染回调丢失仍可取消，旧量高不改重开的框', () => {
  const file = require.resolve('../../components/proto-pop/index.js')
  const saved = global.Component
  let pop
  global.Component = d => { pop = d }
  try {
    delete require.cache[file]
    require(file)
  } finally {
    global.Component = saved
    delete require.cache[file]
  }
  for (const look of ['cyber', 'paper', 'stardust', 'survival']) {
    const calls = [], events = []
    let measured
    const c = { ...pop.methods, data: { ...pop.data, show: true, hosted: true, _sky: true,
      look: 'look--' + look, _acts: [{ text: '再想想', value: 0 }, { text: '开始', value: 1 }] },
      setData(patch, done) { calls.push({ patch, done }); Object.assign(this.data, patch) },
      triggerEvent(name, detail) { events.push([name, detail.value]) },
      createSelectorQuery() { return { select() { return this }, boundingClientRect(cb) { measured = cb; return this }, exec() {} } }
    }
    pop.lifetimes.attached.call(c)
    assert.deepEqual(calls.map(({ patch }) => [patch._on, patch._in, patch._out]), [[true, true, false]], look)
    c.onAct({ currentTarget: { dataset: { i: 0 } } })
    assert.deepEqual(events, [['action', 0]])
    calls[0].done?.()
    if (look === 'paper') {
      measured({ width: 300, height: 160 })
      assert.ok(c.data._tear)
    }
    c._close()
    c.data.look = 'look--cyber'
    c._open()
    measured?.({ width: 300, height: 200 })
    assert.equal(c.data._tear, '')
    assert.ok(c.data._in && !c.data._out)
    pop.lifetimes.detached.call(c)
  }
})

test('普通确认入场不从透明卡片起步，出场仍能淡出', () => {
  const css = read('components/cy/modal/index.wxss')
  assert.doesNotMatch(css.match(/@keyframes mo-pop \{[^}]+\}/)[0], /opacity:\s*0/)
  assert.match(css, /@keyframes mo-pop-out[\s\S]*?opacity:\s*0/)
})
