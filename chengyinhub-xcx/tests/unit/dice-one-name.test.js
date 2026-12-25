'use strict'
// 同一份方法里不许有两个同名的：后写的会悄悄盖掉先写的
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../..'), files = ['pages/play/index.js', ...['pages/play/utils', 'pages/playrun/story'].flatMap((d) => fs.readdirSync(path.join(X, d)).filter((f) => f.endsWith('.js')).map((f) => d + '/' + f))]
test('页面方法没有重名', () => {
  for (const f of files) {
    const seen = {}
    for (const m of fs.readFileSync(path.join(X, f), 'utf8').matchAll(/^ {2}(?:async )?([A-Za-z_$][\w$]*)\s*\([^\n]*\)\s*\{/gm)) { if (/^(if|for|while|switch|catch|function)$/.test(m[1])) continue; assert.ok(!seen[m[1]], f + ' 里有两个 ' + m[1]); seen[m[1]] = 1 }
  }
})
