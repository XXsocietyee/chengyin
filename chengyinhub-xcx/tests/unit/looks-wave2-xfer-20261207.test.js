// xfer-20261207 wave 2 · LOOKS2 车道:外观车道剩下的 gap_looks 行 + wave-2 默认里与外观有关的几条。
//   · 风格名「城市」(原「夜城」)· 城市静帧按章轮换 · 编辑器预览用玩家页同一份纸纹 / 毛衣针脚
//   · #6 星尘:深度 + 重力 + 滚动带起的风 + 手机倾斜(look-fx + tilt-sensor)
//   · #8 末世:Apple 天气式的天(渐变 / 太阳光晕 / 云带 / 远处闪电),只占上四成
//   · #10 星尘景深(story-depth.wxs,滚动原样转给 onChapterScroll)+ 章节开场背景由虚到实
//   · #15 碎片按外观换成收藏品(邮票 / 星图 / 天气徽章 / 车票)· #17 答对抖点波 · #22 按压弹簧(press.wxs)
//   · 故事地图相机飞入(全景 → 平移到下一站,平面)· 纪念卡光箔跟手机倾斜
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const fakeCtx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : /^create(Radial|Linear)Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })

function loadWxs(rel, clock) {
  const module = { exports: {} }
  vm.runInNewContext(read(rel), { module, Math, String, Number, parseFloat, isFinite, getDate: () => ({ getTime: () => clock.t }) }, { filename: rel })
  return module.exports
}

test('风格名叫「城市」:三份 theme-look 与生成器都改了,玩家能看到的地方不再有「夜城」', () => {
  const look = require('../../pages/play/utils/theme-look.js')
  assert.equal(look.STYLES.find((s) => s.value === 'CYBER').label, '城市')
  for (const f of ['pages/play/utils/theme-look.js', 'pages/publish/utils/publish/theme-look.js', 'pages/publishkit/utils/publish/theme-look.js',
    'pages/publish/fabu/look-sheet.wxml', 'pages/publish/fabu/theme-look-editor.js', 'scripts/gen-look-palettes.js',
    'pages/play/look-tokens.wxss', 'pages/publish/fabu/look-tokens.wxss', 'pages/publishkit/components/look-preview/index.wxss']) {
    assert.ok(!read(f).includes('夜城'), f + ' 还写着夜城')
  }
})

