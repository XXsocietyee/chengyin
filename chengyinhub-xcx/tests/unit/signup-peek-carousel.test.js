'use strict'
// 票夹 peek 卡带(业主批准 design/prototypes/motion-components 第 1 节)。
// 在 Node 里跑 subpackageMember/signup/deck.wxs:给它一个假的视图层(ownerInstance / ComponentDescriptor / requestAnimationFrame / 时钟),
// 按真实触摸序列驱动,断言逐卡位姿、松手弹簧、换票只回调一次、拖动途中零 setData、1 / 2 / ≥3 张的差别与减动效。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const WXS = path.join(ROOT, 'subpackageMember/signup/deck.wxs')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadDeck() {
  const clock = { t: 1000 }
  const module = { exports: {} }
  // WXS 运行时没有 Date / require / setTimeout;时间只能走 getDate()
  vm.runInNewContext(fs.readFileSync(WXS, 'utf8'), { module, Math, getDate: () => new Date(clock.t) }, { filename: WXS })
  return { dk: module.exports, clock }
}

function el(dataset) {
  return {
    dataset: dataset || {}, css: '', classes: new Set(), writes: 0,
    getDataset() { return this.dataset },
    setStyle(s) { this.css = s; this.writes++ },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    hasClass(c) { return this.classes.has(c) },
    getBoundingClientRect() { return { width: 375, height: 865 } },
  }
}

// 假视图层:indices = 当前渲染着的卡(最多 3 张),strips 镜面条在不在
function makeView(indices, { strips = true } = {}) {
  const state = {}
  const calls = []
  const rafs = []
  const view = {
    deck: el(), inner: el(), cards: [], dims: [], specs: [], clones: [], cdims: [],
    stripL: strips ? el() : null, stripR: strips ? el() : null, his: strips ? [el(), el()] : [],
  }
  view.mount = (list) => {
    view.cards = list.map(i => el({ i }))
    view.dims = list.map(i => el({ i }))
    view.specs = list.map(i => el({ i }))
    view.clones = strips ? list.concat(list).map(i => el({ i })) : []
    view.cdims = strips ? list.concat(list).map(i => el({ i })) : []
  }
  view.mount(indices)
  const all = { '.wc': () => view.cards, '.wc__dim': () => view.dims, '.wc__spec': () => view.specs, '.wm': () => view.clones, '.wm__dim': () => view.cdims, '.wl-strip__hi': () => view.his }
  const one = { '.deck': () => view.deck, '.deck__in': () => view.inner, '.wl-strip__in--l': () => view.stripL, '.wl-strip__in--r': () => view.stripR }
  view.owner = {
    getState() { return state },
    selectAllComponents(sel) { return all[sel] ? all[sel]() : [] },
    selectComponent(sel) { return one[sel] ? one[sel]() : null },
    callMethod(name, detail) { calls.push(JSON.parse(JSON.stringify({ name, detail }))) },
    requestAnimationFrame(fn) { rafs.push(fn) },
  }
  view.state = state
  view.calls = calls
  view.rafs = rafs
  return view
}

function frames(view, clock, count, ms = 16) {
  for (let i = 0; i < count; i += 1) {
    const list = view.rafs.splice(0)
    if (!list.length) return i
    clock.t += ms
    list.forEach(fn => fn())
  }
  return count
}

function settle(view, clock) { return frames(view, clock, 600) }

const sync = (dk, view, cur, n, { flip = 0, rm = 0, prev } = {}) => dk.sync(`${cur}|${n}|${flip}|${rm}`, prev, view.owner)
const cardCss = (view, i) => view.cards.find(c => c.dataset.i === i).css
const tx = (css) => Number((/translate3d\((-?[\d.]+)rpx/.exec(css) || [])[1])

// 一次横向拖动:steps 为每帧位移(px),deck 宽 375(一步 = 280px)
function drag(dk, view, clock, steps, { stepMs = 16, x0 = 200, ds = {}, dy = 0, cancel = false } = {}) {
  const dataset = Object.assign({ off: false, ww: 375 }, ds)
  let x = x0, y = 300
  const ev = (type) => ({ type, currentTarget: { dataset }, touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }], timeStamp: clock.t })
  dk.start(ev('touchstart'), view.owner)
  for (const s of steps) { x += s; y += dy; clock.t += stepMs; dk.move(ev('touchmove'), view.owner) }
  dk.end(ev(cancel ? 'touchcancel' : 'touchend'), view.owner)
}

