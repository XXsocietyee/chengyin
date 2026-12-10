'use strict'
/* 2026-12-10 业主「纸本要有翻页的感觉,天气和星空可以渐隐渐现」(pages/play/components/look-transition):
 *   纸本 PAGE:纸页 0.3s 落下盖住 → 换内容 → 从右缘掀起、绕左侧书脊翻到 -180° 0.7s,背面同纸纹,阴影从右往左扫过新页;
 *   星尘 / 末世默认 FADE:世界层和内容 0.45s 一起隐去、0.6s 回来;城市不变(SURGE);
 *   减弱动态:短淡入淡出(rm);时长乘慢放钩子 motionScale。只动 transform / opacity。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const look = require('../../pages/play/utils/theme-look.js')

function loadComponent() {
  let def = null
  global.Component = (d) => { def = d }
  delete require.cache[require.resolve('../../pages/play/components/look-transition/index.js')]
  require('../../pages/play/components/look-transition/index.js')
  delete global.Component
  return def
}
function inst(props) {
  const def = loadComponent()
  const c = { properties: Object.assign({ kind: 'IRIS', reducedMotion: false, tex: '' }, props), data: Object.assign({}, def.data), log: [] }
  Object.assign(c, def.methods)
  c.setData = function (p) { Object.assign(this.data, p); if (p.phase !== undefined) this.log.push(p.phase) }
  return c
}

test('默认转场:星尘、末世改为渐隐;纸本翻页、城市电流不变', () => {
  assert.equal(look.resolveTransition({ style: 'STARDUST' }), 'FADE')
  assert.equal(look.resolveTransition({ style: 'SURVIVAL' }), 'FADE')
  assert.equal(look.resolveTransition({ style: 'PAPER' }), 'PAGE')
  assert.equal(look.resolveTransition({ style: 'CYBER' }), 'SURGE')
  assert.equal(look.resolveTransition({ style: 'STARDUST', transition: 'IRIS' }), 'IRIS', '作者显式选的转场照旧')
  // 业主「翻页像关电视,能不能是星空」:星尘不走翻页 / 百叶(会挤成一条线),落到星空渐隐;别的外观照旧
  assert.equal(look.resolveTransition({ style: 'STARDUST', transition: 'PAGE' }), 'FADE')
  assert.equal(look.resolveTransition({ style: 'STARDUST', transition: 'SHUTTER' }), 'FADE')
  assert.equal(look.resolveTransition({ style: 'PAPER', transition: 'SHUTTER' }), 'SHUTTER')
})

test('翻页:0.3s 盖住时换内容,再 0.7s 翻走', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = inst({ kind: 'PAGE' })
  let swapped = 0
  c.run(() => { swapped++ })
  assert.equal(c.data.k, 'page'); assert.deepEqual(c.log, ['is-pre'])
  t.mock.timers.tick(40); assert.deepEqual(c.log, ['is-pre', 'is-in'])
  t.mock.timers.tick(299); assert.equal(swapped, 0)
  t.mock.timers.tick(1); assert.equal(swapped, 1); assert.equal(c.data.phase, 'is-out')
  t.mock.timers.tick(699); assert.equal(c.data.phase, 'is-out')
  t.mock.timers.tick(1); assert.equal(c.data.phase, '')
})

test('渐隐:0.45s 隐去时换内容,0.6s 回来', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = inst({ kind: 'FADE' })
  let swapped = 0
  c.run(() => { swapped++ })
  t.mock.timers.tick(40 + 449); assert.equal(swapped, 0)
  t.mock.timers.tick(1); assert.equal(swapped, 1)
  t.mock.timers.tick(600); assert.equal(c.data.phase, '')
})

test('减弱动态:不翻不飞,短淡入淡出(rm),内容照样在盖住时换', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = inst({ kind: 'PAGE', reducedMotion: true })
  let swapped = 0
  c.run(() => { swapped++ })
  assert.equal(c.data.k, 'rm')
  t.mock.timers.tick(240); assert.equal(swapped, 1)
  t.mock.timers.tick(240); assert.equal(c.data.phase, '')
})

test('城市等其它转场时长不变(盖上 560 / 揭开 660)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = inst({ kind: 'SURGE' })
  let swapped = 0
  c.run(() => { swapped++ })
  t.mock.timers.tick(599); assert.equal(swapped, 0)
  t.mock.timers.tick(1); assert.equal(swapped, 1)
  t.mock.timers.tick(660); assert.equal(c.data.phase, '')
})

test('慢放钩子:计时与 CSS(--ms)同乘', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.getApp = () => ({ globalData: { motionScale: 10 } })
  try {
    const c = inst({ kind: 'PAGE' })
    let swapped = 0
    c.run(() => { swapped++ })
    assert.equal(c.data.ms, '--ms:10;')
    t.mock.timers.tick(3399); assert.equal(swapped, 0)
    t.mock.timers.tick(1); assert.equal(swapped, 1)
  } finally { delete global.getApp }
})

test('样式:翻页绕左书脊 -180°、背面可见、纸纹、阴影扫过;渐隐 0.45 / 0.6;只动 transform / opacity', () => {
  const css = read('pages/play/components/look-transition/index.wxss')
  assert.match(css, /\.lt__book \{ position: absolute; left: 0; top: 0; right: 0; bottom: 0; perspective: 1200px; perspective-origin: 50% 50%; \}/, '透视父层,消失点在屏幕中央:翻到侧面不会成一条线')
  assert.match(css, /\.lt__sheet \{[^}]*transform-origin: 0 50%; transform: rotateY\(-40deg\); opacity: 0; backface-visibility: visible;/)
  assert.match(css, /\.lt--page\.is-in \.lt__sheet \{ transform: rotateY\(0deg\); opacity: 1; transition: transform calc\(300ms \* var\(--ms, 1\)\) var\(--cy-ease-out\)/)
  assert.match(css, /\.lt--page\.is-out \.lt__sheet \{ transform: rotateY\(-180deg\); opacity: 1; transition: transform calc\(700ms \* var\(--ms, 1\)\) var\(--cy-ease-standard\); \}/)
  assert.match(css, /\.lt--page\.is-out \.lt__shade \{ transform: translateX\(-100%\); opacity: 1;/)
  assert.match(css, /\.lt--fade\.is-in \.lt__panel \{ transition-duration: calc\(450ms \* var\(--ms, 1\)\);/)
  assert.match(css, /\.lt--fade\.is-out \.lt__panel \{ transition-duration: calc\(600ms \* var\(--ms, 1\)\);/)
  const block = css.slice(css.indexOf('/* 翻页'), css.indexOf('/* 擦除'))
  assert.doesNotMatch(block, /rotateY\(90deg\)/, '不再有把整屏转到侧面的那一帧')
  assert.doesNotMatch(block, /transition:[^;]*(width|height|left|top|margin|padding|all)\b/)
  const wxml = read('pages/play/components/look-transition/index.wxml')
  assert.match(wxml, /<view class="lt__book" wx:if="\{\{k=='page'\}\}"><view class="lt__sheet" style="\{\{tex \? 'background-image:url\(' \+ tex \+ '\)' : ''\}\}"><\/view><\/view>/)
  assert.match(wxml, /<view class="lt__shade" wx:if="\{\{k=='page'\}\}"><\/view>/)
  assert.match(read('pages/play/index.wxml'), /<cy-look-transition id="lookTx" kind="\{\{lookTransition\}\}" reduced-motion="\{\{reducedMotion\}\}" tex="\{\{lookSheet \? worldBg : ''\}\}" \/>/)
})

/* 2026-12-10 lead DevTools 复核「看不到」:转场只挂在章门收起 / 开玩法上,换章那一下(章末 → 路段 → 章门 → 正文)没走。
 * 这里钉住每个玩家看得见的换屏都先盖住旧屏、再换内容、再揭开(原型 leaveChapter → showRoute 的顺序);
 * 与章末溶解(#272)的约定:溶解放完后进来的那个 swap 就是这里的 _withLookTransition(溶解 → 外观转场 → 路段)。 */
