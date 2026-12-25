'use strict'
// 聊天分组、故事页底下只淡一小条、星尘宠物模式不铺月面、聊天时地上不画。node --test tests/playrun/w100/chat/chat.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../../..'), read = (f) => fs.readFileSync(path.join(X, 'pages', f), 'utf8'), C = 'playrun/components/'
const { theme } = require(path.join(X, 'pages', C, 'run-ground/themes.js'))

test('聊天：圆角 20，连着说隔 4、换人隔 10，一段最后一句收角 6', () => {
  const css = read(C + 'run-pet-mode/index.wxss'), x = read(C + 'run-pet-mode/index.wxml')
  assert.match(css, /\.rm__msg\{[^}]*margin-top:4px[^}]*border-radius:20px/); assert.match(css, /\.is-turn\{margin-top:10px\}/); assert.match(css, /\.is-end\{border-bottom-left-radius:6px\}/)
  assert.match(x, /is-turn/); assert.match(x, /is-end/); assert.match(x, /rm__in bub bub--\{\{look\}\} bub--pick/)
  assert.match(x + read(C + 'run-pet-mode/index.js'), /'typing, log'\(typing, log\) \{ this\.tell\('tidy'/)
})
test('故事页只在最底下淡一小条；垫多高还按宠物算', () => {
  const x = read('play/index.wxml')
  assert.match(x, /--rb:' \+ \(dice\.scene === 'story' \? 0 : dice\.edge\.bottom\)/); assert.match(x, /low="\{\{dice\.scene === 'story'\}\}"/); assert.match(x, /dice\.edge\.bottom \+ 44/)
})
test('星尘：掷骰还是月面，宠物模式是星空', () => {
  assert.equal(theme('stardust', 'default', 'duel').kind, 'pic'); assert.equal(theme('stardust', 'default', 'arrive', true).kind, 'space'); assert.equal(theme('paper', 'default', 'free', true).kind, 'pic')
})
