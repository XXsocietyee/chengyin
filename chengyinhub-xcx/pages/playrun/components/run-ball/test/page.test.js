'use strict'
// 页面上的那一层：减少动态、读屏
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs')
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js')
const DIR = path.join(__dirname, '..'), xml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8')
const tag = (re) => { const m = (xml.match(/<[a-z][^>]*>/g) || []).filter((t) => re.test(t)); assert.equal(m.length, 1, String(re)); return m[0] }

/** 从开始撞到恢复完，记下气泡那层每次挪的样子 */
async function play(reduced) {
  const w = world(); try {
    const m = w.mount(DIR, { show: true, run: RUN.hp, reduced }), moves = new Set(); await w.T.go(16)
    for (let t = 0; t < 60000 && !m.of('act').length; t += 16) { await w.T.go(16); if (m.data.shake) moves.add(m.data.shake) }
    assert.deepEqual(m.of('act').map((a) => a.type), ['heal']); m.set({ run: reply(RUN.hp, m.of('act')[0].payload) }); await w.T.go(4000)
    const r = { moves: moves.size, hits: m.of('feel').filter((e) => e.name === 'hit' || e.name === 'heal').length, cues: m.of('cue').filter((e) => e.do === 'shake').length, done: m.of('done').length }
    m.detach(); assert.deepEqual(w.left(), NONE); return r
  } finally { w.end() }
}
test('减少动态：撞上不抖，也不叫页面抖，照样能撞满、恢复、收干净；平常会抖', async () => {
  const still = await play(true), usual = await play(false)
  assert.ok(still.hits >= 2); assert.deepEqual([still.moves, still.cues, still.done], [0, 0, 1])
  assert.ok(usual.moves >= 4, '同一套数得出平常在抖'); assert.equal(usual.cues, usual.hits); assert.equal(usual.done, 1)
})
test('减少动态：最外层挂 rb--reduced，按返回只淡掉、时间短', () => {
  assert.match(tag(/id="field"/), /\{\{reduced \? 'rb--reduced' : ''\}\}/); assert.match(css, /\.rb--reduced\.is-back \{ opacity: 0; transition: opacity \.2s linear; \}/)
})
test('读屏：说明在接手指的那一层，画布不念', () => {
  const field = tag(/id="field"/), cv = tag(/^<canvas/)
  assert.match(field, /catchtouchstart="onDown"/); assert.match(field, /aria-role="button"/); const say = new Function('labels', 'run', 'return ' + /aria-label="\{\{(.*?)\}\}"/.exec(field)[1])
  const w = world(); try { const m = w.mount(DIR, { show: true, run: RUN.hp }), l = m.data.labels; for (const k of ['hp', 'sta', 'all']) assert.equal(say(l, RUN[k]), l[k]); assert.match(l.all, /把 HP 和体力撞满/); assert.equal(say(l, reply(RUN.hp, { what: 'hp', seq: 0 })), '', '补好了就不再叫人撞'); m.detach() } finally { w.end() }
  assert.match(cv, /aria-hidden="true"/); assert.ok(!/aria-label|aria-role/.test(cv))
})
