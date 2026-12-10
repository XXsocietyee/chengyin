'use strict'
/* motion-gates-1210:章节门的动效对原型(prototype/web/mp.html「Triangular pyramid」/「Chapter gates, one per look」)。
 * 1. 星尘三棱锥:gate-prism.wxs 的 change:prop 与锥体节点同一次 setData 创建,首帧取不到 .cfp__rot 时以前直接停 = 开发者工具里锥体整段不动;
 *    现在像原型 tick 的 el._seen 一样等节点挂上再转,挂上过又卸下才停。
 * 2. 慢放:章节门所有计时 / 过渡 / 转面 / 尘的时钟都乘 utils/motion-scale.js。
 * 3. 减少动态效果:门整体只淡入淡出,门内不动。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const DIR = path.join(ROOT, 'pages/playkit/components/chapter-flip')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const G = require('../../pages/play/utils/flip-gates.js')

function loadPrism(clock) {
  const src = read('pages/playkit/utils/wxs/gate-prism.wxs')
  const module = { exports: {} }
  vm.runInNewContext(src, { module, Math, Number, getDate: () => ({ getTime: () => clock.t }) })
  return module.exports
}
/** 假视图层:mounted() 决定 .cfp__rot 此刻在不在树上 */
function view(mounted) {
  const rot = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const sh = [0, 1, 2].map(() => ({ style: {}, setStyle(s) { Object.assign(this.style, s) } }))
  const frames = [], state = {}
  const ins = { getState: () => state, selectComponent: () => (mounted() ? rot : null), selectAllComponents: (q) => (mounted() && q === '.cfp__sh' ? sh : []), requestAnimationFrame: (f) => frames.push(f) }
  const ry = () => (rot.style.transform ? -Number(/rotateY\((-?[\d.]+)deg\)/.exec(rot.style.transform)[1]) : null)
  return { rot, sh, frames, state, ins, ry }
}
function runner(clock, frames) {
  return (ms) => { const end = clock.t + ms; while (clock.t < end && frames.length) { clock.t += 16; frames.shift()() } }
}

test('三棱锥:节点比 change:prop 晚挂上几帧也照样转一面(原先首帧取不到就停,锥体整段不动)', () => {
  const clock = { t: 0 }, P = loadPrism(clock)
  let on = false
  const v = view(() => on), run = runner(clock, v.frames)
  P.arm(G.prismMotion(3, 1, false), null, v.ins)
  assert.equal(v.ry(), null, '首帧节点还没挂上')
  run(48); assert.equal(v.state.run, true, '没挂上时继续逐帧等')
  on = true
  run(16); assert.equal(v.ry(), 240, '挂上后先正对上一章那面')
  run(380 + 650)
  assert.ok(Math.abs(v.ry() - 360) <= 7.01, '380ms 后 650ms 转到这一章那面')
  assert.ok(Number(v.sh[0].style.opacity) < 0.15 && Number(v.sh[1].style.opacity) > 0.8, '正对的面亮、背过去的面压暗')
  const a = v.ry(); run(600); assert.notEqual(v.ry(), a, '转完以后 ±7° 摆,不静止')
  on = false; run(32); assert.equal(v.state.run, false, '门卸下以后停下逐帧')
})

test('三棱锥:第一章不转,升起后就开始摆(原型 gatePyramid ci === 0)', () => {
  const clock = { t: 1000 }, P = loadPrism(clock)
  const v = view(() => true), run = runner(clock, v.frames)
  const m = G.prismMotion(0, 1, false)
  assert.deepEqual([m.from, m.to, m.delay, m.ms], [0, 0, 0, 0])
  P.arm(m, null, v.ins)
  const seen = new Set(); for (let i = 0; i < 60; i++) { run(16); seen.add(v.ry().toFixed(2)) }
  assert.ok(seen.size > 10, '一直在摆')
  assert.ok([...seen].every((r) => Math.abs(Number(r)) <= 7.01), '摆幅 ±7°')
})

