'use strict'
// 纸本骰子屏：场景图换上以前，宠物和骰子先不露（地面和它们一起出）；图一直不来也有个头。
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const C = path.join(__dirname, '../../../pages/playrun/components'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8')
let def = null
global.Component = (d) => { def = d }
global.Behavior = (b) => b
require(path.join(C, 'run-duel/index.js'))

function mount(look) {
  const later = []
  const c = { properties: { look, pal: 'default', run: { phase: 'PLAY', canRoll: 'mid', need: { mid: 9 }, stat: { luck: 1 } }, data: {}, pet: 'peng' }, data: { ...def.data }, _timers: [], ...def.methods }
  c.setData = function (q) { Object.assign(this.data, q) }
  Object.assign(c, { _paint: () => ({ art: {}, ink: '' }), _things() {}, _show() {}, _later: (f, ms) => later.push({ f, ms }), triggerEvent() {} })
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, safeArea: { bottom: 844 } }) }
  def.methods._open.call(c)
  return { c, later }
}

test('纸本：刚打开先等地面；地面换上就一起出', () => {
  const { c } = mount('paper'); assert.equal(c.data.wait, true)
  c.onGround(); assert.equal(c.data.wait, false)
})
test('纸本：图一直不来，几秒后照样出', () => {
  const { c, later } = mount('paper'), t = later.find((x) => x.ms === 2500); assert.ok(t); t.f(); assert.equal(c.data.wait, false)
})
test('别的外观不等', () => { assert.equal(mount('cyber').c.data.wait, false) })
test('地面组件把「换上了」报给掷骰屏；等的时候宠物和骰子不露，场景图照露', () => {
  assert.match(read('run-duel/index.wxml'), /<run-ground [^>]*veiled="\{\{wait\}\}" bind:ground="onGround"/)
  assert.match(read('run-duel/index.wxml'), /class="dz look-[^"]*\{\{wait \? 'dz--wait' : ''\}\}/)
  assert.match(read('run-ground/index.js'), /onScene\(e\) \{[^\n]*triggerEvent\('ground'\)/)
  assert.match(read('run-ground/index.wxml'), /\{\{veiled \? 'rg--wait' : ''\}\}/)
  assert.match(read('run-ground/index.wxss'), /\.rg--wait \.rg__cv, \.rg--wait \.rg__say \{ opacity: 0; \}/)
  assert.match(read('run-duel/index.wxss'), /\.dz--wait \.dz__cv[^{]*\{ opacity: 0;/)
})
