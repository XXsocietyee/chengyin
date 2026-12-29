'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { page, style } = require('../m7-i/render.js')
const sky = require('../../../pages/play/utils/story-sky.js').methods

function render(extra = {}) {
  return page({ chapterFull: true, chapter: {}, chapterParas: [], chapterGate: {}, chrome: {}, quiz: {}, playKit: {},
    dice: { on: true, ready: true, scene: 'story', h: 844, edge: { top: 144, bottom: 149 } },
    sky: true, lookOn: true, lookWorld: true, worldBg: 'sky.jpg', ...extra }, 'chfull')
}

test('两条窄边沿用下层的图、纸纹翻面、缩放和天光，触摸穿透', () => {
  const html = render({ worldFit: 'background-size:110% 110%;' })
  assert.doesNotMatch(html, /--read-mask/)
  assert.equal(html.split('background-image:url(sky.jpg);background-size:110% 110%').length - 1, 3)
  assert.equal(html.split('class="look-tint"').length - 1, 3)
  assert.equal(html.split('class="read-band ').length - 1, 2)
  assert.match(html, /top:-144px;height:844px/)
  assert.match(html, /top:-810px;height:844px/)
  assert.equal(render({ lookSheet: true }).split('pw-sheet__t--flip').length - 1, 3)
  assert.equal(render({ lookWorld: false, lookCity: 'city.jpg' }).split('src="city.jpg"').length - 1, 3)
  assert.match(style(), /\.read-band \{[^}]*height: 34px;[^}]*overflow: hidden;[^}]*pointer-events: none;/)
  for (const extra of [{ sky: false }, { carol: true }, { chapterFull: false }, { dice: { on: false } }])
    assert.doesNotMatch(render(extra), /read-band/)
})

test('三层同一位移，退页后迟到的编号也释放，减动不绑', t => {
  const old = global.wx
  global.wx = { worklet: { shared: value => ({ value }) } }
  t.after(() => { global.wx = old })
  for (const [id, dataset] of [['pw-sheet', { loop: 1, tx: -4, ty: -4 }], ['pw-bg', { tx: -28, ty: -22 }], ['pw-city', { k: .08, tx: -22, ty: -18 }]]) {
    const styles = {}, cleared = [], late = []
    const q = { select() { return q }, fields() {}, boundingClientRect() {},
      exec(fn) { fn([{ height: 844 }, ...['pw-bg', 'pw-city', 'pw-cityv', 'pw-sheet', 'pw-glass'].map(k => k === id ? { height: 2532, dataset } : null)]) } }
    const p = { ...sky, _sky: true, data: { chapterFull: true, dice: { on: true }, reducedMotion: true },
      createSelectorQuery: () => q, applyAnimatedStyle(s, f, o, cb) { styles[s] = f; late.push(() => cb({ styleId: s + '-id' })) },
      clearAnimatedStyle(s, ids) { cleared.push([s, ...ids]) } }
    p._skyBind()
    assert.deepEqual(styles, {})
    Object.assign(p.data, { reducedMotion: false, sky: true, lookWorld: true, lookSheet: id === 'pw-sheet' })
    // 量框回来前底图已经撤走，旧框不能给不存在的窄条图层挂 worklet。
    p._skyBind()
    assert.deepEqual(Object.keys(styles), ['#' + id])
    late.shift()()
    p._skyReset()
    cleared.length = 0
    if (id === 'pw-city') p.data.lookCity = 'city.jpg'
    else p.data.worldBg = 'sky.jpg'
    p._skyBind()
    assert.equal(late.length, 3)
    for (const y of [0, 55, 1699]) {
      p._skyTop.value = y; p._skyGx.value = .31; p._skyGy.value = -.28
      for (const side of ['top', 'bottom']) assert.deepEqual(styles['#edge-' + side + '-' + id](), styles['#' + id]())
    }
    late[0]()
    p._playLeft = true
    p._skyOff()
    late.slice(1).forEach(cb => cb())
    assert.deepEqual(cleared.sort(), Object.keys(styles).map(s => [s, s + '-id']).sort())
  }
})

test('动态天空按原图尺寸跟同一时钟，裁掉粒子副本；换图与离开不重绑', () => {
  const { planes } = require('../../../pages/playrun/story/read-bands.js')
  const { build } = require('../../../pages/playrun/components/story-air/model.js')
  const size = { W: 390, H: 844 }
  for (const air of [
    { ...size, k: 'sky', bg: 'sky.jpg', far: { u: 'cloud.png', h: 397, y: 0 }, flash: { w: 440, u: 'flash.png' } },
    { ...size, k: 'star', tone: 'black', neb: { u: 'neb.png', w: 500, h: 990 }, stars: ['a', 'b'] },
    { ...size, k: 'paper' }
  ]) {
    const { list, sheen } = planes(air)
    const original = build(air).list
    assert.deepEqual(list, original.filter(x => ['bg', 'far', 'neb'].includes(x.k)))
    assert.equal(!!sheen, air.k === 'paper')
    const html = render({ dice: { on: true, ready: true, scene: 'story', h: 844, edge: { top: 144 }, air }, readAir: { list, sheen }, tilt: '0.3,-0.2' })
    for (const { k } of list) for (const side of ['top', 'bottom']) assert.ok(html.includes('id="band-' + side + '-' + k + '"'))
    if (sheen) assert.ok(html.includes(sheen.a))
  }
})

test('窄条只读原来的云钟。换天和退出时先断回调，迟到编号用原选择器归还', t => {
  const { bands } = require('../../../pages/playrun/story/read-bands.js')
  const shared = require('../../../pages/playrun/components/story-air/sky.js')
  const old = global.wx
  global.wx = { worklet: { shared: value => ({ value }) } }
  t.after(() => { shared.resetForTest(); global.wx = old })
  const air = { k: 'sky', W: 390, H: 844, bg: 'sky.jpg', near: { u: 'near.jpg', y: 14, h: 488 } }
  const pending = [], bound = [], cleared = []
  const p = { _sky: true, data: { dice: { on: true } },
    setData(data, done) { pending.push(done) },
    applyAnimatedStyle(s, f, o, cb) { bound.push({ s, f, cb }) },
    clearAnimatedStyle(s, ids) { cleared.push([s, ...ids]) } }
  const b = bands(p)
  b.set(air); b.set(null); pending.splice(0).forEach(cb => cb())
  assert.equal(bound.length, 0)
  b.set(air); pending.shift()()
  assert.equal(bound.length, 2)
  const { clock, rest } = shared.ensure()
  for (const value of [0, .596, 91.34]) {
    clock.value = value
    for (const { f } of bound) assert.deepEqual(f(), shared.updaterFor(air, 'near', clock, rest)())
  }
  bound[0].cb({ styleId: 5 })
  b.set(air)
  b.free()
  pending.shift()()
  bound[1].cb({ styleId: 6 })
  assert.equal(bound.length, 2)
  assert.deepEqual(cleared.filter(x => x.length > 1), [['#band-top-near', 5], ['#band-bottom-near', 6]])
  assert.doesNotThrow(() => b.free())
})