test('三棱锥:节点一直没挂上,有限帧后放弃,不空转', () => {
  const clock = { t: 0 }, P = loadPrism(clock)
  const v = view(() => false), run = runner(clock, v.frames)
  P.arm(G.prismMotion(1, 1, false), null, v.ins)
  run(16 * 400)
  assert.equal(v.state.run, false); assert.equal(v.frames.length, 0)
})

test('三棱锥慢放:delay / ms 乘倍数,摆动周期也乘', () => {
  const m = G.prismMotion(2, 1, false, 4)
  assert.equal(m.delay, 1520); assert.equal(m.ms, 2600); assert.equal(m.sc, 4)
  assert.equal(G.prismMotion(2, 1, false).sc, 1, '默认 1')
  const clock = { t: 0 }, P = loadPrism(clock)
  const v = view(() => true), run = runner(clock, v.frames)
  P.arm(m, null, v.ins)
  run(380 + 660); assert.ok(v.ry() < 130, '原速该转完的时刻,×4 还没怎么转')
  run((380 + 650) * 4 - (380 + 660) + 32); assert.ok(Math.abs(v.ry() - 240) <= 7.01, '×4 的时刻转到这一章那面')
})

test('三棱锥减动效:直接落到这一章那面,不摆、不逐帧', () => {
  const clock = { t: 0 }, P = loadPrism(clock)
  const v = view(() => true)
  P.arm(G.prismMotion(3, 1, true), null, v.ins)
  assert.equal(v.ry(), 360); assert.equal(v.state.run, false); assert.equal(v.frames.length, 0)
})

test('gate-prism.wxs 里的小数都写成 0.x', () => {
  const src = read('pages/playkit/utils/wxs/gate-prism.wxs').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  assert.equal(/[^\w.]\.\d/.test(src), false)
})

test('星尘的尘:慢放 ×2 走两倍时间 = 原速走一倍(时钟按倍数放慢)', () => {
  const a = G.dustField(390, 844, 1600, 0), b = G.dustField(390, 844, 1600, 0, 2)
  const ctx = { beginPath() {}, arc() {}, fill() {} }
  for (let i = 1; i <= 60; i++) { G.drawDust(ctx, a, i * 16); G.drawDust(ctx, b, i * 32) }
  a.P.forEach((p, i) => { assert.ok(Math.abs(p.x - b.P[i].x) < 1e-6 && Math.abs(p.y - b.P[i].y) < 1e-6) })
})

function load(scale) {
  let def = null
  const prevC = global.Component, prevA = global.getApp
  global.Component = (d) => { def = d }
  global.getApp = () => ({ globalData: { motionScale: scale } })
  delete require.cache[require.resolve(path.join(DIR, 'index.js'))]
  require(path.join(DIR, 'index.js'))
  global.Component = prevC
  return { def, restore: () => { global.getApp = prevA } }
}
function inst(def, props) {
  const c = { data: Object.assign({}, def.data, { mode: 'gate', faces: [{}, {}, { label: '通关 · 外滩的信' }], endInfo: null, info: { number: '03', title: '外滩' }, reducedMotion: false }, props), setData(p, cb) { Object.keys(p).forEach((k) => { const ks = k.split('.'); let o = this.data; ks.slice(0, -1).forEach((x) => { o = o[x] }); o[ks[ks.length - 1]] = p[k] }); if (cb) cb() }, triggerEvent() {}, animate() {} }
  Object.keys(def.methods).forEach((k) => { c[k] = def.methods[k].bind(c) })
  c._S = 1; c._W = 390; c._H = 844; c._cx = 195; c._cy = 281; c._ctx = {}
  c._off = () => ({ width: 92, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true } }) })
  c._mask = () => new Uint8ClampedArray(390 * 420 * 4).fill(255)
  return c
}
function timers(fn) {
  const prev = global.setTimeout, got = []
  global.setTimeout = (f, ms) => { got.push(ms); return 0 }
  try { fn() } finally { global.setTimeout = prev }
  return got
}

