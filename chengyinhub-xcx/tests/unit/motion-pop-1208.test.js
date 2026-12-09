// proto/motion-pop-1208:弹层 / 底部卡 / 按压的动效逐值对齐原型(spring.js / stop.js / core.js pop / world.css .popw),
// 以及慢放开关 globalData.motionScale(WXS 读宿主 data-ms,真实流逝 ÷ 倍数)。参数表见 docs/handoff/proto-parity-1208/MOTION-POP.md。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
function loadWxs(rel, clock) {
  const module = { exports: {} }
  vm.runInNewContext(read(rel), { module, Math, String, Number, parseFloat, getDate: () => ({ getTime: () => clock.t }) }, { filename: rel })
  return module.exports
}
function makeEl(rect, dataset = {}) {
  const st = {}
  return {
    rect, dataset, style: {}, classes: new Set(), frames: [],
    getState() { return st }, getDataset() { return this.dataset },
    setStyle(s) { this.style = Object.assign({}, s) }, addClass(c) { this.classes.add(c) }, removeClass(c) { this.classes.delete(c) },
    getBoundingClientRect() { const r = this.rect; return Object.assign({ right: r.left + r.width, bottom: r.top + r.height }, r) },
    requestAnimationFrame(fn) { this.frames.push(fn) },
  }
}
function framesToRest(el, clock) { let n = 0; while (el.frames.length && n < 2000) { clock.t += 16; el.frames.splice(0).forEach((f) => f()); n++ } return n }

test('慢放:同一条弹簧在 data-ms=10 下真实用时约是原速的 10 倍,终点不变', () => {
  const run = (ms) => {
    const clock = { t: 1000 }
    const mo = loadWxs('components/proto-pop/morph.wxs', clock)
    const el = makeEl({ left: 30, top: 300, width: 330, height: 260 }, ms ? { ms } : {})
    mo.popCmd('open|1|300,40,40,40', '', null, el)
    return { n: framesToRest(el, clock), style: el.style }
  }
  const a = run(0), b = run(10)
  assert.equal(a.style.scale, '')
  assert.equal(b.style.scale, '')
  assert.ok(b.n > a.n * 8 && b.n < a.n * 12, a.n + ' → ' + b.n)
  const clock = { t: 0 }
  assert.equal(loadWxs('components/proto-pop/morph.wxs', clock).sec(0.18, 10), '1.8s')
})

test('慢放开关接到每个弹层宿主:data-ms / data-press-ms / --ms,时长用 ms()', () => {
  assert.match(read('components/proto-pop/index.wxml'), /data-ms="\{\{_ms\}\}"/)
  assert.match(read('components/proto-pop/index.wxml'), /data-press-ms="\{\{_ms\}\}"/)
  assert.match(read('components/proto-pop/sheet/index.wxml'), /data-ms="\{\{_ms\}\}"/)
  assert.match(read('pages/play/components/story-sheet/index.wxml'), /data-ms="\{\{ms\}\}"/)
  assert.match(read('utils/wxs/press.wxs'), /\(t - s\.t\) \/ s\.sc/)
  assert.match(read('components/proto-pop/sheet/index.wxss'), /calc\(\.35s \* var\(--ms, 1\)\)/)
})

