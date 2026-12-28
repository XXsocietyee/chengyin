'use strict'
// 故事页停着没人碰：背后的星星、云半分钟内停住，手一碰接着走；离开页面不留定时器
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const src = fs.readFileSync(path.join(__dirname, '../../pages/play/utils/dice-run.js'), 'utf8')
const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
const body = src.match(/_airWake\(home\) \{([\s\S]*?)\n  \},/)[1], rest = src.match(/_airRest\(on\) \{([\s\S]*?)\n  \},/)[1], ms = Number(src.match(/AIR_REST = (\d+)/)[1])

test('碰过以后到点才停；停着时一碰马上接着走', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = { data: { dice: { on: true } }, _diceSet(p) { Object.assign(this.data.dice, p) } }
  const sky = []; page._skyRest = (on) => sky.push(on); page._airRest = new Function('on', rest)
  page._airWake = new Function('AIR_REST', `return function (home) {${body}\n}`)(ms)
  page._airWake(); t.mock.timers.tick(ms - 1); assert.ok(!page.data.dice.calm)
  page._airWake(); t.mock.timers.tick(ms - 1); assert.ok(!page.data.dice.calm, '又碰了一下，重新数')
  t.mock.timers.tick(1); assert.equal(page.data.dice.calm, true)
  page._airWake(); assert.equal(page.data.dice.calm, false); assert.deepEqual(sky, [true, false])
  page._playDisposed = true; page._airWake(); t.mock.timers.tick(ms * 2); assert.equal(page.data.dice.calm, false)
})

test('星空那一层认这个开关，护照盖着时也停；页面收掉时清掉定时器', () => {
  const tag = wxml.match(/<story-air [^>]*>/)[0]
  assert.match(tag, /dice\.calm/); assert.match(src, /scene === 'story'\) this\._airWake\(true\); else \{ clearTimeout\(this\._airT\); this\._airRest\(true\) \}/)
  assert.match(src, /clearTimeout\(this\._airT\); this\._airT = null/)
})

test('飘着的星点：停就停在这一刻，再走从这一刻接着，不跳', () => {
  const sky = require('../../pages/play/utils/story-sky.js'), was = global.wx
  global.wx = { worklet: { shared: (v) => ({ value: v }), timing: (to) => ({ to }), Easing: { linear: 1 } } }
  try {
    const page = Object.assign({ _sky: true, data: { chapterFull: true } }, sky.methods); page._skyClock = { value: 12.5 }
    page._skyRest(true); assert.equal(page._skyClock.value, 12.5)
    page._skyRest(false); assert.equal(page._skyClock.value.to, 12.5 + 1e6)
  } finally { global.wx = was }
})

test('题里、骰子里碰屏幕不叫醒背后的星空', () => {
  const page = { data: { dice: { on: true, calm: true, scene: 'quiz' } }, _airRest() { throw new Error('醒了') } }
  new Function('AIR_REST', `return function (home) {${body}\n}`)(ms).call(page)
})
