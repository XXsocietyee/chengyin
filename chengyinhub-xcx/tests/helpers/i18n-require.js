'use strict'
// 2026-12-09 中英双语:页面单测常在 vm 里用桩 require(未知模块一律 {})。页面接了 utils/i18n.js 与
// 自己的 i18n/<ns>.js 词典后,桩要把这两类交给真模块,中文文案断言才照旧成立(未选语言时默认中文)。
//   const i18nRequire = require('../helpers/i18n-require.js')
//   require(id) { const real = i18nRequire(id, PAGE_FILE); if (real) return real; ... }
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

function i18nRequire(id, fromFile) {
  if (typeof id !== 'string') return null
  if (/(^|\/)utils\/i18n(\.js)?$/.test(id)) return require(path.join(ROOT, 'utils/i18n.js'))
  if (/(^|\/)i18n\/[\w-]+(\.js)?$/.test(id) && fromFile) {
    const base = path.isAbsolute(fromFile) ? fromFile : path.join(ROOT, fromFile)
    return require(path.resolve(path.dirname(base), id))
  }
  return null
}

module.exports = i18nRequire