test('居中弹窗:原型 .popw 整层 fadeIn / fadeOut .25s(星尘 / 末世进场不淡),250ms 后卸载,✕ / 按钮不震动', () => {
  const css = read('components/proto-pop/index.wxss')
  assert.match(css, /opacity calc\(\.25s \* var\(--ms, 1\)\)/)
  assert.match(css, /\.ppw\.is-out \{ opacity: 0; \}/)
  assert.match(css, /\.ppw--stardust, \.ppw--survival \{[^}]*opacity: 1;/)
  const js = read('components/proto-pop/index.js')
  assert.match(js, /const OUT_MS = 250;/)
  assert.doesNotMatch(js, /haptic\(/)
})

test('底部卡:内容按原型 .sh__v shv .45s 上浮 10px 淡入;遮罩开 .35s / 关 .3s;✕ 不震动', () => {
  const css = read('components/proto-pop/sheet/index.wxss')
  assert.match(css, /\.sh__in \{[^}]*opacity: 0; transform: translateY\(19rpx\);/)
  assert.match(css, /\.sh\.is-ready \.sh__in \{ opacity: 1; transform: none;/)
  assert.match(css, /background-color calc\(\.3s \* var\(--ms, 1\)\)/)
  assert.doesNotMatch(read('components/proto-pop/sheet/index.js'), /haptic\(/)
})

test('工具卡切到下一张(原型 openTools 行:v.close(); setTimeout(fn, 220)):先收回,220ms 后从 ⋯ 长出', () => {
  const js = read('pages/play/index.js')
  for (const m of ['openCastBill', 'openEvidenceCards', 'openJourneyRewards', 'openCharOverlay', 'openThemeGameplay', 'openHelpFromTools', 'openStackOrChaptersFromTools', 'openThemeHistory']) {
    assert.match(js, new RegExp("const TOOLS_SWITCH = \\[[^\\]]*'" + m + "'"), m)
  }
  assert.match(js, /this\._wrapToolsSwitch\(\);/)
  assert.match(js, /\}, msScaled\(220\)\);/)
  assert.match(js, /this\._toolsOrigin = this\._pressOrigin \|\| null;/)
  // 行为:工具卡开着时调开卡方法 → 先收工具卡,220ms 后才真正打开,起点换回按 ⋯ 时的矩形
  const calls = []
  const timers = []
  const page = { data: { sessionToolsOpen: true, toolsOut: false, reducedMotion: false }, _toolsOrigin: { left: 1, top: 2, width: 3, height: 4 },
    _toolsClose() { calls.push('close') }, openCastBill() { calls.push('cast:' + JSON.stringify(this._pressOrigin && this._pressOrigin.left)) } }
  const src = js.slice(js.indexOf('  _wrapToolsSwitch() {'), js.indexOf('\n  },\n', js.indexOf('  _wrapToolsSwitch() {')) + 5)
  const fn = vm.runInNewContext('({' + src + '})', { TOOLS_SWITCH: ['openCastBill'], msScaled: (x) => x, setTimeout: (f, ms) => timers.push([f, ms]), clearTimeout() {}, Date, Object })._wrapToolsSwitch
  fn.call(page)
  page.openCastBill({})
  assert.deepEqual(calls, ['close'])
  assert.equal(timers[0][1], 220)
  timers[0][0]()
  assert.deepEqual(calls, ['close', 'cast:1'])
  page.data.sessionToolsOpen = false
  page.openCastBill({})
  assert.deepEqual(calls, ['close', 'cast:1', 'cast:1'], '工具卡没开时直接打开')
  const ts = read('pages/play/components/tools-sheet/index.js')
  assert.match(ts, /this\._setT = setTimeout\(show, ms\(220\)\)/)
  assert.match(read('pages/play/components/tools-sheet/index.wxml'), /out="\{\{out \|\| away\}\}"/)
})

test('列表卡:「好的」= 原型 .sbtn2:active scale(.97) .15s + 弹簧;属性数组先规整,WXML 不用 .length', () => {
  const w = read('pages/play/components/list-sheet/index.wxml')
  assert.doesNotMatch(w, /\.length/)
  assert.match(w, /wx:for="\{\{_rows\}\}"/)
  assert.match(w, /data-press-ms="\{\{_ms\}\}"/)
  assert.match(read('pages/play/components/list-sheet/index.wxss'), /\.ls-go--on \{ transform: scale\(\.97\); \}/)
})

test('正文拖拽(原型 stop.js:174):没滚过时往下拖 6px 后接管并跟手;往上 / 已滚过交还滚动', () => {
  const clock = { t: 1000 }
  const mo = loadWxs('components/proto-pop/morph.wxs', clock)
  const sh = makeEl({ left: 15, top: 400, width: 360, height: 420 })
  const w = makeEl({ left: 0, top: 0, width: 390, height: 844 })
  const ost = {}
  const owner = { getState: () => ost, selectComponent: (s) => (s === '.sh' ? sh : w), callMethod() {} }
  const touch = (y) => ({ touches: [{ clientY: y }], changedTouches: [{ clientY: y }] })
  mo.bodyStart(touch(500), owner)
  assert.equal(mo.bodyMove(touch(503), owner), undefined, '6px 以内不接管')
  assert.equal(mo.bodyMove(touch(560), owner), false, '往下拖过阈值:接管(阻止滚动)')
  assert.match(sh.style.transform, /translateY\(60px\)/)
  mo.bodyEnd(touch(560), owner)
  // 往上:交还滚动
  mo.bodyStart(touch(500), owner)
  assert.equal(mo.bodyMove(touch(480), owner), undefined)
  assert.equal(ost.bd, null)
  // 已滚过:不接管
  mo.bodyScroll({ detail: { scrollTop: 40 } }, owner)
  mo.bodyStart(touch(500), owner)
  assert.equal(ost.bd, null)
  assert.match(read('components/proto-pop/sheet/index.wxml'), /class="sh__b"[^>]*bindtouchmove="\{\{mo\.bodyMove\}\}"/)
})