test('换章:本章先留在屏上,外观转场盖住后再换章、起路段 / 章门(三个入口)', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /const swapTo = chapterChanged && !this\._chapterReadCursor && String\(activeChapter\.id\) !== String\(this\.data\.chapter\.id\) \? activeChapter : null;/)
  assert.match(js, /chapter: swapTo \? this\.data\.chapter : activeChapter,/)
  assert.match(js, /if \(swapTo\) this\._withLookTransition\(\(\) => this\.setData\(\{ chapter: swapTo \}, \(\) => this\.openChapterFull\(\)\)\); else if \(chapterChanged\) this\.openChapterFull\(\);/)
  assert.match(js, /this\._withLookTransition\(\(\) => this\.setData\(\{ chapter: next \}, \(\) => this\.openChapterFull\(\)\)\);/)
  assert.match(js, /this\._withLookTransition\(\(\) => this\.setData\(\{ chapter: this\.buildChapter\(\{ chapters: \[chapter\] \}, this\.data\.nodes\), chapterGameAnchor: '' \}, \(\) => \{/)
  assert.match(js, /this\._withLookTransition\(\(\) => this\.startGame\(node\)\);/, '正文 → 玩法(原有)')
  assert.match(js, /this\._withLookTransition\(\(\) => this\.setData\(\{ 'chapterGate\.show': false \}/, '章门 → 正文(原有)')
})

test('路线卡 → 章门:走一次外观转场,转场里只起一次章门(不递归)', () => {
  const fly = require('../../pages/play/utils/play-fly.js')
  const m = typeof fly.methods === 'function' ? fly.methods() : fly.methods
  const page = Object.assign({ data: { chRide: false, chapterGate: { show: false }, chapter: { id: 'c2' } }, gates: 0, tx: 0 }, m)
  page.setData = function (p, cb) { Object.assign(this.data, p); if (cb) cb() }
  page.showChapterGate = function () { this.gates++; this.data.chapterGate = { show: true } }
  page._noteChapterShown = () => {}
  page._withLookTransition = function (swap) { this.tx++; swap() }
  page._revealChapterAfterLeg()
  assert.equal(page.tx, 1)
  assert.equal(page.gates, 1)
})

test('拍帧:chEnd = 读到 → 换章;frames 模式找不到 STATE_STEPS 时退到 PROTO_STEPS;点名就认', () => {
  const h = require('../../scripts/_shot_states.js')
  assert.deepEqual(h.PROTO_STEPS.chEnd.slice(-1), ['toNextChapter'])
  const src = read('scripts/_shot_states.js')
  assert.match(src, /frameSteps\(STATE_STEPS\[state\] \|\| PROTO_STEPS\[state\]\)/)
  assert.ok(h.plan({ MODE: 'frames', STATES: 'chEnd,gate' }).some((f) => /-chEnd\/f000$/.test(f)))
})
