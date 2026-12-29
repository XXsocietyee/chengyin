'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('cast-moment 无 name 且无 text 时不渲染空深色长条', () => {
  const wxml = fs.readFileSync(path.join(X, 'pages/playkit/components/cast-moment/index.wxml'), 'utf8')
  assert.match(wxml, /wx:elif="\{\{moment && moment\.show && \(moment\.name \|\| moment\.text\)\}\}"/, '必须要求有 name 或 text 才渲染提示条')
})
