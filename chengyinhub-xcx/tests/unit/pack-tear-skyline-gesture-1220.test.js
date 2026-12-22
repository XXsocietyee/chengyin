// 自由探索卡包「拖拽撕开」:Skyline 走 pan-gesture-handler + worklet(pack-tear-sky.js),WebView 照旧 touch + setData。
// 文档:skyline/gesture.html(pan state 0/1/2/3/4、手势组件只在 Skyline 生效、虚组件只认一个直接子节点)
//       skyline/worklet.html(shared / applyAnimatedStyle / timing / runOnJS)
// 锁:① Skyline 拖动过程(state 2)零 setData;② 两条路径同一组守卫 / 阈值 / 收场;
//     ③ updater 画面与 _applyTear 逐值相同;④ WebView 下手势回调与共享变量都不出现;⑤ WXML 结构。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const PLAY = path.join(ROOT, 'pages/play/index.js')
const SKY = path.join(ROOT, 'pages/play/utils/pack-tear-sky.js')
const WXML = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8')
const WXSS = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxss'), 'utf8')

function fakeWorklet(log) {
  const shared = (v) => {
    let x = v
    return {
      get value() { return x },
      set value(n) { if (n && n.anim) { log.anims.push(n); x = n.to } else x = n },
    }
  }
  return {
    shared,
    timing: (to, opts) => ({ anim: 'timing', to, opts }),
    Easing: { bezier: (...a) => ({ bezier: a }), linear: (t) => t, out: (e) => e, quad: (t) => t },
    runOnJS: (fn) => (...a) => { log.js.push(fn.name || 'bound'); return fn(...a) },
  }
}

function loadPage(t, renderer) {
  const log = { setData: [], anims: [], js: [], styles: [], cleared: [], finish: [], haptics: 0 }
  const saved = ['Page', 'getApp', 'wx'].map((k) => [k, Object.prototype.hasOwnProperty.call(global, k), global[k]])
  try { t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }) } catch (e) { /* 同一 test 里第二次加载 */ }
  t.after(() => saved.forEach(([k, had, v]) => { if (had) global[k] = v; else delete global[k] }))
  const wxHost = {
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {},
    getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 390, windowHeight: 844, screenHeight: 844, safeArea: { bottom: 810 } }),
    getSystemInfoSync: () => ({ statusBarHeight: 20, windowWidth: 390, screenHeight: 844, safeArea: { bottom: 810 } }),
    nextTick: (cb) => cb(), vibrateShort() { log.haptics++ },
  }
  if (renderer === 'skyline') wxHost.worklet = fakeWorklet(log)
  let config
  global.Page = (v) => { config = v }
  global.getApp = () => ({ globalData: { features: {} }, getUserID: () => 9, isDevEnv: () => false, sendRequest() {} })
  global.wx = wxHost
  delete require.cache[SKY]   // 模块在加载时取 wx.worklet
  const localRequire = (id) => require(id.startsWith('.') ? path.resolve(path.dirname(PLAY), id) : id)
  new Function('Page', 'getApp', 'wx', 'require', 'module', 'exports', fs.readFileSync(PLAY, 'utf8'))(
    global.Page, global.getApp, wxHost, localRequire, { exports: {} }, {})
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)), renderer })
  page.setData = function (patch, cb) { log.setData.push(Object.keys(patch)); Object.assign(this.data, patch); if (cb) cb() }
  if (renderer === 'skyline') {
    page.applyAnimatedStyle = (sel, updater) => log.styles.push({ sel, updater })
    page.clearAnimatedStyle = (sel, ids) => log.cleared.push(sel)
  }
  page._finishTearAndDeal = (delay) => log.finish.push(delay)
  page._skyBoot()
  page._packSkyInit()
  return { page, log }
}

/** state 0 按下 → 1 判定 → 2 若干步 → 3 松手(或 4 取消) */
function pan(page, x0, xs, end = 3) {
  page.onPackPan({ state: 0, absoluteX: x0, deltaX: 0 })
  let last = x0
  xs.forEach((x, i) => { page.onPackPan({ state: i === 0 ? 1 : 2, absoluteX: x, deltaX: x - last }); last = x })
  page.onPackPan({ state: end, absoluteX: last, deltaX: 0 })
}

