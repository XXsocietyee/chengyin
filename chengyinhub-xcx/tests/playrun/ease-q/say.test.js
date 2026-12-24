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
