'use strict'
// 2026-12-09 中英双语:页面单测常在 vm 里用桩 require(未知模块一律 {})。页面接了 utils/i18n.js 与
// 自己的 i18n/<ns>.js 词典后,桩要把这两类交给真模块,中文文案断言才照旧成立(未选语言时默认中文)。
//   const i18nRequire = require('../helpers/i18n-require.js')
//   require(id) { const real = i18nRequire(id, PAGE_FILE); if (real) return real; ... }
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

const fs = require('node:fs')
const SKIP = new Set(['node_modules', 'tests', 'docs', 'scripts', '.git'])
function findDict(name, dir = ROOT, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.')) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) findDict(name, p, out)
    else if (e.name === name && path.basename(dir) === 'i18n') out.push(p)
  }
  return dir === ROOT ? (out.length === 1 ? out[0] : null) : out
}

function i18nRequire(id, fromFile) {
  if (typeof id !== 'string') return null
  if (/(^|\/)utils\/i18n(\.js)?$/.test(id)) return require(path.join(ROOT, 'utils/i18n.js'))
  // 共享组件(components/cy/*、proto-pop)经 components/cy/cy-i18n.js 取词
  if (/(^|\/)cy-i18n(\.js)?$/.test(id)) return require(path.join(ROOT, 'components/cy/cy-i18n.js'))
  if (/(^|\/)i18n\/[\w-]+(\.js)?$/.test(id)) {
    if (fromFile) {
      const base = path.isAbsolute(fromFile) ? fromFile : path.join(ROOT, fromFile)
      return require(path.resolve(path.dirname(base), id))
    }
    // 变异源码(负控)没有文件名时,按词典名在仓库里找唯一一份
    const hit = findDict(path.basename(id).replace(/\.js$/, '') + '.js')
    return hit ? require(hit) : null
  }
  return null
}

module.exports = i18nRequire
