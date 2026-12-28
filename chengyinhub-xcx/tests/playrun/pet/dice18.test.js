'use strict'
// node --test tests/playrun/pet/dice18.test.js。掷骰局宠物模式的几处毛病：只用合成状态、假画布和假时钟。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const XCX = path.join(__dirname, '../../..'), C = path.join(XCX, 'pages/playrun/components')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
const { theme } = require(C + '/run-ground/themes.js')
const { createScene } = require(C + '/run-ground/scene.js'), { createSheets } = require(C + '/run-pet/sheets.js'), { toScreen, view } = require(C + '/run-pet/space.js')

function scene(o) {
  let t = 0
  const ims = [], fills = [], views = []
  const blank = () => { const im = { width: 2880, height: 1524 }; ims.push(im); return im }
  const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (q, k) => (k in q ? q[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === 'fillRect' ? (...a) => fills.push(a) : () => {}), set: (q, k, v) => { q[k] = v; return true } })
  const make = (w, h) => { const x = ctx(); return { width: w, height: h, getContext: () => x } }
  const s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look: 'stardust', pal: 'default', mode: 'free', scale: 1.6, onView: (v) => views.push(v), emit() {}, load: blank, sheets: (clock) => createSheets({ clock, tier: 'stage', pet: 'peng', resolve: (p, n) => 'pet:' + n, loader: blank }), ...o })
  const x = ctx()
  return { s, fills, views, adv(ms) { for (let i = 0; i < ms; i += 16) { t += 16; ims.splice(0).forEach((im) => im.onload && im.onload()); if (s.frame()) s.paint(x) } } }
}

test('星尘宠物模式：有地、宠物踩在地上，不铺月面图；掷骰那屏和故事页不变', () => {
  const pet = theme('stardust', 'default', 'free', true)
  A.equal(pet.kind, 'space'); A.ok(pet.floor); A.equal(pet.float, 0); A.ok(pet.so > 0)
  A.equal(theme('stardust', 'default', 'duel', true).kind, 'pic')
  const plain = theme('stardust', 'default', 'free')
  A.ok(!plain.floor); A.equal(plain.float, 1); A.equal(plain.so, 0)
  const q = scene({ scene: true }), hor = view('free', 390, 844, true).hor
  q.adv(1500)
  A.ok(Math.abs(q.s.box().bottom - toScreen(view('free', 390, 844, true), q.s.at()).y) < 1, '脚没落地')
  A.ok(q.fills.some(([, y, w, h]) => y <= hor && y > hor - 844 * .1 && w === 390 && y + h >= 844), '没画地')
})