test('geom 逐值照原型:中心 1:1、邻卡 .86 / 18° / 压暗 .45 / 601rpx,内侧边做原点', () => {
  const { dk } = loadDeck()
  const g0 = dk.geom(0)
  assert.equal(g0.tx, 0); assert.equal(g0.s, 1); assert.equal(g0.r, 0); assert.equal(g0.dim, 0)
  const gn = dk.geom(1), gp = dk.geom(-1)
  assert.equal(gn.tx, 601); assert.equal(gp.tx, -601)
  assert.ok(Math.abs(gn.s - 0.86) < 1e-9); assert.equal(gn.r, 18); assert.equal(gp.r, -18)
  assert.ok(Math.abs(gn.dim - 0.45) < 1e-9)
  assert.equal(gn.o, '0% 50%'); assert.equal(gp.o, '100% 50%')
  // 邻卡以内侧边为原点缩放,内沿在 601 - 288.5;居中卡外沿 288.5 ⇒ 间距 24rpx
  assert.equal((601 - 577 / 2) - 577 / 2, 24, '24rpx 间距')
  // 每侧露出:屏宽 750,邻卡内沿在 375 + 288.5 + 24 = 687.5 ⇒ 750 - 687.5 = 62.5 ≈ 62
  assert.ok(Math.abs((750 - (375 + 577 / 2 + 24)) - 62) < 1)
  // d=0 附近斜率 560(与手指 1:1)
  assert.ok(Math.abs(dk.geom(0.001).tx / 0.001 - 560) < 0.1)
  // 连续:d=1 两侧取值一致
  assert.ok(Math.abs(dk.geom(0.9999).tx - dk.geom(1.0001).tx) < 0.2)
})

test('松手判定沿用原页:80px 或 8px + 0.5px/ms 才翻,单张不翻', () => {
  const { dk } = loadDeck()
  assert.equal(dk.turn(3, -100, 0), 1)
  assert.equal(dk.turn(3, 100, 0), -1)
  assert.equal(dk.turn(3, -30, -0.8), 1)
  assert.equal(dk.turn(3, -30, -0.1), 0)
  assert.equal(dk.turn(3, -6, -2), 0)
  assert.equal(dk.turn(1, -200, -2), 0)
})

test('模板角色:1 张只有自己;2 张不首尾相接;≥3 张两侧都有且首尾相接;最多 3 张', () => {
  const { dk } = loadDeck()
  assert.deepEqual([0].map(i => dk.role(i, 0, 1)), ['c'])
  assert.deepEqual([0, 1].map(i => dk.role(i, 0, 2)), ['c', 'n'])
  assert.deepEqual([0, 1].map(i => dk.role(i, 1, 2)), ['p', 'c'])
  assert.deepEqual([0, 1, 2].map(i => dk.role(i, 0, 3)), ['c', 'n', 'p'])
  const five = [0, 1, 2, 3, 4].map(i => dk.role(i, 0, 5))
  assert.deepEqual(five, ['c', 'n', '', '', 'p'])
  assert.equal(five.filter(Boolean).length, 3)
})

test('静止落位:邻卡在 ±601rpx、转 ∓18°、压暗 .45,镜面条两侧都亮', () => {
  const { dk } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  assert.match(cardCss(view, 0), /translate3d\(0\.00rpx,0,0\) scale\(1\.0000\) rotateY\(0\.000deg\)/)
  assert.match(cardCss(view, 1), /translate3d\(601\.00rpx,0,0\) scale\(0\.8600\) rotateY\(18\.000deg\);transform-origin:0% 50%/)
  assert.match(cardCss(view, 4), /translate3d\(-601\.00rpx,0,0\) scale\(0\.8600\) rotateY\(-18\.000deg\);transform-origin:100% 50%/)
  assert.equal(view.dims.find(d => d.dataset.i === 1).css, 'opacity:0.450')
  assert.equal(view.stripL.css, 'opacity:1')
  assert.equal(view.stripR.css, 'opacity:1')
  for (const c of view.cards) assert.doesNotMatch(c.css, /\b(left|top|width|height|margin)\s*:/, '只写 transform / opacity')
})

