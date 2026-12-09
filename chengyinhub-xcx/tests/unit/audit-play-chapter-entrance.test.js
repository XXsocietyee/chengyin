'use strict'
/* AUDIT-PLAY 1.2 / 1.3 / 1.4:章首入场的三处细节(原型 intro.js:61-75,games.css:242-248)。
 *   1.2 放开后其余块一个接一个回来:160ms + min(i,8)·40ms;
 *   1.3 顶栏与返回钮在放开 450ms 后才淡入(.cin-hud);
 *   1.4 手指一碰就放开(el.addEventListener('pointerdown', release, {once: true}))。
 * 时长都乘慢放钩子 getApp().globalData.motionScale(MOTION-POP 车道)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const js = read('pages/play/index.js')
const css = read('pages/play/index.wxss')
const wxml = read('pages/play/index.wxml')

/** 从 index.js 里取出一个方法的源码,装到一个假页面上跑 */
function method(name) {
  const m = js.match(new RegExp('\\n  ' + name + '\\(([^)]*)\\) \\{\\n([\\s\\S]*?)\\n  \\},\\n'))
  assert.ok(m, name + ' 存在')
  return { args: m[1], body: m[2] }
}
function fakePage(data) {
  const motionMs = (d) => { let k = 1; try { k = Number(getApp().globalData.motionScale) } catch (e) {} return d * (k > 0 && k <= 50 ? k : 1) }
  const p = { data: Object.assign({ chapterFull: true, reducedMotion: false, chEnter: '', chShift: 0 }, data), _chEnterGen: 1 }
  p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
  ;['_clearChapterEntrance', '_enterLater', '_releaseChapterEntrance'].forEach((n) => {
    const m = method(n)
    // eslint-disable-next-line no-new-func
    p[n] = new Function('motionK', 'return function (' + m.args + ') {\n' + m.body + '\n}')(() => motionMs(1))
  })
  return p
}

test('1.4 入场居中 / 等字时一碰就放开:直接 go,1.3 秒后收尾', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const st of ['hold', 'arm', 'on']) {
    const p = fakePage({ chEnter: st, chShift: 120 })
    let late = false
    p._chEnterTimers = [setTimeout(() => { late = true }, 300)]
    assert.equal(p._releaseChapterEntrance(), true)
    assert.equal(p.data.chEnter, 'go'); assert.equal(p.data.chShift, 0)
    t.mock.timers.tick(300); assert.equal(late, false, '原来排着的下一拍被取消')
    t.mock.timers.tick(1000); assert.equal(p.data.chEnter, '')
  }
})

test('1.4 已经在升起 / 没有入场:不动,返回 false(这一下照常落定文字 / 翻页)', () => {
  for (const st of ['go', '']) {
    const p = fakePage({ chEnter: st })
    assert.equal(p._releaseChapterEntrance(), false)
    assert.equal(p.data.chEnter, st)
  }
})

test('1.4 正文面的触摸(skipReveal)先放开入场,且这一下不往前翻', () => {
  const look = read('pages/play/utils/play-look.js')
  assert.match(look, /skipReveal\(\) \{\n\s+if \(typeof this\._releaseChapterEntrance === 'function' && this\._releaseChapterEntrance\(\)\) \{ this\._tapSettledAt = Date\.now\(\); return; \}/)
})

test('慢放钩子乘到入场的每一拍上', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.getApp = () => ({ globalData: { motionScale: 10 } })
  try {
    const p = fakePage({ chEnter: 'on' })
    p._releaseChapterEntrance()
    t.mock.timers.tick(12999); assert.equal(p.data.chEnter, 'go')
    t.mock.timers.tick(1); assert.equal(p.data.chEnter, '')
  } finally { delete global.getApp }
  assert.match(js, /chEnter: 'hold', chShift: shift, chEnterMs: motionK\(\) === 1 \? '' : '--ms:' \+ motionK\(\) \+ ';'/)
})

test('1.2 其余块逐个回来:160ms + min(i,8)·40ms(模板给 --cin-i,路线清单是第 0 个)', () => {
  assert.match(css, /\.chfull\.ch-cin--go \.chfull__runfoot \{ opacity: 1; transform: none; transition: opacity calc\(0\.9s \* var\(--ms, 1\)\) cubic-bezier\(0\.2, 0\.8, 0\.2, 1\) calc\(\(0\.16s \+ var\(--cin-i, 8\) \* 0\.04s\) \* var\(--ms, 1\)\), transform calc\(1s \* var\(--ms, 1\)\) cubic-bezier\(0\.2, 0\.8, 0\.2, 1\) calc\(\(0\.16s \+ var\(--cin-i, 8\) \* 0\.04s\) \* var\(--ms, 1\)\); \}/)
  assert.match(wxml, /style="--d:\{\{item\.d\}\}s;--cin-i:\{\{index < 8 \? index : 8\}\}"/)
  assert.match(wxml, /<view class="ch-route ch-route--flow" style="--cin-i:0"/)
})

test('1.3 顶栏与返回钮放开 450ms 后才淡入 .9s;减弱动态时没有入场', () => {
  assert.match(css, /\.chfull\.ch-cin--go \.fx-story__hd \{ opacity: 1; transition: opacity calc\(0\.9s \* var\(--ms, 1\)\) calc\(0\.45s \* var\(--ms, 1\)\); \}/)
  assert.match(css, /\.rd-back\.is-cin \{ opacity: 0; transition: none; \}/)
  assert.match(css, /\.rd-back\.is-cin-go \{ opacity: 1; transition: opacity calc\(0\.9s \* var\(--ms, 1\)\) calc\(0\.45s \* var\(--ms, 1\)\), transform \.12s; \}/)
  // 减弱动态时 chEnter 根本不会被置上(_scheduleChapterEntrance 的 eligible 要求 !reducedMotion),返回钮不会藏
  assert.match(js, /const eligible = !!\(this\.data\.lookOn && !chap\.ending && !readOnly && !wasOpen && !this\.data\.reducedMotion\);/)
  assert.match(wxml, /class="rd-back cyb cyb--at \{\{lookClass\}\} \{\{chEnter \? \(chEnter === 'go' \? 'is-cin-go' : 'is-cin'\) : ''\}\}"/)
})

test('1.5 放开前的停顿按原型:章名 200ms,第一段显形后 300 + min(d,900)', () => {
  const RM = require('../../pages/play/utils/play-look.js')
  assert.equal(RM.CIN_TITLE_MS, 200)
  assert.equal(RM.cinHoldMs('stardust', 10), 1200, '星尘逐行对焦至少 900ms')
  assert.equal(RM.cinHoldMs('paper', 10), 760, '纸本 46ms/字')
  assert.equal(RM.cinHoldMs('paper', 60), 1200)
  assert.equal(RM.cinHoldMs('cyber', 10), 850, '夜城 ≈35ms/字 + 200')
  assert.equal(RM.cinHoldMs('survival', 10), 1200)
  assert.equal(RM.cinHoldMs('paper', 0), 300)
  assert.match(js, /later\(playLook\.CIN_TITLE_MS - 32, \(\) => this\.setData\(\{ chEnter: 'on' \}/)
  assert.match(js, /later\(playLook\.cinHoldMs\(this\.data\.lookSheet \? 'paper' : this\.data\.lookGlass \? 'survival' : this\.data\.lookCity \? 'cyber' : 'stardust', firstChars\)/)
})