test('组件慢放 ×3:计时、毛笔字延迟、站牌点延迟、三棱锥转面都乘倍数;--ms 挂在根节点给 WXSS', () => {
  const { def, restore } = load(3)
  try {
    const st = inst(def, { look: { style: 'STARDUST' } })
    def.lifetimes.attached.call(st)
    assert.equal(st.data.ms, 3); assert.equal(st.data.pre, true)
    st._v = 'pyramid'
    const t = timers(() => st._gateIntro(st.data.info))
    assert.deepEqual([st.data.prism.delay, st.data.prism.ms, st.data.prism.sc], [1140, 1950, 3])
    assert.equal(st._dust.k, 3)
    assert.deepEqual(t, [], '第三章不升起')
    const cap = timers(() => { st._stage = ''; st._v = 'pyramid'; st._decode = () => {}; st._toStart(false) })
    assert.ok(cap.includes(640 * 3), '章首 380+260ms × 3 浮上')
    const paper = inst(def, { look: { style: 'PAPER' } }); paper._v = 'brush'
    const pt = timers(() => paper._gateIntro(paper.data.info))
    assert.deepEqual(paper.data.gp.chars.map((c) => c.d), [900, 2460, 4020], '第 i 字 (300 + i·520) × 3 起写')
    assert.ok(pt.includes(G.brushTimes(3).seal * 3), '盖印时刻 × 3')
    const city = inst(def, { look: { style: 'CYBER' } }); city._v = 'board'
    timers(() => city._gateIntro(city.data.info))
    assert.ok(city.data.boardView.on.every((p) => p.e - p.d >= 2999 && p.e - p.d <= 3001), '亮光在落定 1s × 3 后才亮')
    const fog = inst(def, { look: { style: 'SURVIVAL' } }); fog._v = 'fog'
    assert.deepEqual(timers(() => fog._gateIntro(fog.data.info)), [G.FOG.write * 3, G.FOG.clear * 3])
  } finally { restore() }
})

test('减少动态效果:有外观的门照样先透明再淡入(只剩淡入),门内全部直接到位', () => {
  const { def, restore } = load(1)
  try {
    for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
      const c = inst(def, { look: { style }, reducedMotion: true })
      def.lifetimes.attached.call(c)
      assert.equal(c.data.pre, true, style + ':减动效也淡入')
    }
    const st = inst(def, { look: { style: 'STARDUST' }, reducedMotion: true, info: { number: '01', title: 'x' } }); st._v = 'pyramid'
    timers(() => st._gateIntro(st.data.info))
    assert.equal(st.data.pyr.rise, false, '不升起'); assert.equal(st.data.prism.rm, true); assert.equal(st._dust, null, '不飘尘')
    const legacy = inst(def, { look: { legacy: true }, reducedMotion: true }); def.lifetimes.attached.call(legacy)
    assert.equal(legacy.data.pre, false, '老主题圆点门不变')
  } finally { restore() }
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  assert.match(css, /\.cf--gate\.cf--reduced:not\(\.cf--v-dots\):not\(\.is-out\) \{ transition: opacity calc\(1s\*var\(--ms,1\)\) ease; \}/)
  for (const sel of ['cf__ck', 'gp__ch', 'bd__on', 'fog, .cf--reduced .fog__n']) assert.match(css, new RegExp('\\.cf--reduced \\.' + sel.replace(/[.]/g, '\\.') + '[^{]*\\{ transition: none;'), sel)
  const js = read('pages/playkit/components/chapter-flip/index.js')
  assert.match(js, /if \(this\.data\.pre\) \(this\._timers = this\._timers \|\| \[\]\)\.push\(setTimeout\([^)]*\) => \{ if \(!this\._gone\) this\.setData\(\{ pre: false \}\); \}, 30\)\)/, '淡入不走 _at 的 0ms')
})