test('拖动 1:1 跟手、零回调;越过阈值松手 → 弹簧(260/26/1)落到下一张,只回调一次 onDeckIndex', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  // 一步 = 560rpx = 280px(屏宽 375)。拖 -140px = 半步
  drag(dk, view, clock, [-20, -20, -20, -20, -20, -20, -20], { stepMs: 16 })
  // 松手前那一帧:居中卡 tx = 560·d + 41·d·|d|,d = -0.5
  assert.equal(view.calls.length, 1, '换票只告诉页面一次')
  assert.deepEqual(view.calls[0], { name: 'onDeckIndex', detail: { index: 1 } })
  assert.ok(view.deck.classes.has('deck--moving'), '弹簧在跑:手指落下由卡带接住')
  const n = settle(view, clock)
  assert.ok(n > 10 && n < 120, '弹簧要真跑若干帧再停:' + n)
  assert.equal(view.state.p, 1)
  assert.equal(view.state.mode, null)
  assert.ok(!view.deck.classes.has('deck--moving'))
  assert.equal(view.calls.length, 1)
})

test('拖动跟手:手指移动多少,居中卡就移动多少(rpx = px·750/375)', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  const dataset = { off: false, ww: 375 }
  const ev = (x, type = 'touchmove') => ({ type, currentTarget: { dataset }, touches: [{ clientX: x, clientY: 300 }], changedTouches: [{ clientX: x, clientY: 300 }], timeStamp: clock.t })
  dk.start(ev(200, 'touchstart'), view.owner)
  clock.t += 16; dk.move(ev(190), view.owner)
  clock.t += 16; dk.move(ev(180), view.owner)
  // d = 20/280 步;tx = 560d + 41d² ≈ -40.0 - 0.2
  const d = -20 / 280
  assert.ok(Math.abs(tx(cardCss(view, 0)) - (560 * d - 41 * d * d)) < 0.02)
  assert.equal(view.calls.length, 0, '拖动途中不回调逻辑层')
  // 拖动时高光带扫过居中卡、镜面条提亮
  assert.notEqual(view.specs.find(s => s.dataset.i === 0).css.indexOf('opacity:0.000'), 0)
  assert.match(view.his[0].css, /^opacity:0\.0[0-9][0-9]$/)
})

test('没过阈值:弹回原位,不回调', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [-10, -10, -10], { stepMs: 80 })
  settle(view, clock)
  assert.equal(view.calls.length, 0)
  assert.equal(view.state.p, 0)
})

test('快甩:8px 以上且速度 > .5px/ms 就翻,初速度来自手指', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [-12, -12], { stepMs: 8 })
  assert.deepEqual(view.calls[0], { name: 'onDeckIndex', detail: { index: 1 } })
  assert.ok(view.state.v > 3, '松手速度(步/秒)带进弹簧:' + view.state.v)
})

test('往右拖到上一张:≥3 张首尾相接(0 → 4)', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [30, 30, 30])
  assert.deepEqual(view.calls[0].detail, { index: 4 })
  settle(view, clock)
  assert.equal(view.state.p, 4, '落定后取模回 [0, n)')
})

test('弹簧可打断:新的一指在半路接住卡带,不跳回', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [-30, -30, -30])
  frames(view, clock, 3)
  const mid = view.state.p
  assert.ok(mid > 0.2 && mid < 1, '还在半路:' + mid)
  const dataset = { off: false, ww: 375 }
  dk.start({ type: 'touchstart', currentTarget: { dataset }, touches: [{ clientX: 200, clientY: 300 }], timeStamp: clock.t }, view.owner)
  assert.equal(view.state.mode, null, '接住:弹簧停')
  assert.equal(view.state.p, mid, '停在手指按下的地方')
})

