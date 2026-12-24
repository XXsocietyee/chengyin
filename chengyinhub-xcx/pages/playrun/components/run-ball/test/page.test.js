'use strict'
// 页面上的那一层：减少动态、读屏
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs')
const { world } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js')
const DIR = path.join(__dirname, '..'), xml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8')
const tag = (re) => { const m = (xml.match(/<[a-z][^>]*>/g) || []).filter((t) => re.test(t)); assert.equal(m.length, 1, String(re)); return m[0] }
test('减少动态：最外层挂 rb--reduced，按返回只淡掉、时间短；小手机只歪着，不来回', () => {
  assert.match(tag(/id="field"/), /\{\{reduced \? 'rb--reduced' : ''\}\}/); assert.match(css, /\.rb--reduced\.is-back \{ opacity: 0; transition: opacity \.2s linear; \}/); assert.match(css, /\.rb--reduced \.rb__ph \{ animation: none; transform: rotate\(14deg\); \}/)
})
test('读屏：说明在最外层，画布不念；会动的只有那只小手机', () => {
  const field = tag(/id="field"/), cv = tag(/^<canvas/), say = new Function('labels', 'run', 'return ' + /aria-label="\{\{(.*?)\}\}"/.exec(field)[1])
  const w = world(); try { const m = w.mount(DIR, { show: true, run: RUN.hp }), l = m.data.labels; for (const k of ['hp', 'sta', 'all']) assert.equal(say(l, RUN[k]), l[k]); assert.match(l.all, /HP ?和体力没了/); for (const k in l) assert.ok(/摇手机/.test(l[k]) && !/手指|点/.test(l[k].replace('1 点', '')), l[k]); assert.equal(say(l, reply(RUN.hp, { what: 'hp', seq: 0, ball: 1 })), '', '补好了就不再叫人摇'); m.detach() } finally { w.end() }
  assert.match(cv, /aria-hidden="true"/); assert.deepEqual([...css.matchAll(/@keyframes ([\w-]+)/g)].map((q) => q[1]), ['rb-ph', 'rb-arc'])
})