test('城市静帧按章轮换:第 i 章取第 i % 3 帧;不是城市不动;进章时同步', () => {
  const cb = require('../../pages/play/utils/city-bg.js')
  const cards = [{ id: 11 }, { id: 12 }, { id: 13 }, { id: 14 }]
  assert.equal(cb.frameForChapter(cards, 13), 2)
  assert.equal(cb.frameForChapter(cards, '14'), 3)
  assert.equal(cb.frameForChapter(cards, 99), 0)
  assert.equal(cb.frameForChapter(null, 1), 0)
  const playLook = require('../../pages/play/utils/play-look.js')
  const m = playLook.methods()
  const page = Object.assign({ data: { chapterCards: cards, chapter: { id: 14 }, lookCity: '' }, setData(p) { Object.assign(this.data, p) } }, m)
  page._look = { style: 'CYBER', palette: 'RED', params: {} }
  page._syncCityFrame()
  assert.equal(page.data.lookCity, cb.BASE + 'city-red-0.jpg'.replace('-0', '-' + (3 % 3)))
  page.data.chapter = { id: 12 }; page._syncCityFrame()
  assert.equal(page.data.lookCity, cb.BASE + 'city-red-1.jpg')
  page._look = { style: 'PAPER', params: {} }; page.data.lookCity = 'x'; page._syncCityFrame()
  assert.equal(page.data.lookCity, 'x', '纸本不碰街景')
  assert.match(read('pages/play/utils/theme-backpack.js'), /_enterThemeChapter\(\) \{\n\s+if \(typeof this\._syncCityFrame === 'function'\) this\._syncCityFrame\(\);/)
})

test('编辑器预览的纸纹 / 毛衣针脚与玩家页逐字一致', () => {
  const play = read('pages/play/index.wxss'), prev = read('pages/publishkit/components/look-preview/index.wxss')
  const rules = [...play.matchAll(/^\.(look--(?:paper|stardust)[^{ ]*) *\{ --lk-tex: (.*?); \}/gm)]
  assert.equal(rules.length, 6, '纸本默认 + 四种纸 + 圣诞')
  for (const r of rules) assert.ok(prev.includes('.lpv.' + r[1] + ' { --lk-tex: ' + r[2] + '; }'), r[1] + ' 预览纹理与玩家页不一致')
  assert.match(prev, /\.lpv\.look--paper \.lp__tex, \.lpv\.look--stardust\.look-palette--xmas \.lp__tex \{ background: var\(--lk-tex\); \}/)
  assert.ok(!/radial-gradient\(rgba\(90,70,40,\.10\) 1px/.test(prev), '旧的点状纸纹已换掉')
})

test('#6 星尘:像雪一样落;往下读(scrollTop 变大)= 一阵向上的风,半秒散掉;倾斜往那边偏;近的在字前', () => {
  const fx = require('../../pages/play/utils/look-fx.js')
  const ctx = fakeCtx()
  const s = fx.create({ style: 'STARDUST', params: { density: 'NORMAL', drift: 'NORMAL' }, palette: 'DEFAULT' }, 390, 844)
  assert.ok(s.front.every((q) => q.z >= 0.8) && s.back.every((q) => q.z < 0.8), '近景(字前)z 大,远景 z 小')
  let t = 1000
  for (let i = 0; i < 120; i++) { t += 16; fx.draw(s, ctx, 390, 844, t, { top: 0, gx: 0 }); fx.drawFront(s, ctx, 390, 844, t) }
  assert.ok(s.back.every((q) => q.vy > 0), '没滚动时都在往下落')
  const near = s.front[0], far = s.back.reduce((a, q) => (q.z < a.z ? q : a))
  assert.ok(near.vy > far.vy, '近的落得快')
  for (let i = 0; i < 20; i++) { t += 16; fx.draw(s, ctx, 390, 844, t, { top: 20 * (i + 1), gx: 0 }); fx.drawFront(s, ctx, 390, 844, t) }
  assert.ok(s.wind < -100, '往下读 = 向上的风')
  assert.ok(s.back.some((q) => q.vy < 0), '被风带着往上')
  const w = s.wind
  for (let i = 0; i < 40; i++) { t += 16; fx.draw(s, ctx, 390, 844, t, { top: 400, gx: 1 }) }
  assert.ok(Math.abs(s.wind) < Math.abs(w) * 0.2, '风大约半秒散掉')
  assert.ok(s.gx > 0.9 && s.back.reduce((a, q) => a + q.vx, 0) > 0, '向右倾 = 往右偏')
  // 不给 env 照样能画(发布页预览)
  const p = fx.create({ style: 'STARDUST', params: {} }, 300, 400)
  const y0 = p.back[0].y; fx.draw(p, ctx, 300, 400, 5000); assert.notEqual(p.back[0].y, y0)
})

test('#8 末世的天:每种天气都有一片天,只占上四成;有离屏画布才画云带(画一次),没有也不报错', () => {
  const fx = require('../../pages/play/utils/look-fx.js')
  assert.deepEqual(Object.keys(fx.SKY).sort(), Object.keys(fx.CLIMATE).sort())
  assert.ok(fx.SKY_BAND <= 0.45, '正文所在的下半屏是干净的底色')
  assert.ok(fx.SKY.CLEAR.sun && fx.SKY.FOG.haze && fx.SKY.STORM.glow && fx.SKY.RAIN.cloud)
  const rects = []
  const ctx = new Proxy({}, { get: (t, k) => (k === 'fillRect' ? (x, y, w, h) => rects.push(y + h) : k in t ? t[k] : /^create(Radial|Linear)Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })
  let made = 0
  const mk = (w, h) => { made += 1; return { width: w, height: h, getContext: () => fakeCtx() } }
  for (const climate of Object.keys(fx.CLIMATE)) {
    const s = fx.create({ style: 'SURVIVAL', params: { climate, volatility: 'CALM' } }, 390, 844)
    assert.equal(s.climate, climate)
    rects.length = 0
    fx.draw(s, ctx, 390, 844, 2000, { mk })
    fx.draw(s, ctx, 390, 844, 2016, { mk })
    assert.ok(s.sky, climate + ' 画了天')
  }
  assert.equal(made, 8, '有云的四种天气(雪 / 雷暴 / 雨 / 沙尘暴)各两层云,只在第一帧画一次')
  const bare = fx.create({ style: 'SURVIVAL', params: { climate: 'RAIN' } }, 390, 844)
  assert.doesNotThrow(() => fx.draw(bare, fakeCtx(), 390, 844, 1000))
  assert.equal(bare.sky.far, null, '没有离屏画布:不画云,其余照画')
  assert.equal(read('pages/publishkit/utils/publish/look-fx.js'), read('pages/play/utils/look-fx.js'), '发布页预览用同一份')
  // 玩家页把环境传进去(滚动位置 / 倾斜 / 离屏画布)
  assert.match(read('pages/play/index.js'), /lookFx\.draw\(that\._lookFx, ctx, W, H, Date\.now\(\), that\._lookEnv\(\)\)/)
})

test('tilt-sensor:keep 才开传感器,只开一次;读数夹到 -1…1;没人 keep 后看门狗自己关', () => {
  const tilt = require('../../pages/play/utils/tilt-sensor.js')
  const timers = []
  const realST = global.setTimeout, realCT = global.clearTimeout, realNow = Date.now
  let now = 10000, started = 0, stopped = 0, cb = null
  global.wx = { startDeviceMotionListening: (o) => { started += 1; o.success() }, onDeviceMotionChange: (f) => { cb = f }, offDeviceMotionChange: () => { cb = null }, stopDeviceMotionListening: () => { stopped += 1 } }
  global.setTimeout = (f) => { timers.push(f); return timers.length }
  global.clearTimeout = () => {}
  Date.now = () => now
  try {
    tilt._reset()
    tilt.keep(); tilt.keep()
    assert.equal(started, 1)
    cb({ gamma: 50, beta: 50 })
    assert.deepEqual(tilt.read(), { gx: 1, gy: 0 })
    cb({ gamma: -12.5, beta: 37.5 })
    assert.deepEqual(tilt.read(), { gx: -0.5, gy: -0.5 })
    now += 300; timers.shift()()   // 300ms 内 keep 过:续命
    assert.equal(stopped, 0)
    now += tilt.IDLE_MS + 10; timers.shift()()
    assert.equal(stopped, 1, '超时没人要:停掉')
    assert.deepEqual(tilt.read(), { gx: 0, gy: 0 })
  } finally {
    global.setTimeout = realST; global.clearTimeout = realCT; Date.now = realNow; delete global.wx; tilt._reset()
  }
  // 只在星尘(非圣诞)/ 末世且没降低动态时要倾斜
  const m = require('../../pages/play/utils/play-look.js').methods()
  let kept = 0
  const keep = tilt.keep
  tilt.keep = () => { kept += 1; return { gx: 0.3, gy: 0 } }
  try {
    const page = Object.assign({ data: { reducedMotion: false }, _storyTop: 120 }, m)
    page._look = { style: 'STARDUST', palette: 'DEFAULT', params: {} }
    const env = page._lookEnv()
    assert.equal(env.top, 120); assert.equal(env.gx, 0.3); assert.equal(typeof env.mk, 'function')
    page._look = { style: 'STARDUST', palette: 'XMAS', params: {} }; page._lookEnv()
    page._look = { style: 'PAPER', params: {} }; page._lookEnv()
    page.data.reducedMotion = true; page._look = { style: 'SURVIVAL', params: {} }; page._lookEnv()
    assert.equal(kept, 1, '圣诞 / 纸本 / 降低动态都不开传感器')
  } finally { tilt.keep = keep }
})

test('#10 星尘景深:滚动原样转给 onChapterScroll;只给亮着的段上景深;关掉 / 换章清掉行内样式', () => {
  const clock = { t: 1000 }
  const d = loadWxs('pages/play/utils/wxs/story-depth.wxs', clock)
  const mid = d.depthAt(422, 844), low = d.depthAt(800, 844), top = d.depthAt(40, 844)
  assert.equal(mid.o, 1); assert.equal(mid.dy, 0); assert.equal(mid.s, 1)
  assert.ok(low.o < 0.2 && low.dy > 30 && low.s < 0.92, '屏幕下部:远、小、淡')
  assert.ok(top.o < 0.2 && top.dy < 0, '读过去的退远淡出')
  const line = (y, on) => ({ y, on, style: {}, hasClass: (c) => c === 'is-in' && on, setStyle(s) { Object.assign(this.style, s) }, getBoundingClientRect() { return { top: this.y - 20, height: 40 } } })
  const lines = [line(422, true), line(800, true), line(500, false)]
  const calls = [], state = {}
  const ins = { getState: () => state, selectAllComponents: (sel) => { assert.equal(sel, '.chfull__para'); return lines }, callMethod: (m, a) => calls.push([m, a]) }
  const ev = (on) => ({ detail: { scrollTop: 300, scrollHeight: 4000 }, currentTarget: { dataset: { depth: on } }, instance: { getBoundingClientRect: () => ({ top: 0, height: 844 }) } })
  d.scroll(ev(false), ins)
  assert.equal(calls[0][0], 'onChapterScroll')
  assert.equal(calls[0][1].detail.scrollTop, 300)
  assert.deepEqual(lines[0].style, {}, '景深关着:只转发')
  d.scroll(ev(true), ins)
  assert.equal(calls.length, 2)
  assert.match(lines[0].style.transform, /translate3d\(0,0\.0px,0\) scale\(1\.000\)/)
  assert.ok(Number(lines[1].style.opacity) < 0.2)
  assert.deepEqual(lines[2].style, {}, '还没显形的段不碰')
  d.reset('', '9:3', ins)
  assert.ok(lines.every((l) => !l.style.transform && !l.style.opacity), '关掉:行内样式清干净')
  const src = read('pages/play/utils/wxs/story-depth.wxs')
  assert.ok(!/@keyframes|height|width/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/r\.height|box\.height|\.height\b/g, '')), '只写 transform / opacity')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /bindscroll="\{\{depth\.scroll\}\}" bindtouchend="skipReveal"[^>]*data-depth="\{\{lookDepth && !reducedMotion && !storyChat\}\}" change:dz="\{\{depth\.reset\}\}"/)
  assert.match(wxml, /<wxs src="\.\/utils\/wxs\/story-depth\.wxs" module="depth" \/>/)
})

test('#10 章节开场:背景先虚后实,挂一拍(= 阅读面等待上限)后摘掉;章节门盖着 / 降低动态 / 老主题不播;点一下即落定', () => {
  const pl = require('../../pages/play/utils/play-look.js')
  const RM = require('../../pages/play/utils/reading-motion.js')
  assert.equal(pl.CIN_HOLD_MS, RM.CAPS.waitMs)
  const realST = global.setTimeout, realCT = global.clearTimeout
  const timers = []
  global.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length }
  global.clearTimeout = () => {}
  try {
    const mk = (d) => Object.assign({ data: Object.assign({ chapterFull: true, reducedMotion: false, lookOn: true, chapterGate: { show: false } }, d), setData(p) { Object.assign(this.data, p) } }, pl.methods())
    const page = mk({})
    page._lookCinPlay(); timers.shift().f()   // nextTick 兜底
    assert.equal(page.data.lookCin, true)
    const hold = timers.shift(); assert.equal(hold.ms, pl.CIN_HOLD_MS); hold.f()
    assert.equal(page.data.lookCin, false)
    for (const d of [{ reducedMotion: true }, { lookOn: false }, { chapterGate: { show: true } }]) {
      const p = mk(d); p._lookCinPlay(); timers.shift().f(); assert.ok(!p.data.lookCin, JSON.stringify(d))
    }
    const tap = mk({ lookCin: true, readSkip: false }); tap._storyAt = 0
    tap.skipReveal()
    assert.equal(tap.data.lookCin, false, '点一下:背景即刻落定')
  } finally { global.setTimeout = realST; global.clearTimeout = realCT }
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull \.look-city, \.chfull \.look-tex, \.chfull \.fx-story__dust \{ transition: opacity var\(--cy-motion-read-transition\) ease, filter var\(--cy-motion-read-transition\) ease; \}/)
  assert.match(css, /\.play--reduced-motion \.chfull \.look-city, [^{]*\{ transition: none; \}/)
  const js = read('pages/play/index.js')
  assert.match(js, /if \(!wasOpen\) \{ this\._storyTop = 0; if \(!readOnly\) this\._lookCinPlay\(\); \}/)
  assert.match(js, /this\._storyStatusBar\(true\); this\.measureChapter\(\); this\._lookCinPlay\(\);/)
})