test('两张票:另一张只在一侧,不首尾相接,两端橡皮筋', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([0, 1])
  sync(dk, view, 0, 2)
  assert.equal(view.stripL.css, 'opacity:0', '左边没有票,左镜面条不亮')
  assert.equal(view.stripR.css, 'opacity:1')
  // 往右拖(去「上一张」):没有上一张,橡皮筋
  const dataset = { off: false, ww: 375 }
  const ev = (x, type = 'touchmove') => ({ type, currentTarget: { dataset }, touches: [{ clientX: x, clientY: 300 }], changedTouches: [{ clientX: x, clientY: 300 }], timeStamp: clock.t })
  dk.start(ev(100, 'touchstart'), view.owner)
  clock.t += 16; dk.move(ev(380), view.owner)   // 280px = 一整步
  assert.ok(view.state.p < 0 && view.state.p > -0.4, '阻尼后不到半步:' + view.state.p)
  clock.t += 16; dk.end(ev(380, 'touchend'), view.owner)
  assert.equal(view.calls.length, 0, '没有上一张,不换票')
  settle(view, clock)
  assert.equal(view.state.p, 0)
  // 往左拖:换到第 2 张,不再往后
  drag(dk, view, clock, [-50, -50])
  assert.deepEqual(view.calls[0].detail, { index: 1 })
  settle(view, clock)
  drag(dk, view, clock, [-50, -50])
  settle(view, clock)
  assert.equal(view.calls.length, 1, '已到末尾,不绕回第一张')
  assert.equal(view.state.p, 1)
})

test('一张票:没有邻卡;拖动只伸出手指位移的 25%,弹回', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([0])
  sync(dk, view, 0, 1)
  const dataset = { off: false, ww: 375 }
  const ev = (x, type = 'touchmove') => ({ type, currentTarget: { dataset }, touches: [{ clientX: x, clientY: 300 }], changedTouches: [{ clientX: x, clientY: 300 }], timeStamp: clock.t })
  dk.start(ev(300, 'touchstart'), view.owner)
  clock.t += 16; dk.move(ev(160), view.owner)        // -140px
  assert.ok(Math.abs(view.state.p - 0.25 * 140 / 280) < 1e-9)
  clock.t += 16; dk.end(ev(160, 'touchend'), view.owner)
  settle(view, clock)
  assert.equal(view.state.p, 0)
  assert.equal(view.calls.length, 0)
})

test('翻面时不接拖动;launch 途中(data-off)不接触摸', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5, { flip: 1 })
  drag(dk, view, clock, [-60, -60, -60])
  assert.equal(view.calls.length, 0)
  assert.equal(view.state.p, 0)
  sync(dk, view, 0, 5, { prev: '0|5|1|0' })
  drag(dk, view, clock, [-60, -60, -60], { ds: { off: true } })
  assert.equal(view.calls.length, 0)
})

test('纵向手势不起拖,页面照常滚', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [3, 3, 3], { dy: 30 })
  assert.equal(view.state.p, 0)
  assert.equal(view.calls.length, 0)
})

test('点邻卡(页面发 go):弹到那张并回调一次', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  dk.cmd('go,4,,1', '', view.owner)
  assert.deepEqual(view.calls[0], { name: 'onDeckIndex', detail: { index: 4 } })
  settle(view, clock)
  assert.equal(view.state.p, 4)
})

test('页面自己换了当前票(重排 / 定位 / 回到页面)就直接落位;是卡带换的票则不被旧票号拽回', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [-60, -60, -60])
  // onDeckIndex 的 setData 还没回来:票数变了但票号没变 ⇒ 卡带继续去 1,不跳回 0
  sync(dk, view, 0, 6, { prev: '0|5|0|0' })
  assert.equal(view.state.want, 1)
  assert.equal(view.state.mode, 'spring')
  // setData 回来,票号 = 1 ⇒ 只补画
  view.mount([0, 1, 2])
  sync(dk, view, 1, 6, { prev: '0|6|0|0' })
  assert.equal(view.state.mode, 'spring')
  settle(view, clock)
  assert.equal(view.state.p, 1)
  // A-04(12-01)同款:入场途中第二路票单回来、当前票下标被重排成 2 ⇒ 当前票直接居中
  view.mount([1, 2, 3])
  sync(dk, view, 2, 6, { prev: '1|6|0|0' })
  assert.equal(view.state.p, 2)
  assert.match(cardCss(view, 2), /translate3d\(0\.00rpx/)
  assert.equal(view.calls.length, 1)
})

test('进场升起 + 首次左探:落定 0.6s 后整排左探 48rpx 再弹回一次', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5)
  dk.cmd('enter,0,1,1', '', view.owner)
  assert.match(view.inner.css, /translate3d\(0,560\.0px,0\) scale\(0\.9000\)/, '从下面升上来')
  let maxP = 0, t0 = null
  for (let i = 0; i < 400 && view.rafs.length; i += 1) {
    frames(view, clock, 1)
    if (!view.state.enter && t0 === null) t0 = clock.t
    if (view.state.p > maxP) maxP = view.state.p
  }
  assert.ok(Math.abs(maxP - 48 / 560) < 0.01, '左探到 48rpx:' + maxP * 560)
  assert.equal(view.state.p, 0, '弹回')
  assert.equal(view.calls.length, 0, '左探不换票')
  assert.equal(view.inner.css, '', '进场结束撤掉行内样式')
})

