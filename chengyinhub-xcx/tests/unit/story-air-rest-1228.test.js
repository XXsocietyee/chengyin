'use strict'
// 故事页停着没人碰：背后的星星、云半分钟内停住，手一碰接着走；离开页面不留定时器
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const src = fs.readFileSync(path.join(__dirname, '../../pages/play/utils/dice-run.js'), 'utf8')
const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
const body = src.match(/_airWake\(\) \{([\s\S]*?)\n  \},/)[1], ms = Number(src.match(/AIR_REST = (\d+)/)[1])

test('碰过以后到点才停；停着时一碰马上接着走', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = { data: { dice: { on: true } }, _diceSet(p) { Object.assign(this.data.dice, p) } }
  page._airWake = new Function('AIR_REST', `return function () {${body}\n}`)(ms)
  page._airWake(); t.mock.timers.tick(ms - 1); assert.ok(!page.data.dice.calm)
  page._airWake(); t.mock.timers.tick(ms - 1); assert.ok(!page.data.dice.calm, '又碰了一下，重新数')
  t.mock.timers.tick(1); assert.equal(page.data.dice.calm, true)
  page._airWake(); assert.equal(page.data.dice.calm, false)
  page._playDisposed = true; page._airWake(); t.mock.timers.tick(ms * 2); assert.equal(page.data.dice.calm, false)
})

test('星空那一层认这个开关，护照盖着时也停；页面收掉时清掉定时器', () => {
  const tag = wxml.match(/<story-air [^>]*>/)[0]
  assert.match(tag, /dice\.calm/); assert.match(tag, /dice\.scene === 'passport'/)
  assert.match(src, /clearTimeout\(this\._airT\); this\._airT = null/)
})
