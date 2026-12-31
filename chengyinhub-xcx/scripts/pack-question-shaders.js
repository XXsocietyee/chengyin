'use strict'
// 只压题目和骰子着色器的常量。原稿留给静态检查，改完运行 node scripts/pack-question-shaders.js。
// 用 --check 逐字核对四套外观、排序题两种折叠状态和全部导出常量。
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const { deflateRawSync } = require('node:zlib')
const { parseJavaScript } = require('./lib/xcx-scan')
const root = path.join(__dirname, '../pages/playrun/components')
const files = ['q-kit/mat-glsl', 'q-image/engine/glsl', 'q-match/engine/glsl', 'q-sorting/glsl', 'q-story/engine/shaders', 'q-choice/engine/shaders', 'run-die/engine/shader']

function pack(file) {
  const source = fs.readFileSync(file, 'utf8')
  const data = [], names = [], code = []
  for (const node of parseJavaScript(source).body) {
    const text = source.slice(node.start, node.end)
    if (node.type === 'VariableDeclaration' && /^[A-Z]/.test(node.declarations[0].id.name)) {
      names.push(node.declarations[0].id.name)
      data.push(text)
    } else if (!node.directive) code.push(text)
  }
  const values = vm.runInNewContext(data.join('\n') + '\n;({' + names + '})', {}, { timeout: 1000 })
  const json = JSON.stringify(values)
  assert.match(json, /^[\x20-\x7e]+$/, file)
  const zip = deflateRawSync(json, { level: 9 }).toString('base64')
  const inflate = path.relative(path.dirname(file), path.join(root, '../core/inflate.js')).split(path.sep).join('/')
  return [
    '// 由 scripts/pack-question-shaders.js 生成，原稿在同目录 ' + path.basename(file),
    "'use strict';",
    "const { inflate } = require('" + inflate + "');",
    "const { " + names.join(', ') + " } = JSON.parse(inflate('" + zip + "'));",
    ...code, ''
  ].join('\n')
}

for (const name of files) {
  const source = path.join(root, name + '.js'), packed = path.join(root, name + '-packed.js')
  const output = pack(source)
  if (!process.argv.includes('--check')) fs.writeFileSync(packed, output)
  const original = require(source), actual = require(packed)
  assert.deepEqual(Object.keys(actual), Object.keys(original))
  for (const [key, value] of Object.entries(original)) {
    if (typeof value !== 'function') assert.deepEqual(actual[key], value, name + ' ' + key)
    else if (name === 'run-die/engine/shader' && key === 'fs') {
      for (const deriv of [true, false]) assert.equal(actual.fs(deriv), value(deriv), name)
    } else for (const look of ['paper', 'cyber', 'survival', 'stardust']) {
      for (const fold of [false, true]) assert.equal(actual[key](look, fold), value(look, fold), name + ' ' + look)
    }
  }
  console.log(name, '一致')
}