test('WXSS:章节门的过渡时长都乘 --ms;时值与曲线照原型', () => {
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  const want = [
    'transition: opacity calc(.9s*var(--ms,1)) ease, transform calc(.9s*var(--ms,1)) cubic-bezier(.2,.8,.2,1);',   // .gate__c>*
    '.cf__cap.is-in .cf__ct { transition-delay: calc(.12s*var(--ms,1)); }',
    '.cf__cap.is-in .cf__cd { transition-delay: calc(.24s*var(--ms,1)); }',
    '.cf__cap.is-in .cf__go { transition-delay: calc(.4s*var(--ms,1)); }',
    'transition: opacity calc(1.4s*var(--ms,1)) cubic-bezier(.2,.8,.2,1), transform calc(1.4s*var(--ms,1)) cubic-bezier(.2,.8,.2,1);',   // pyrRise
    '.cf--gate:not(.cf--v-dots) { transition: opacity calc(1s*var(--ms,1)) ease; }',
    '.cf--gate:not(.cf--v-dots).is-out { transition: opacity calc(.8s*var(--ms,1)) ease; }',
    'transition: opacity calc(1.6s*var(--ms,1)) ease;',   // 雾散到 .5
    'mask-position calc(.62s*var(--ms,1)) cubic-bezier(.45,.05,.4,1);',   // @keyframes brush .62s
    'transition: transform calc(1s*var(--ms,1)) cubic-bezier(.215,.61,.355,1), opacity calc(1s*var(--ms,1)) linear',   // 站牌 1 - (1-k)^3
  ]
  want.forEach((w) => assert.ok(css.includes(w), w))
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.match(wxml, /style="--ms:\{\{ms\}\};"/)
  assert.match(wxml, /transition-delay:\{\{item\.d\}\}ms,\{\{item\.d\}\}ms,\{\{item\.e\}\}ms;/)
  assert.match(read('pages/playkit/components/chapter-flip/index.js'), /\], msScaled\(420\), \(\) =>/, '石印按下 .42s cubic-bezier(.3,1.5,.5,1) × 慢放')
})

/* ---- lead DevTools 复核(#267):星尘面上的章节照片没了;末世门只有大号「1」在淡,没有天气 ---- */
test('三棱锥:逐帧只写 .cfp__rot 与 .cfp__sh,绝不 setStyle 面(setStyle 整组覆盖会抹掉面的宽高 / 3D 变换 = 照片窗消失)', () => {
  const clock = { t: 0 }, P = loadPrism(clock)
  const touched = []
  const face = () => ({ setStyle(s) { touched.push(s) } })
  const v = view(() => true)
  const sel = v.ins.selectAllComponents
  v.ins.selectAllComponents = (q) => (q === '.cfp__f' ? [face(), face(), face()] : sel(q))
  P.arm(G.prismMotion(2, 1, false), null, v.ins); runner(clock, v.frames)(2000)
  assert.deepEqual(touched, [])
  const src = read('pages/playkit/utils/wxs/gate-prism.wxs').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  assert.doesNotMatch(src, /\.cfp__f/)
  // 面的几何仍在 WXML 行内,照片窗在面里
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.match(wxml, /class="cfp__f" style="\{\{item\.style\}\}"/)
  assert.match(wxml, /<image wx:if="\{\{item\.img\}\}" class="cfp__img" src="\{\{item\.img\}\}"/)
  const lay = G.prismLayout([{ cover: 'prev' }, { cover: 'cat' }, { cover: 'topic' }], 0, 1)
  assert.equal(lay.faces[0].img, 'cat', '第一章正对的面 = 这一章的照片')
})