test('到站：气泡让到摆件左边，不盖住它', () => {
  const q = scene({ look: 'paper', mode: 'arrive', scene: true })
  q.adv(800)
  const say = (wall) => { q.s.wall(wall); q.s.say('到了咱俩一起敲钟。来，你先试试看！', { ms: 20000 }); q.adv(100); const v = q.views.filter((a) => a.at).at(-1); return v.at.l + Number(v.at.box.split(',')[0]) }
  A.ok(say(0) > 170)
  A.ok(say(180) <= 180 - 14)
  const src = read('pages/playrun/components/run-pet-mode/index.js')
  A.match(src, /this\.wallX = /); A.match(src, /this\.tell\('wall', /)
  A.match(read('pages/playrun/components/run-ground/index.js'), /wall\(x\) \{ this\._call\('wall', \[x\]\); \}/)
})

test('「获得」等宠物模式手上这一样演完：刨到举着、摸一件、盖章、飘字', () => {
  let def
  const was = [global.Component, global.Behavior]
  global.Component = (d) => { def = d }; global.Behavior = (b) => b
  require(C + '/run-pet-mode/index.js')
  ;[global.Component, global.Behavior] = was
  const busy = (more, data) => def.methods.busy.call({ k: { now: () => 5000 }, data: { held: null, toast: '', ...data }, ...more })
  A.equal(busy({}), false)
  A.equal(busy({ pk: {} }), true)
  A.equal(busy({}, { held: { st: '' } }), true)
  A.equal(busy({}, { toast: '拿到△' }), true)
  A.equal(busy({ seal: 4500 }), true)
  A.equal(busy({ seal: 3000 }), false)
  A.equal(busy({ k: null, pk: {} }), false)

  const dicePet = require(path.join(XCX, 'pages/play/utils/dice-pet.js'))
  let on = true
  const page = { data: { walkPill: {}, dice: { page: {}, scene: 'pet' }, chrome: { contentTop: 0 }, advancedPlay: {}, playKit: {} }, setData() {}, selectComponent: () => null }
  page._diceStage = { data: { d: {} }, selectComponent: (id) => (id === '#run-pet-mode' ? { busy: () => on, data: {} } : null) }
  const p = dicePet.create(page, (q) => Object.assign(page.data.dice, q), new Promise(() => {}))
  try {
    A.equal(page._gainBusy(), false)
    p.view({ scene: 'pet' })
    A.equal(page._gainBusy(), true)
    on = false
    A.equal(page._gainBusy(), false)
  } finally { p.free() }
})

test('只剩一颗心探头说话：整只在屏里，话框不贴屏底，停够三秒', async () => {
  const { createPet } = require(C + '/run-pet/core.js'), cue = require(C + '/q-shell/cue.js'), choice = require(C + '/q-choice/pet.js')
  async function peek(hp, H, safe) {
    let t = 0, on = 0, off = 0, bottom = 0, say = ''
    const v = {}, p = createPet({ base: () => t, W: 360, H, safe, pet: 'peng', mode: 'quiz', onView: (d) => Object.assign(v, d), emit() {} })
    p.bad(cue.bad(choice, { pet: 'peng', hp, nth: 1 }))
    for (let i = 0; i < 700; i++) {
      t += 16; p.step(); await null
      if (v.line) { on = on || t; say = v.say; if (t - on >= 1500 && !bottom) bottom = p.box().bottom } else if (on && !off) off = t
    }
    p.stop()
    return { feet: bottom, bubble: Number(/bottom:([\d.]+)px/.exec(say)[1]), ms: off - on }
  }
  for (const [H, safe] of [[640, 0], [568, 0], [844, 34]]) {
    const one = await peek(1, H, safe)
    A.ok(one.feet <= H - safe / 3, H + ' 脚 ' + one.feet)
    A.ok(one.bubble >= 45, H + ' 话框 ' + one.bubble)
    A.ok(one.ms >= 3000)
    A.ok((await peek(3, H, safe)).feet > H, '别的血量照原样')
  }
})

// 下面是起点上已经修好的，只守住不回去
test('顶栏背包和书是包里的 png（7bd7e2f46）；走完一章不出空罗盘、没有第二个「故事」字钮（3ceff3e1f、2bf2c6ee0）', () => {
  const top = read('pages/play/dice-top.wxml')
  for (const n of ['bag']) {
    A.ok(top.includes('src="/pages/play/images/dice/' + n + '.png"'))
    A.equal(read('pages/play/images/dice/' + n + '.png').slice(1, 4), 'PNG')
  }
  A.match(top, /class="fx-story__compass" style="\{\{dice\.walked \? 'visibility:hidden' : ''\}\}"/)
  A.doesNotMatch(top, />故事<\/view>/)
})

test('问话只排一行、最多三句、放得下（0b5553547）；饼干垫着一块圆底（507058cc2）', () => {
  const Q = require(C + '/run-pet-mode/asks.js')
  const list = ['前面是什么？', '转个圈', '你闻到什么？', '还有多远？', '说个别的长一点的问话试试'].map((q, i) => ({ id: 'q' + i, q }))
  for (const w of [288, 328, 358, 398]) for (const px of [14, 18.9]) {
    const rows = Q.pack(list, { w, px, rows: 1 })
    A.equal(rows.length, 1); A.ok(rows[0].length <= 3)
    A.ok(rows[0].reduce((s, q) => s + Q.wide(q, px) + Q.GAP, -Q.GAP) <= w, w + '/' + px)
  }
  const css = read('pages/playrun/components/run-pet-mode/index.wxss')
  A.match(css, /\.rm__ck \.rm__cookie\{position:absolute/)
  A.match(css, /\.rm \.rm__cookie \.rm__solid\{background:#c98a45\}/)
})