test('#15 碎片按外观换装:邮票 / 星图徽章 / 天气徽章 / 车票 / 圣诞;戳在翻面后落下;不加关键帧', () => {
  const pl = require('../../pages/play/utils/play-look.js')
  assert.equal(pl.stampKind(null), '')
  assert.equal(pl.stampKind({ style: 'PAPER', legacy: true }), '')
  assert.equal(pl.stampKind({ style: 'PAPER' }), 'paper')
  assert.equal(pl.stampKind({ style: 'CYBER' }), 'cyber')
  assert.equal(pl.stampKind({ style: 'STARDUST', palette: 'XMAS' }), 'xmas')
  const page = Object.assign({ data: {}, setData(p) { Object.assign(this.data, p) }, _applyMapLook() {}, _syncCityFrame() {} }, pl.methods())
  page._applyLook({ style: 'SURVIVAL', params: { climate: 'SNOW' } })
  assert.equal(page.data.lookStamp, 'survival'); assert.equal(page.data.lookWeather, 'snow')
  page._applyLook(null)
  assert.equal(page.data.lookStamp, '', '老主题:碎片原样')
  const wxml = read('pages/play/components/fragment/index.wxml'), wxss = read('pages/play/components/fragment/index.wxss')
  assert.match(wxml, /frag-card--' \+ kind/)
  assert.match(wxml, /<view wx:if="\{\{kind\}\}" class="frag-mark" aria-hidden="true"><\/view>/)
  for (const k of ['paper', 'stardust', 'xmas', 'survival', 'cyber']) assert.ok(wxss.includes('.frag-card--' + k), k)
  for (const w of ['clear', 'snow', 'storm', 'fog', 'sand']) assert.ok(wxss.includes('.frag-wx--' + w + ' .frag-mark'), w)
  assert.equal((wxss.match(/@keyframes/g) || []).length, 1, '只有原来那条 fragFly')
  assert.match(wxss, /\.frag-mask--reduced-motion \.frag-mark \{ transition: none; \}/)
  assert.match(read('pages/play/index.wxml'), /<cy-fragment [^>]*kind="\{\{lookStamp\}\}" weather="\{\{lookWeather\}\}"/)
  const js = read('pages/play/components/fragment/index.js')
  assert.match(js, /kind: \{ type: String, value: '' \}/)
})

test('#17 答对抖点波:从底部扫过整块,只点亮波带里的格子;约 1 秒;挂在题卡上、答对才播、不拦点击', () => {
  const w = require('../../pages/play/utils/dither-wave.js')
  assert.equal(w.DUR_MS, 1050)
  assert.equal(w.frame(0, 300, 200, 150, 176).length, 0, '第一帧还没扫到')
  const mid = w.frame(0.4, 300, 200, 150, 176)
  assert.ok(mid.length > 50)
  const g = w.geometry(300, 200, 150, 176)
  const R = (1 - Math.pow(0.6, 2.2)) * (g.maxR + g.bw)
  for (const c of mid) {
    const d = Math.hypot(c.x + 2.5 - 150, c.y + 2.5 - 176)
    assert.ok(d < R && d > R - g.bw, '只在波带里')
    assert.match(c.c, /^(#FFFFFF|hsl\(\d+,96%,\d+%\))$/)
  }
  assert.equal(w.frame(1, 300, 200, 150, 176).length, 0, '扫完就没了')
  const comp = read('pages/play/components/dither-wave/index.js')
  assert.match(comp, /if \(this\.data\.reducedMotion \|\| this\._gone\) return;/)
  assert.match(comp, /cv\.requestAnimationFrame\(step\)/)
  assert.ok(!/setData/.test(comp.replace(/\/\/.*$/gm, '')), '逐帧不 setData')
  assert.match(read('pages/play/components/dither-wave/index.wxss'), /pointer-events: none/)
  assert.match(read('pages/play/index.wxml'), /<cy-dither-wave play="\{\{gRight \? 1 : 0\}\}" reduced-motion="\{\{reducedMotion\}\}" \/>/)
  assert.match(read('pages/play/index.json'), /"cy-dither-wave": "\/pages\/play\/components\/dither-wave\/index"/)
})

test('#22 按压弹簧:按下压扁、松手带过冲弹回 1 后撤掉行内样式;减动效什么都不写;题卡按钮都接上', () => {
  const clock = { t: 1000 }
  const p = loadWxs('pages/play/utils/wxs/press.wxs', clock)
  const frames = [], state = {}, writes = []
  const el = { getState: () => state, setStyle: (s) => writes.push(s), requestAnimationFrame: (f) => frames.push(f) }
  const run = (n) => { for (let i = 0; i < n && frames.length; i++) { clock.t += 16; frames.shift()() } }
  p.down({ instance: el, currentTarget: { dataset: { rm: false } } })
  run(30)
  const pressed = writes[writes.length - 1]
  const sc = /scale\(([\d.]+),([\d.]+)\)/.exec(pressed.transform)
  assert.ok(Number(sc[1]) < 0.985 && Number(sc[2]) < Number(sc[1]), '按下:纵向压得比横向多')
  assert.equal(pressed['transition-property'], 'opacity')
  p.up({ instance: el, currentTarget: { dataset: { rm: false } } })
  let max = 0
  for (let i = 0; i < 200 && frames.length; i++) { clock.t += 16; frames.shift()(); const m = /scale\(([\d.]+),([\d.]+)\)/.exec((writes[writes.length - 1] || {}).transform || ''); if (m) max = Math.max(max, Number(m[2])) }
  assert.ok(max > 1.005, '松手有过冲')
  assert.equal(JSON.stringify(writes[writes.length - 1]), JSON.stringify({ transform: '', 'transition-property': '' }), '落定后撤掉行内样式')
  assert.equal(frames.length, 0)
  const before = writes.length
  p.down({ instance: el, currentTarget: { dataset: { rm: true } } })
  assert.equal(writes.length, before); assert.equal(frames.length, 0)
  const wxml = read('pages/play/index.wxml')
  const ctas = wxml.match(/<view class="gp2__cta[ "][^\n]*?data-rm="{{reducedMotion}}">|<view class="gp2__cta[ "][^\n]*hover-stay-time="80">/g)
  assert.equal(ctas.length, 6)
  for (const c of ctas) assert.match(c, /hover-class="cy-pressed" hover-stay-time="80" bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-rm="\{\{reducedMotion\}\}"/)
})

test('故事地图相机飞入:先框全景,地图铺好后停一拍,平移到下一站并拉近一级;不倾斜不旋转', () => {
  const f = require('../../pages/play/utils/map-flyin.js')
  assert.equal(f.flyInPlan({ reducedMotion: true, next: { lat: 31, lng: 121 } }), null)
  assert.equal(f.flyInPlan({ following: true, next: { lat: 31, lng: 121 } }), null)
  assert.equal(f.flyInPlan({ next: { lat: 0, lng: 0 } }), null)
  assert.deepEqual(f.flyInPlan({ next: { lat: '31.2', lng: '121.4' } }), { lat: 31.2, lng: 121.4, delay: f.HOLD_MS, zoom: 1 })
  const realST = global.setTimeout, realCT = global.clearTimeout
  const timers = []
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return 1 }
  global.clearTimeout = () => {}
  try {
    const moves = []; let zooms = 0
    const map = { getMapContext: () => ({ moveToLocation: (o) => { moves.push([o.latitude, o.longitude]); o.complete() } }), zoomIn: () => { zooms += 1 } }
    const page = Object.assign({ data: { storyMap: true, reducedMotion: false, teamFollowKey: '', nextNode: { lat: 31.2, lng: 121.4 } }, selectComponent: (id) => (id === '#storyMap' ? map : null) }, require('../../pages/play/utils/play-look.js').methods())
    page._mapFlyIn()
    page.onStoryMapUpdated()
    page.onStoryMapUpdated()
    assert.equal(timers.length, 1, '只飞一次')
    assert.equal(timers[0].ms, f.HOLD_MS)
    timers[0].fn()
    assert.deepEqual(moves, [[31.2, 121.4]]); assert.equal(zooms, 1)
  } finally { global.setTimeout = realST; global.clearTimeout = realCT }
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<free-map class="story-map__map" wx:if="\{\{storyMap\}\}" id="storyMap" bindupdated="onStoryMapUpdated"/)
  assert.ok(!/skew|rotate/.test(read('pages/play/utils/map-flyin.js').replace(/\/\/.*$/gm, '')), '平面俯视')
  assert.match(read('pages/play/index.js'), /sessionToolsOpen: false \}, \(\) => this\._mapFlyIn\(\)\);/)
})

