'use strict'
// 总负责 12-24 定：点两下不算选中、后补的轻震、末世亮底「提示」压深，只在开了掷骰的主题里；没开的和圣诞照原样
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const R = path.join(__dirname, '../../..'), { ready } = require('../feel/phone.js'), { colors } = require(path.join(R, 'pages/playrun/components/q-kit/colors.js')), { pack } = require(path.join(R, 'pages/playrun/components/q-kit/pack.js'))
const { ground } = require(path.join(R, 'pages/playrun/components/q-dot/engine/draw.js'))
const plain = (dice) => (dice ? {} : { run: { enabled: false, judges: {} } })   // 外壳从这一局开没开认
/** 真外壳里点竹简同一句两下，隔 gap 毫秒 */
async function twice(look, dice, gap, late) {
  const P = await ready('choice', look, 16, plain(dice)); try {
    assert.equal(P.kid().data.dice, dice); const p = [195, P.kid().m.g.rows[1].y + 20], tap = async () => { P.down(p); await P.go(60); P.up(p); await P.go(gap) }
    await tap(); await tap(); await P.go(late || 3000); return P.asked()
  } finally { P.free() }
}
for (const look of ['paper', 'cyber']) test(`竹简 ${look}：没开掷骰的 3 秒内点两下照旧选中，隔久了不算；开了的点几下都只顶一下`, async () => {
  const a = await twice(look, false, 200); assert.ok(a, '没开的点两下没选中'); assert.equal(await twice(look, false, 3400, 600), undefined, '隔了 3 秒多也选中了'); assert.equal(await twice(look, true, 200), undefined, '开了的点两下就交了')
})
test('轻震：没开掷骰的走完、句号胀破不震，末世写完照旧一下；别的一样；声音两边都不变', () => {
  const play = require(path.join(R, 'pages/play/utils/play-quiz.js')), M = typeof play.methods === 'function' ? play.methods({}) : play.methods
  const run = (dice) => ['touch', 'snap', 'right', 'wrong', 'end', 'heal', 'burn', 'seam', 'next', 'drag'].map((name) => { const got = [], heard = []; M.onQuizFeel.call({ data: { dice }, _quizFeel: { play: (n) => got.push(n) }, _quizSound: { hear: (d) => heard.push(d.name) } }, { detail: { name } }); assert.deepEqual(heard, [name]); return got[0] || '' })
  assert.deepEqual(run({ on: true }), ['touch', 'snap', 'right', 'wrong', 'end', 'heal', 'burn', 'seam', 'next', 'drag'])
  const old = ['touch', 'snap', 'right', 'wrong', '', '', 'snap', 'seam', 'next', 'drag']; assert.deepEqual(run({ on: false }), old); assert.deepEqual(run(undefined), old)
})
test('末世亮底的「提示」：没开掷骰的还是原来那个色，开了的压深；真题面报给外壳的就是它', async () => {
  const S = (dice, pal) => Object.assign(pack(colors('survival', pal, dice), 'survival', 2), { plain: dice === false })
  assert.equal(ground(S(false, 'white'), 0).f, '#141819'); assert.equal(ground(S(true, 'white'), 0).f, '#0A0C0D'); for (const d of [true, false]) assert.equal(ground(S(d, 'default'), 0).f, '#141819')
  for (const dice of [false, true]) { const P = await ready('choice-dot', 'survival', 16, { ...plain(dice), pal: 'white' }); try { assert.equal(P.s.data.ink, dice ? '#0A0C0D' : '#141819') } finally { P.free() } }
})
