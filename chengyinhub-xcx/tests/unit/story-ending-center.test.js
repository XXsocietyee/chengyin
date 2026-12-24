'use strict'
// 圆满的结局收在中间（照网页 echo.css 的 .ec-won）；遗憾那版一句比一句散开、靠左，不动。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const D = path.join(__dirname, '../../pages/playrun/components/story-ending'), read = (f) => fs.readFileSync(path.join(D, f), 'utf8')

test('圆满那版每行居中，遗憾那版照旧靠左', () => {
  const wxml = read('index.wxml'), css = read('index.wxss')
  assert.match(wxml, /class="se__body \{\{lost \? 'is-lost' : 'is-won'\}\}"/)
  assert.match(css, /\.se__body\.is-won \.se__row \{ justify-content: center; \}/)
  assert.match(css, /\.se__row \{[^}]*justify-content: flex-start; \}/)
})
