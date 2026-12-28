'use strict'
// 聊天分组、故事页底下只淡一小条、星尘宠物模式不铺月面、聊天时地上不画。node --test tests/playrun/w100/chat/chat.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../../..'), read = (f) => fs.readFileSync(path.join(X, 'pages', f), 'utf8'), C = 'playrun/components/'
const { theme } = require(path.join(X, 'pages', C, 'run-ground/themes.js'))

test('聊天：圆角 20，连着说隔 4、换人隔 10，一段最后一句收角 6', () => {
  const css = read(C + 'run-pet-mode/index.wxss'), x = read(C + 'run-pet-mode/index.wxml')
  assert.match(css, /\.rm__msg\{[^}]*margin-top:4px[^}]*border-radius:20px/); assert.match(css, /\.is-turn\{margin-top:10px\}/); assert.match(css, /\.is-end\{border-bottom-left-radius:6px\}/)
  assert.match(x, /is-turn/); assert.match(x, /is-end/); assert.match(x, /rm__in bub bub--\{\{look\}\} bub--pick/)
})
test('故事页只在最底下淡一小条；垫多高还按宠物算', () => {
  const x = read('play/index.wxml'), edges = read('play/story-edges.wxml')
  assert.match(x, /--rb:' \+ \(dice\.scene === 'story' \? 0 : dice\.edge\.bottom\)/); assert.match(x, /<include src="story-edges\.wxml" \/>/); assert.match(edges, /--edge:\{\{side === 'bottom' && dice\.scene === 'story' \? 0 : dice\.edge\[side\]\}\}px/); assert.match(read('play/index.wxss'), /\.chfull__edge \{[^}]*height: calc\(var\(--edge\) \+ 34px\)/); assert.match(x, /dice\.edge\.bottom \+ 44/)
})
test('星尘：掷骰还是月面，宠物模式是星空', () => {
  assert.equal(theme('stardust', 'default', 'duel').kind, 'pic'); assert.equal(theme('stardust', 'default', 'arrive', true).kind, 'space'); assert.equal(theme('paper', 'default', 'free', true).kind, 'pic')
})
test('打字、有对话、等它回话、刚回完那几秒：地上都不画脚印圈', () => {
  assert.match(read(C + 'run-pet-mode/index.js'), /this\.tell\('tidy', !!\(d\.typing \|\| d\.log\.length \|\| t && t\.busy \|\| n - \(this\.askAt \|\| -1e9\) < 5000\), !!d\.typing\)/)
})
test('星尘五种配色的宠物模式都在星空里：顶上那条按黑的算，状态栏用白字', () => {
  const { petKit } = require(path.join(X, 'pages/playrun/entry.js')), dark = petKit.tones('stardust', 'default').top
  assert.ok(Math.max(...dark) < 60); for (const p of ['red', 'yellow', 'blue', 'white']) assert.deepEqual(petKit.tones('stardust', p).top, dark); assert.notDeepEqual(petKit.tones('paper', 'white').top, petKit.tones('paper', 'default').top)
})
test('「聊完了」的字和底：四套每种配色都够 4.5', () => {
  const { vars } = require(path.join(X, 'pages', C, 'run-pet-mode/ink.js')), hex = (c) => (c.length === 4 ? c.replace(/[0-9a-f]/gi, '$&$&') : c).slice(1).match(/../g).map((q) => parseInt(q, 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), lum = (c) => { const [r, g, b] = hex(c); return .2126 * r + .7152 * g + .0722 * b }
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of ['default', 'red', 'yellow', 'blue', 'white']) {
    const v = vars(look, pal, [0, 0, 0]), at = (k) => lum(v.match(new RegExp('--' + k + ':(#[0-9a-fA-F]+)'))[1]), a = at('pr-acc'), b = at('on-fin')
    assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5, look + ' ' + pal)
  }
})