test('减动效:同一版式(邻卡不转)、拖动不跟手、松手 0.15s 淡出淡入换票;无弹簧 / 高光 / 左探', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1])
  sync(dk, view, 0, 5, { rm: 1 })
  assert.match(cardCss(view, 1), /translate3d\(601\.00rpx,0,0\) scale\(0\.8600\) rotateY\(0\.000deg\)/)
  drag(dk, view, clock, [-60, -60, -60])
  assert.equal(view.state.mode, null, '没有弹簧')
  assert.deepEqual(view.calls[0].detail, { index: 1 })
  let minO = 1, n = 0
  while (view.rafs.length && n < 100) { frames(view, clock, 1); n += 1; const m = /opacity:([\d.]+)/.exec(view.inner.css); if (m) minO = Math.min(minO, Number(m[1])) }
  assert.ok(n >= 8 && n <= 11, '约 150ms:' + n + ' 帧')
  assert.ok(minO < 0.1, '中途淡到底再换')
  assert.equal(view.state.p, 1)
  for (const s of view.specs) assert.match(s.css, /^opacity:0\.000/)
  dk.cmd('enter,0,1,2', '', view.owner)
  dk.cmd('nudge,,,3', '', view.owner)
  assert.equal(view.rafs.length, 0, '减动效下不进场、不左探')
})

test('镜面条只挂在一个开关上:去掉镜面条元素卡带照常跑', () => {
  const { dk, clock } = loadDeck()
  const view = makeView([4, 0, 1], { strips: false })
  sync(dk, view, 0, 5)
  drag(dk, view, clock, [-60, -60, -60])
  settle(view, clock)
  assert.equal(view.state.p, 1)
  const js = read('subpackageMember/signup/index.js')
  assert.match(js, /const DECK_STRIPS = true;/)
  assert.match(read('subpackageMember/signup/index.wxml'), /<block wx:if="\{\{deckStrips && ticketList\.length > 1\}\}">/)
})

test('页面:拖动路径没有 setData;onDeckIndex 做原 onDeckEnd 换票那一套并轻震', () => {
  const js = read('subpackageMember/signup/index.js')
  assert.doesNotMatch(js, /onDeckMove|onDeckStart|onDeckEnd|pagePoses|deckPoses|deckStill|_deckLay/)
  const wxml = read('subpackageMember/signup/index.wxml')
  assert.match(wxml, /<wxs module="dk" src="\.\/deck\.wxs" \/>/)
  assert.match(wxml, /bindtouchstart="\{\{dk\.start\}\}" bindtouchmove="\{\{dk\.move\}\}" bindtouchend="\{\{dk\.end\}\}" bindtouchcancel="\{\{dk\.end\}\}"/)
  assert.doesNotMatch(wxml, /wc__curl/)
  assert.match(wxml, /\(L\.next\|\|'下一张票：'\) : \(L\.prev\|\|'上一张票：'\)\) \+ item\.wTitle/)
  assert.match(wxml, /<text class="deck__count" wx:if="\{\{ticketList\.length > 1\}\}">\{\{currentSwiperTicket \+ 1\}\} \/ \{\{ticketList\.length\}\}<\/text>/)
  const wxs = fs.readFileSync(WXS, 'utf8')
  assert.doesNotMatch(wxs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), /\b(let|const)\s|=>|`/, 'WXS 是 ES5 子集')
  assert.match(wxs, /ownerInstance|requestAnimationFrame/)
  assert.match(wxs, /callMethod\('onDeckIndex', \{ index: idx \}\)/)
  const wxss = read('subpackageMember/signup/index.wxss')
  assert.doesNotMatch(wxss, /wc__curl|deck--still/)
  assert.match(wxss, /\.wc--c \{ -webkit-box-reflect: below 12rpx/, '倒影只给居中卡')
  assert.doesNotMatch(wxss, /^\.wc \{ -webkit-box-reflect/m)
})
