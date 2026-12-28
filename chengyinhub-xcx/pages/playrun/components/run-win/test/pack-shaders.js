'use strict'
// 改动 shaders-source.js 后在本目录运行 node pack-shaders.js，再运行 node pack-shaders.js --check 核对。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { deflateRawSync } = require('node:zlib')
const source = require('./shaders-source.js')
const target = path.join(__dirname, '../engine/shaders.js')
const { of, ...data } = source

if (!process.argv.includes('--check')) {
  // inflate 只还原单字节。非 ASCII 字符用 JSON 转义，解包后原样保留。
  const ascii = JSON.stringify(data).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  const packed = deflateRawSync(ascii, { level: 9 }).toString('base64')
  const code = [
    '// 由本组件 test/pack-shaders.js 生成，原稿在 test/shaders-source.js。',
    "const { inflate } = require('../../../core/inflate.js');",
    "const { " + Object.keys(data).join(', ') + " } = JSON.parse(inflate('" + packed + "'));",
    "const of = (src, k) => src.replace('#define look LOOK', '#define look ' + k);",
    'module.exports = { ' + Object.keys(source).join(', ') + ' };',
    ''
  ]
  fs.writeFileSync(target, code.join('\n'))
}

const actual = require(target)
assert.deepEqual(Object.keys(actual), Object.keys(source))
for (const [name, value] of Object.entries(data)) {
  assert.equal(actual[name], value, name)
  if (typeof value !== 'string') continue
  for (let k = 0; k < 4; k++) assert.equal(actual.of(actual[name], k), of(value, k), name + ' ' + k)
}
console.log('结算着色器与原稿一致，四套外观核对通过')
