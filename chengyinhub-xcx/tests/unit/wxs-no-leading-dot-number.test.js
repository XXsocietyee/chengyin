'use strict'
/* WXS 编译器不认 .18 这种省略前导 0 的数字(DevTools:「Unexpected token `.`」,整个小程序起不来,2026-12-09 #191 morph.wxs)。
 * 钉住:所有 .wxs 的代码部分(去掉注释和字符串后)不出现前导点数字。 */
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '../..')

function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, acc); else if (e.name.endsWith('.wxs')) acc.push(p)
  }
  return acc
}

function leadingDots(src) {
  const hits = []; let i = 0; let line = 1
  while (i < src.length) {
    const c = src[i]
    if (c === '\n') { line++; i++; continue }
    if (src.startsWith('//', i)) { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; continue }
    if (src.startsWith('/*', i)) { const j = src.indexOf('*/', i + 2); const end = j < 0 ? src.length : j + 2; line += (src.slice(i, end).match(/\n/g) || []).length; i = end; continue }
    if (c === '\'' || c === '"') { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1; i = j + 1; continue }
    if (c === '.' && /[0-9]/.test(src[i + 1] || '')) {
      let k = i - 1; while (k >= 0 && (src[k] === ' ' || src[k] === '\t')) k--
      if (!(k >= 0 && /[A-Za-z0-9_)\]]/.test(src[k]))) hits.push(line)
    }
    i++
  }
  return hits
}

test('WXS 代码里没有省略前导 0 的数字(.18 写成 0.18)', () => {
  const bad = []
  for (const f of walk(ROOT, [])) {
    const hits = leadingDots(fs.readFileSync(f, 'utf8'))
    if (hits.length) bad.push(path.relative(ROOT, f) + ':' + hits.join(','))
  }
  assert.deepStrictEqual(bad, [])
})

test('自检:能抓到前导点数字,放过字符串和注释里的', () => {
  assert.deepStrictEqual(leadingDots("var a = f(.18, b); var s = 'opacity .18s'; /* .5 */"), [1])
  assert.deepStrictEqual(leadingDots('var a = 0.18 + x.y; var t = n.5;'), [])
})
