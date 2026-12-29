'use strict'
// 顶栏淡影：和网页跑出来的数一样。底色、字色、深度是 2026-12-23 在 proto/run/site 里量的（四主题 × 五配色）。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), B = require(path.join(X, 'pages/play/utils/dice-bar.js')), { LOOK_COLORS } = require(path.join(X, 'pages/play/utils/look-colors.js'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const WEB = require('./web-shade.json')

test('同样的字和底，算出来的深度和网页一样', () => { for (const w of WEB) { const d = B.depth(w.ink, w.top); assert.ok(Math.abs(d.a - w.a) <= 0.0201, w.k + ' 网页 ' + w.a + ' 这里 ' + d.a) } })
test('每次加深 0.02，到 4.8 就停，最深 0.6；浅字压黑、深字压白', () => {
  const con = (d, ink, top) => B.contrast(B.lum(ink), B.lum(B.mix(top, d.to, d.a)))
  for (let i = 0; i <= 255; i += 5) for (const ink of [[242, 242, 240], [31, 28, 24]]) {
    const top = [i, i, i], d = B.depth(ink, top); assert.ok(d.a <= 0.6); assert.equal(Math.round(d.a * 100) % 2, 0); assert.deepEqual(d.to, ink[0] > 100 ? [0, 0, 0] : [255, 255, 255])
    if (d.a < 0.6) assert.ok(con(d, ink, top) >= 4.8); if (d.a > 0) assert.ok(con({ to: d.to, a: d.a - 0.02 }, ink, top) < 4.8, '早一步就够了')
  }
})
test('从 96 像素淡到 190 像素', () => assert.equal(B.gradient({ a: 0.12, to: [0, 0, 0] }), 'background-image:linear-gradient(rgba(0,0,0,0.12) 96px,rgba(0,0,0,0) 190px)'))

/** 量图用的假画布：整张图一个颜色 */
function canvas(color) { global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), createOffscreenCanvas: () => ({ getContext: () => ({ drawImage() {}, getImageData: (x, y, w, h) => ({ data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : color[i % 4])) }) }), createImage() { return { width: 780, height: 1688, set src(url) {
    // 请求发出时就排好回调，退出清掉处理器之后仍然投递已排队的那一次。
    if (url) setTimeout(color ? this.onload : this.onerror, 1)
  } } } }) } }
function page(style, palette, more) { const d = { dice: {}, chapter: {}, ...more }; return { _look: { style, palette }, data: d, put: (p) => Object.assign(d.dice, p) } }

test('小程序里二十一套外观都够清楚：纯色的底不用压，街景上面本来就有一层暗的', async () => {
  canvas([250, 250, 250])
  for (const [style, pals] of Object.entries(LOOK_COLORS)) for (const pal of Object.keys(pals)) {
    const p = page(style, pal, style === 'CYBER' ? { lookCity: 'city.jpg' } : {}), m = await B.create(p, p.put).measure(), top = style === 'CYBER' ? B.over([250, 250, 250], B.layers('', true)) : B.rgb(pals[pal].bg)
    assert.ok(m.a === 0.6 || B.contrast(B.lum(B.rgb(pals[pal].ink)), B.lum(B.mix(top, m.to, m.a))) >= 4.8, style + pal); if (style !== 'CYBER') assert.equal(m.a, 0, style + pal)
  }
})
// 街景上面本来就有一层暗的，黄昏加雾再盖亮一层，字才不够清楚
const BRIGHT = { lookCity: 'a.jpg', chapter: { atmosphereClass: 'look-time--dusk look-wx--fog' } }
test('进：第二行马上开始退，淡影量好再出来；出：第二行马上在，淡影 0.42 秒后拿走', async () => {
  canvas([250, 250, 250]); const p = page('CYBER', 'DEFAULT', BRIGHT), b = B.create(p, p.put), d = p.data.dice
  b.view('story', ''); assert.equal(d.hud, ''); b.view('duel', ''); assert.equal(d.hud, 'is-dz'); await sleep(60); assert.match(d.shade, /^opacity:1;/); assert.match(d.shade, /96px.*190px/); assert.match(d.backFx, /^--cyb-bg:rgba\(11,11,15,\.66\);$/)
  b.view('duel', 'leave'); assert.equal(d.hud, ''); assert.match(d.shade, /^opacity:0;/); await sleep(460); assert.equal(d.shade, ''); b.view('ball', ''); assert.equal(d.hud, 'is-dz'); b.free()
})
test('图取不到：不压、不报错；量到一半就出来了：不再冒出淡影', async () => {
  canvas(null); let p = page('CYBER', 'DEFAULT', BRIGHT), b = B.create(p, p.put); b.view('duel', ''); await sleep(40); assert.ok(!p.data.dice.shade)
  canvas([250, 250, 250]); p = page('CYBER', 'DEFAULT', BRIGHT); b = B.create(p, p.put); b.view('duel', ''); b.view('story', ''); await sleep(60); assert.ok(!p.data.dice.shade); b.free()
})
