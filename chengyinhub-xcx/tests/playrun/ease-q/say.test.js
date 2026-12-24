'use strict'
// 读屏：剧情接上结局要把那段念出来，分类全对要说一句（原来一个停在「在等结果」，一个什么也不说）
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..')
function load(name) {
  let def; const was = [global.Component, global.Behavior]
  global.Component = (d) => { def = d }; global.Behavior = (d) => d
  const file = path.join(X, 'pages/playrun/components', name, 'index.js'); delete require.cache[file]; require(file)
  ;[global.Component, global.Behavior] = was
  return def.methods
}
const fake = (more) => Object.assign({ data: { live: '在等结果' }, sent: [], setData(p) { Object.assign(this.data, p) }, triggerEvent(n, d) { this.sent.push([n, d]) }, kick() {} }, more)

test('剧情：接上结局以后不停在「在等结果」，有结局字就念它', () => {
  const m = load('q-story')
  const canvas = fake({ m: { end() {} } }); m.end.call(canvas, { body: '天亮了。', seq: 2 })
  assert.equal(canvas.data.live, '天亮了。')
  const plain = fake({ m: null, path: [{}] }); m.end.call(plain, { text: '天亮了。', seq: 2 })
  assert.equal(plain.data.live, '天亮了。'); assert.equal(plain.sent[0][0], 'settle')
  const bare = fake({ m: { end() {} } }); m.end.call(bare, { seq: 2 }); assert.equal(bare.data.live, '选好了')
})

test('分类：全对说一句，逐项判的中间几步不说', () => {
  const m = load('q-sorting')
  const at = () => fake({ data: { live: '第a条，第x条' }, _in: true, _e: {}, _box: () => ({}) })
  const mid = at(); m._settle.call(mid, { seq: 1, final: false }); assert.equal(mid.data.live, '第a条，第x条')
  const end = at(); m._settle.call(end, { seq: 2, final: true, image: Promise.resolve(''), at: null }); assert.equal(end.data.live, '全部分对了')
})

// 对比：两处压深过的字色，对量到的最不利底色要过 4.5（原来 4.13、4.41）
const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
const ratio = (fg, bg) => (lum(bg) + 0.05) / (lum(hex(fg)) + 0.05)

test('对比：末世亮底橙上的小字、纸本蓝下一站卡的按钮字', () => {
  const read = (f) => require('node:fs').readFileSync(path.join(X, 'pages/playrun/components', f), 'utf8')
  const dot = /b: S\.hot, f: S\.lt \? '(#\w{6})'/.exec(read('q-dot/engine/draw.js'))[1]
  assert.ok(ratio(dot, [217, 72, 15]) >= 4.5)
  const nk = require(path.join(X, 'pages/playrun/components/story-next/look.js')).tint('paper', 'blue').nk
  assert.ok(ratio(nk, [159, 128, 86]) >= 4.5, nk)
})