test('Skyline:拖动过程零 setData,只在起手 / 咬住 / 松手回逻辑层;过阈值补完并接爆炸发牌', (t) => {
  const { page, log } = loadPage(t, 'skyline')
  assert.equal(page._sky, true)
  log.setData.length = 0
  page.onPackPan({ state: 0, absoluteX: 100, deltaX: 0 })
  page.onPackPan({ state: 1, absoluteX: 104, deltaX: 4 })
  const afterBegin = log.setData.length
  assert.deepEqual(log.setData[0], ['tearPct'], '起手只挂撕口节点(tearPct > 0 同时是 openPack 重入守卫)')
  assert.deepEqual(log.styles.map((s) => s.sel), ['.fx-pack__rip', '.fx-pack__mouth', '.fx-pack__teeth'])
  for (let x = 110; x <= 230; x += 4) page.onPackPan({ state: 2, absoluteX: x, deltaX: 4 })
  const grabs = log.setData.slice(afterBegin)
  assert.deepEqual(grabs, [['packGrab']], '拖动 30 步只多一次咬住反馈,没有逐帧 setData')
  assert.equal(log.haptics, 1)
  assert.ok(Math.abs(page._tearP.value - (130 / 170) * 100) < 1e-9, '撕口从按下点起算(同 WebView 从 touchstart 起算)')
  page.onPackPan({ state: 3, absoluteX: 230, deltaX: 0 })
  assert.equal(page.data.packTorn, true)
  assert.equal(page.data.packSnap, true)
  assert.equal(page.data.tearPct, 100)
  const a = log.anims.pop()
  assert.equal(a.to, 100)
  assert.equal(a.opts.duration, 180, '补完时长 = TEAR_SNAP')
  assert.deepEqual(a.opts.easing.bezier, [0, 0, 0.58, 1], '曲线 = .is-snap 的 CSS ease-out')
  assert.equal(page._dragMoved, true, '同一根手指的 tap 要吞掉')
  t.mock.timers.tick(180)
  assert.deepEqual(log.finish, [90], '与 WebView 同一个收场:TEAR_SNAP 后 _finishTearAndDeal(90)')
})

test('Skyline:没过阈值 / 系统取消 ⇒ 弹回,撕口节点在 TEAR_SNAP+60 后卸掉', (t) => {
  for (const [xs, end] of [[[104, 150], 3], [[104, 280], 4]]) {
    const { page, log } = loadPage(t, 'skyline')
    pan(page, 100, xs, end)
    assert.equal(log.anims.pop().to, 0)
    assert.equal(page.data.packTorn, false)
    assert.equal(page.data.packGrab, false)
    t.mock.timers.tick(240)
    assert.equal(page.data.tearPct, 0)
    assert.equal(page.data.packSnap, false)
    assert.equal(log.finish.length, 0)
  }
})

test('Skyline:守卫与 WebView 同一条;bindtouch* 在 Skyline 不再跑 setData 路径', (t) => {
  const { page, log } = loadPage(t, 'skyline')
  page.onPackTouchStart({ touches: [{ clientX: 10 }] })
  assert.ok(!page._tearActive, 'Skyline 下 touch 路径让给手势')
  page.data.packTear = true
  log.setData.length = 0
  pan(page, 100, [104, 260])
  assert.equal(log.setData.length, 0, 'tap 四拍播放中拖不动')
  assert.equal(page._tearP.value, 0)
})

