'use strict'
// 第 10 条：开了掷骰的纸本，正文楷体走 playrun/core/fonts.js；没开的一个请求都不多
const test = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module'), path = require('node:path')
const X = path.join(__dirname, '../../..'), FILE = path.join(X, 'pages/play/utils/paper-font.js')
function load(async) {
  const was = Module.prototype._compile
  Module.prototype._compile = function (src, f) { return was.call(this, f === FILE && async ? 'require.async = global.__m7p;' + src : src, f) }
  global.__m7p = async; delete require.cache[FILE]; try { return require(FILE) } finally { Module.prototype._compile = was }
}
const tick = () => new Promise((r) => setImmediate(r))

test('开了掷骰的纸本：取分包里那一份，叫 loadFonts(\'paper\')', async () => {
  const asked = [], looks = [], pf = load((id) => { asked.push(id); return Promise.resolve({ loadFonts: (l) => { looks.push(l) } }) })
  assert.equal(pf.ensurePaperFont('play look--paper look-palette--blue look-dice'), true); await tick()
  assert.deepEqual(asked, ['../../playrun/core/fonts.js']); assert.deepEqual(looks, ['paper'])
  assert.equal(typeof require(path.join(path.dirname(FILE), asked[0])).loadFonts, 'function', '路径指得到')
})
test('分包取不到、老版本没有异步取：不报错，系统楷体照旧', async () => {
  const bad = []; const on = (e) => bad.push(e); process.on('unhandledRejection', on)
  assert.equal(load(() => Promise.reject(new Error('没下来'))).ensurePaperFont('look--paper look-dice'), true); await tick(); await tick()
  assert.equal(load(null).ensurePaperFont('look--paper look-dice'), false); process.off('unhandledRejection', on); assert.deepEqual(bad, [])
})
test('没开掷骰的纸本、别的外观：不取分包、不发请求，和原来一样', () => {
  const pf = load(() => assert.fail('不该取分包')), api = { loadFontFace: () => assert.fail('不该发请求') }
  for (const c of ['look--paper', 'play look--paper look-palette--blue', 'look--stardust look-dice', 'look--cyber look-dice', 'look--paper look-dicey', '', undefined]) assert.equal(pf.ensurePaperFont(c, api), false, String(c))
})
