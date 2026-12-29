'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('subpackagePass 里所有相对 require() 都只能落在本分包或主包，且目标文件必须存在', () => {
  const app = JSON.parse(fs.readFileSync(path.join(X, 'app.json'), 'utf8'))
  const otherRoots = (app.subPackages || app.subpackages || [])
    .map((s) => s.root.replace(/\/$/, ''))
    .filter((r) => r !== 'subpackagePass')

  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name)
    return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []
  })

  const bad = []
  for (const f of walk(path.join(X, 'subpackagePass'))) {
    const src = fs.readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '$1')
    for (const m of src.matchAll(/\brequire\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
      const rel = m[1]
      const abs = path.resolve(path.dirname(f), rel)
      const target = path.relative(X, abs).replace(/\\/g, '/')
      const exists = fs.existsSync(abs) || fs.existsSync(abs + '.js') || fs.existsSync(path.join(abs, 'index.js'))
      const crossSub = otherRoots.find((r) => target === r || target.startsWith(r + '/'))
      if (!exists || crossSub) {
        bad.push(`${path.relative(X, f)} -> ${rel} (${!exists ? '不存在' : '跨分包:' + crossSub})`)
      }
    }
  }
  assert.deepEqual(bad, [], 'subpackagePass 出现失效或跨分包 require:\n' + bad.join('\n'))
})