test('WebView:不建共享变量,手势回调空转,touch 路径照旧', (t) => {
  const { page, log } = loadPage(t, 'webview')
  assert.ok(!page._sky && !page._tearP)
  page.onPackPan({ state: 1, absoluteX: 200, deltaX: 0 })
  assert.equal(log.setData.length, 0)
  page.onPackTouchStart({ touches: [{ clientX: 100 }] })
  assert.equal(page._tearActive, true)
  page.onPackTouchMove({ touches: [{ clientX: 230 }] })
  assert.ok(page.data.tearPct > 60 && /translate\(/.test(page.data.tearSealStyle))
})

test('updater 画面与 _applyTear 逐值相同(rpx 按窗宽换 px)', (t) => {
  const { page } = loadPage(t, 'webview')
  const { sealUpdater, mouthUpdater, teethUpdater } = require(SKY)
  const k = 390 / 750
  for (const p of [0, 12.5, 30, 47.3, 60, 88.8, 100]) {
    page._applyTear(p)
    const m = page.data.tearSealStyle.match(/translate\(([-0-9.]+)rpx,([-0-9.]+)rpx\) rotate\(([-0-9.]+)deg\);opacity:([0-9.]+)/)
    const s = sealUpdater({ value: p }, k)()
    const n = s.transform.match(/translate\(([-0-9.]+)px,([-0-9.]+)px\) rotate\(([-0-9.]+)deg\)/)
    assert.ok(Math.abs(Number(n[1]) - Number(m[1]) * k) < 0.01, 'x @' + p)
    assert.ok(Math.abs(Number(n[2]) - Number(m[2]) * k) < 0.01, 'y @' + p)
    assert.ok(Math.abs(Number(n[3]) - Number(m[3])) < 0.01, 'rotate @' + p)
    assert.ok(Math.abs(s.opacity - Number(m[4])) < 0.006, 'opacity @' + p)
    // r17-L20 P2-3:撕口改动 transform(反向平移裁出同一段),不再动 width
    // 自检:不用 translate 百分比(Skyline 未验证);内联 rpx,worklet 按窗宽换 px
    const mx = page.data.tearMouthStyle.match(/^transform:translateX\(([-0-9.]+)rpx\)$/)
    const tx = page.data.tearTeethStyle.match(/^transform:translateX\(([-0-9.]+)rpx\)$/)
    assert.ok(Math.abs(Number(mx[1]) - (p - 100) * 4.24) < 0.01, 'mouth rpx @' + p)
    assert.ok(Math.abs(Number(tx[1]) + Number(mx[1])) < 0.01, 'teeth 反向 @' + p)
    const wm = mouthUpdater({ value: p }, k)().transform.match(/^translateX\(([-0-9.]+)px\)$/)
    const wt = teethUpdater({ value: p }, k)().transform.match(/^translateX\(([-0-9.]+)px\)$/)
    assert.ok(Math.abs(Number(wm[1]) - Number(mx[1]) * k) < 0.01, 'mouth px @' + p)
    assert.ok(Math.abs(Number(wt[1]) - Number(tx[1]) * k) < 0.01, 'teeth px @' + p)
  }
})

test('_resetPackFx(onHide 半路)把 Skyline 共享变量一并归零', (t) => {
  const { page } = loadPage(t, 'skyline')
  page.onPackPan({ state: 0, absoluteX: 100, deltaX: 0 })
  page.onPackPan({ state: 1, absoluteX: 104, deltaX: 4 })
  page.onPackPan({ state: 2, absoluteX: 200, deltaX: 96 })
  page.data.seatTiles = []
  page._resetPackFx()
  assert.equal(page._tearP.value, 0)
  assert.equal(page._tearArm.value, 0)
  assert.equal(page.data.tearPct, 0)
  page.onPackPan({ state: 3, absoluteX: 200, deltaX: 0 })
  assert.equal(page.data.packSnap, false, '清场后迟到的松手不再收场')
})

test('WXML:pan-gesture-handler 只包卡包一个子节点;位移层与上封口同框', () => {
  const m = WXML.match(/<pan-gesture-handler worklet:ongesture="onPackPan">([\s\S]*?)<\/pan-gesture-handler>/)
  assert.ok(m, '没抓到卡包的 pan-gesture-handler')
  const inner = m[1].replace(/<!--[\s\S]*?-->/g, '').trim()
  assert.ok(inner.startsWith('<view class="fx-packwrap"'), '直接子节点必须是 .fx-packwrap')
  let depth = 0, tops = 0
  for (const tag of inner.match(/<\/?view\b[^>]*>/g)) {
    if (tag.startsWith('</')) depth--
    else { if (depth === 0) tops++; if (!tag.endsWith('/>')) depth++ }
  }
  assert.equal(tops, 1, '手势组件「仅能含有一个直接子节点」')
  assert.match(WXML, /<view class="fx-pack__rip">\s*<view class="fx-pack__seal fx-pack__seal--t" style="\{\{tearSealStyle\}\}">/)
  const rip = WXSS.match(/\.fx-pack__rip\{([^}]*)\}/)[1]
  const seal = WXSS.match(/\.fx-pack__seal--t\{([^}]*)\}/)[1]
  assert.match(rip, /position:absolute/)
  assert.match(rip, /top:0/)
  assert.equal(rip.match(/height:([0-9]+rpx)/)[1], seal.match(/height:([0-9]+rpx)/)[1])
  assert.doesNotMatch(rip, /z-index|transform|overflow/, 'WebView 下这层不能改层级 / 裁剪')
})
