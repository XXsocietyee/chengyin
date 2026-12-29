'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const read = file => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const sheet = 'var(--cy-ease-standard)'
const cycle = 'var(--cy-motion-spinner-cycle) linear infinite'
const cases = [
  ['spin', 'to { transform: rotate(360deg); }', {
    search: '.8s linear infinite', 'qr-voucher': '.8s linear infinite', upload: '.8s linear infinite',
    'loading-mask': cycle, empty: cycle, btn: [cycle, cycle], 'pages/searchmap': cycle,
  }],
  ['fade-in', 'from { opacity: 0; } to { opacity: 1; }', {
    'date-sheet': 'var(--cy-motion-sheet-in) ' + sheet,
    modal: 'var(--cy-motion-scrim-in) var(--cy-ease-out)',
    'pages/playkit/components/story-sheet': '360ms cubic-bezier(0.32, 0.72, 0, 1) both',
  }],
  ['fade-out', 'from { opacity: 1; } to { opacity: 0; }', {
    'date-sheet': 'var(--cy-motion-sheet-out) ' + sheet + ' forwards',
    sheet: 'var(--cy-motion-sheet-out) ' + sheet + ' forwards',
    dropdown: 'var(--cy-motion-fast) var(--cy-ease-out) forwards',
    modal: 'var(--cy-motion-crossfade) var(--cy-ease-out) forwards',
  }],
]
for (const [name, body, uses] of cases) test('共享关键帧只定义一次，每个隔离宿主保留原速率与曲线 ' + name, () => {
  const source = path.join(root, 'style', name + '.wxss')
  const key = 'cy-' + name
  for (const [dir, timing] of Object.entries(uses)) {
    const base = path.join(root, dir.startsWith('pages/') ? '' : 'components/cy', dir)
    const css = read(path.join(base, 'index.wxss'))
    const imports = [...css.matchAll(/@import\s+['"]([^'"]+)['"];/g)].map(m => path.resolve(base, m[1]))
    assert.equal(imports.filter(f => f === source).length, 1, dir)
    assert.ok(!css.includes('@keyframes ' + key), dir)
    const actual = [...css.matchAll(/animation:\s*([^;]+);/g)].map(m => m[1]).filter(s => s.startsWith(key + ' '))
    assert.deepEqual(actual, [timing].flat().map(s => key + ' ' + s), dir)
  }
  const blocks = read(source).match(/@keyframes\s+[\w-]+\s*\{(?:[^{}]|\{[^{}]*\})*\}/g)
  assert.deepEqual(blocks.map(s => s.replace(/\s+/g, '')), [('@keyframes ' + key + '{' + body + '}').replace(/\s+/g, '')])
})
