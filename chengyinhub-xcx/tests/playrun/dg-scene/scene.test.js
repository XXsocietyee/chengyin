'use strict'
// 宠物模式站在场景图上：脚下不全黑，往前走用镜头压近，不再让地往后退。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const XCX = path.join(__dirname, '../../..'), C = path.join(XCX, 'pages/playrun/components'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white']
const S = require(path.join(C, 'scene-pic/scene.js'))
const { createEnv } = require(path.join(XCX, 'tests/playrun/pet/lib/host.js')), { theme } = require(path.join(C, 'run-ground/themes.js')), RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'peng' }
const leg = (m, o) => ({ play: 'strike', stop: 3, thing: 'clock', part: 'hand', carry: 'card', m, m0: 300, got: true, ...o }), at = (m, o) => ({ leg: leg(m, o), anchor: 1, seed: 5, art: { base: 'x' } })
function open(p) {
  const e = createEnv({ root: XCX }), i = e.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'survival', pal: 'default', run: RUN, data: at(300), ...p }), said = [], tell = i.self.tell
  i.self.tell = function (m, ...a) { if (/^(road|gaze|to)$/.test(m)) said.push([m, ...a]); return tell.call(this, m, ...a) }
  return { e, i, s: i.self, said, ground: () => i.self.selectComponent('#pet').data, ok: () => assert.deepEqual(e.errors.map(String), []), of: (m) => said.filter((q) => q[0] === m) }
}
test('四套五色：脚下都看得见地和影子，没有一色是全黑的', async () => {
  for (const look of LOOKS) for (const pal of PALS) {
    const x = open({ look, pal }); await x.e.clock.wait(1500); const g = x.ground(), T = theme(look, g.pal, g.mode, g.scene); x.ok()
    if (look === 'stardust') { assert.equal(T.kind, 'space', '星尘的宠物模式是星空，不铺月面图'); assert.equal(g.pic, false); assert.match(x.s.data.vars, /^background:rgb\(4,5,11\)/); continue }
    assert.equal(T.kind, 'pic', look + ' ' + pal); assert.equal(g.pic, true, look + ' ' + pal); assert.equal(g.pal, pal, '借了别的颜色的图'); assert.equal(g.dim, 0.2); assert.ok(T.so > 0.2, '没有影子'); assert.ok(!T.float, '飘着')
    const back = x.s.data.vars.match(/^background:([^;]+)/)[1]; assert.equal(back, 'rgb(' + S.tones(look, pal).top.join() + ')', '图露出来以前的底色')
  }
})
for (const reduced of [false, true]) test('往前走：镜头一点点压近，不退地' + (reduced ? '；减弱动态直接到位' : '；走几步再回来，停下以后一动不动'), async () => {
  const x = open({ reduced }); await x.e.clock.wait(4000); assert.deepEqual(x.of('gaze').map((q) => q[1].dz), [0]); assert.equal(x.of('road').length, 0); let last = 0
  for (const m of [240, 180, 120, 60, 0]) { x.i.props({ data: at(m, { arrived: !m }) }); await x.e.clock.wait(5000); const z = x.of('gaze').at(-1)[1].dz; assert.ok(z > last && z <= 1.2, m + ' 米 ' + z); last = z }
  const all = x.of('gaze').map((q) => q[1].dz); all.reduce((a, b) => { assert.ok(b >= a, '往回退了'); if (!reduced) assert.ok(b - a < 0.05, '跳了 ' + (b - a)); return b }); assert.equal(last, 1.2); assert.equal(x.of('road').length, 0); if (!reduced) assert.ok(x.of('to').some((q) => q[1].near < 0.9), '没走')
  const n = x.of('gaze').length; await x.e.clock.wait(3000); assert.equal(x.of('gaze').length, n); x.ok()
})
test('中途换主题、换颜色：只换那一张图，不退地', async () => {
  const x = open({ look: 'paper' }); await x.e.clock.wait(3000); x.i.props({ data: at(200) }); await x.e.clock.wait(3000); const z = x.of('gaze').at(-1)[1].dz; assert.ok(z > 0)
  x.i.props({ look: 'cyber', pal: 'red' }); await x.e.clock.wait(500); assert.equal(x.ground().pal, 'red'); x.i.props({ data: at(50) }); await x.e.clock.wait(3000); assert.ok(x.of('gaze').at(-1)[1].dz > z); assert.equal(x.of('road').length, 0); x.ok()
})
/* ---------- 换镜头 ---------- */
const { view } = require(path.join(C, 'run-pet/space.js')), { createScene } = require(path.join(C, 'run-ground/scene.js')), SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [390, 867], [430, 932]]
test('镜头换挡：六种尺寸，图的地平线和宠物的每一刻都在一起，一格不跳，半秒走完', () => {
  const css = require('node:fs').readFileSync(path.join(C, 'scene-pic/index.wxss'), 'utf8'), [, sec, ease] = /\.sp__cam \{[^}]*transition: transform ([\d.]+)s var\((--[\w-]+)\)/.exec(css), b = new RegExp(ease + ':\\s*cubic-bezier\\(([^)]*)\\)').exec(require('node:fs').readFileSync(path.join(C, '../../../style/tokens.wxss'), 'utf8'))[1], [x1, y1, x2, y2] = b.split(',').map(Number), at = (p, q, s) => 3 * (1 - s) ** 2 * s * p + 3 * (1 - s) * s * s * q + s ** 3
  const curve = (u) => { let a = 0, z = 1; for (let i = 0; i < 40; i++) { const m = (a + z) / 2; if (at(x1, x2, m) < u) a = m; else z = m } return at(y1, y2, a) }
  const cv = () => { const c = { width: 1, height: 1 }, x = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient/.test(k) ? () => ({ addColorStop() {} }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: (o, k, v) => { o[k] = v; return true } }); c.getContext = () => x; return c }
  const real = Date.now; let now = 1e6; Date.now = () => now
  try {
    for (const [W, H] of SIZES) for (const [a, z] of [['free', 'arrive'], ['arrive', 'free'], ['arrive', 'play:3.4'], ['free', 'play:3.4']]) {
      const s = createScene({ W, H, pet: 'peng', look: 'survival', pal: 'red', mode: a, scene: true, scale: 1, make: cv, load: () => null, sheets: null, onView() {}, emit() {} }), h0 = view(a, W, H, true).hor, h1 = view(z, W, H, true).hor, seen = []; for (let i = 0; i < 20; i++) { now += 16; s.frame() }
      assert.equal(s.view.hor, h0); s.setMode(z); let last = h0
      for (let t = 16; t <= 700; t += 16) { now += 16; s.frame(); const pet = s.view.hor, pic = h0 + (h1 - h0) * curve(Math.min(1, t / 1000 / +sec)); assert.ok(Math.abs(pet - pic) < 0.4, `${W}×${H} ${a}→${z} ${t} 毫秒 差 ${(pet - pic).toFixed(2)}`); assert.ok(Math.abs(pet - last) < Math.max(4.5, Math.abs(h1 - h0) * 0.1), '跳了 ' + (pet - last)); last = pet; seen.push(pet) }
      assert.equal(last, h1); s.stop()
    }
  } finally { Date.now = real }
})
test('320×568 到站：图整块挪，不换图、不重摆', async () => {
  const e = createEnv({ root: XCX, size: { w: 320, h: 568 } }), i = e.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'cyber', pal: 'red', run: RUN, data: at(120) }); await e.clock.wait(3000)
  const pic = () => i.self.selectComponent('#pet').selectComponent('#scene'), was = { ...pic().data }; assert.equal(was.cam, ''); i.props({ data: at(0, { arrived: true }) }); await e.clock.wait(1000); const d = pic().data, h0 = view('free', 320, 568).hor, h1 = view('arrive', 320, 568).hor
  assert.match(d.cam, new RegExp(`translateY\\(${Math.round((h1 - h0) * 100) / 100}px\\) scale\\([\\d.]+\\)`)); assert.equal(d.box, was.box); assert.equal(d.small, was.small); assert.deepEqual(d.list, was.list); assert.deepEqual(e.errors.map(String), [])
})