test('纪念卡光箔跟手机倾斜:20fps 节流送进 card.wxs;拖动时不跟;减动效不跟', () => {
  const clock = { t: 1000 }
  const c = loadWxs('pages/play/components/chapter-flip/card.wxs', clock)
  const card = { style: {}, setStyle(s) { Object.assign(this.style, s) } }, foil = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const frames = [], state = {}
  const ins = { getState: () => state, selectComponent: () => card, selectAllComponents: () => [foil], requestAnimationFrame: (f) => frames.push(f), callMethod() {} }
  const inst = (rm) => ({ getDataset: () => ({ rm }) })
  c.tilt('0.50,0.00', '', ins, inst(false))
  assert.equal(frames.length, 0, '卡还没挂上不跟')
  c.arm(true, false, ins, inst(true))
  c.tilt('1.00,-1.00', '', ins, inst(false))
  assert.equal(state.mx, 1); assert.equal(state.my, 0)
  assert.ok(frames.length > 0)
  for (let i = 0; i < 400 && frames.length; i++) { clock.t += 16; frames.shift()() }
  assert.match(foil.style['background-position'], /^100\.0% 0\.0%$/)
  assert.ok(Number(/rotateX\((-?[\d.]+)deg\)/.exec(card.style.transform)[1]) > 6.5, '前后倾斜让卡片微微仰')
  state.mx = 0.5; c.tilt('0.00,0.00', '1.00,-1.00', ins, inst(true))
  assert.equal(state.mx, 0.5, '减动效不跟')
  state.drag = true; c.tilt('0.50,0.50', '', ins, inst(false))
  assert.equal(state.mx, 0.5, '拖动时手指说了算')
  const js = read('pages/play/components/chapter-flip/index.js')
  assert.match(js, /const TILT_MS = 50;/)
  assert.match(js, /this\._confettiUntil = 0;\n\s+this\._startCardTilt\(\);/)
  assert.match(js, /if \(this\.data\.reducedMotion \|\| this\._tiltT \|\| this\._gone\) return;/)
  assert.match(read('pages/play/components/chapter-flip/index.wxml'), /tilt="\{\{cardTilt\}\}" change:tilt="\{\{cardx\.tilt\}\}"/)
})
