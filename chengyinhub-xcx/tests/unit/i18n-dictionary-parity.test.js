'use strict'
// 2026-12-09 中英双语:每份词典的每个中文键都要有英文(英文可用 key.one / key.other 复数形式)。
// 子包词典 <包>/**/i18n/<ns>.js 自带 { zh, en };主包 i18n/<ns>.js 只放中文,英文在 pages/shezhi/i18n/main-en.js。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SKIP = new Set(['node_modules', 'tests', 'docs', 'scripts', 'miniprogram_npm'])

function dictFiles(dir = ROOT, rel = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? rel + '/' + e.name : e.name
    if (e.name.startsWith('.') || SKIP.has(e.name)) return []
    if (e.isDirectory()) return dictFiles(path.join(dir, e.name), r)
    return /(^|\/)i18n\/[^/]+\.js$/.test(r) ? [r] : []
  })
}

function missing(zh, en) {
  return Object.keys(zh).filter((k) => !(k in en) && !(k + '.other' in en)
    && !(/\.(one|other)$/.test(k) && k.replace(/\.(one|other)$/, '') in en))
}

const MAIN_EN = 'pages/shezhi/i18n/main-en.js'

test('词典文件都能载入,值都是字符串', () => {
  const files = dictFiles()
  assert.ok(files.includes('i18n/common.js'))
  for (const f of files) {
    if (f === MAIN_EN) continue
    const mod = require(path.join(ROOT, f))
    for (const l of Object.keys(mod)) {
      assert.ok(['zh', 'en'].includes(l), f + ' 只允许 zh / en')
      for (const [k, v] of Object.entries(mod[l])) assert.equal(typeof v, 'string', f + ' ' + l + '.' + k)
    }
  }
})

test('主包词典只有中文,英文全在设置分包 main-en.js,键一一对上', () => {
  const mainEn = require(path.join(ROOT, MAIN_EN))
  for (const f of fs.readdirSync(path.join(ROOT, 'i18n'))) {
    const ns = f.replace(/\.js$/, '')
    const mod = require(path.join(ROOT, 'i18n', f))
    assert.deepEqual(Object.keys(mod), ['zh'], f)
    assert.ok(mainEn[ns], 'main-en.js 缺命名空间 ' + ns)
    assert.deepEqual(missing(mod.zh, mainEn[ns]), [], ns + ' 缺英文')
  }
})

test('分包词典 { zh, en } 键一一对上', () => {
  for (const f of dictFiles()) {
    if (f.startsWith('i18n/') || f === MAIN_EN) continue
    const mod = require(path.join(ROOT, f))
    if (!mod.zh) continue
    assert.ok(mod.en, f + ' 缺 en')
    assert.deepEqual(missing(mod.zh, mod.en), [], f + ' 缺英文')
  }
})