function ctx2d() {
  const log = { fills: [], strokes: 0 }
  const c = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, fillRect(x, y, w, h) { log.fills.push(c.fillStyle) }, stroke() { log.strokes++ },
    createRadialGradient: () => ({ addColorStop() {} }), drawImage() {}, log }
  return c
}
test('末世门的天气(原型 weather.js d_survival):默认 = 雷暴,门一出来先劈一道(整屏亮 .62 + 闪电),雨丝 170 条斜着落', () => {
  assert.deepEqual(['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE', ''].map((p) => G.weatherOf({ palette: p })), ['storm', 'snow', 'rain', 'clear', 'fog', 'storm'])
  const f = G.weatherField('storm', 390, 844, 1, 0), c = ctx2d()
  assert.equal(f.drops.length, 170)
  const y0 = f.drops[0].y, x0 = f.drops[0].x
  G.drawWeather(c, f, 16)
  assert.ok(f.lit > 0.9 && f.bolt.length > 10, '第一帧就闪')
  assert.ok(c.log.fills.some((s) => /^rgba\(205,214,255,0\.6/.test(s)), '整屏一亮')
  assert.ok(c.log.strokes >= 170, '雨丝 + 闪电都画了')
  assert.ok(f.drops[0].y > y0 && f.drops[0].x < x0, '雨往下、往左斜')
  for (let t = 32; t < 1000; t += 16) G.drawWeather(c, f, t)
  assert.equal(f.lit, 0, '频闪最多 .26+.1+.2s 后熄掉')
  assert.ok(f.flashAt >= 1.6 && f.flashAt <= 4.8 + 0.1, '下一道 1.6–4.8s 后')
  assert.equal(G.weatherField('rain', 390, 844, 1, 0).drops.length, 54, '红 = 轻雨 170×.32')
  assert.equal(G.weatherField('snow', 390, 844, 1, 0).flakes.length, 230, '蓝 = 雪 230 片')
  for (const w of ['clear', 'fog']) { const q = G.weatherField(w, 390, 844, 1, 0); assert.equal(q.drops.length + q.flakes.length, 0, w + ':静的天') }
})

test('末世门的天气慢放:×3 走三倍时间 = 原速一倍', () => {
  const a = G.weatherField('snow', 390, 844, 1, 0), b = G.weatherField('snow', 390, 844, 3, 0), c = ctx2d()
  for (let i = 1; i <= 40; i++) { G.drawWeather(c, a, i * 16, () => 0.5); G.drawWeather(c, b, i * 48, () => 0.5) }
  a.flakes.forEach((p, i) => { assert.ok(Math.abs(p.x - b.flakes[i].x) < 1e-6 && Math.abs(p.y - b.flakes[i].y) < 1e-6) })
})

test('组件:末世门挂上活的天(画在画布上、压在雾层下面),减动效只留静的天', () => {
  const { def, restore } = load(1)
  try {
    const fog = inst(def, { look: { style: 'SURVIVAL', palette: 'BLUE' } }); fog._v = 'fog'
    timers(() => fog._gateIntro(fog.data.info))
    assert.equal(fog._wx.wx, 'snow'); assert.ok(fog._wxSky, '静的天烘好了')
    fog._brush = null; fog._board = null; fog._scene = { show: false }; fog._turn = null; fog._flash = 0; fog._shards = []; fog._waves = []; fog._confetti = []; fog._confettiUntil = 0; fog._tiles = []; fog._sparks = []
    assert.equal(fog._idle(Date.now()), false, '天气在动,画布逐帧')
    const rm = inst(def, { look: { style: 'SURVIVAL' }, reducedMotion: true }); rm._v = 'fog'
    timers(() => rm._gateIntro(rm.data.info))
    assert.equal(rm._wx, null); assert.ok(rm._wxSky)
  } finally { restore() }
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.ok(wxml.indexOf('id="cf"') < wxml.indexOf('class="fog__under"'), '画布(天)在 gate__under / 天色层下面,跟原型 gateFog 同序')
})
