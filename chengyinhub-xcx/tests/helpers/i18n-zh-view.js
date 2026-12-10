'use strict'
// 2026-12-09 中英双语:WXML 文案改成 {{L.key}} 后,把模板按中文词典还原成「中文渲染时的样子」,
// 让只关心中文文案 / 结构的既有合同照旧断言。只还原 L.key / L['key'] 引用;i.f(...) 占位写法不还原。
//   const zhView = require('../helpers/i18n-zh-view.js')
//   const wxml = zhView('pages/square/detail/index.wxml')            // 读文件并还原
//   const wxml = zhView('pages/square/detail/index.wxml', source)    // 还原给定源码
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

function zhDict(rel) {
  const zh = {}
  let dir = path.dirname(path.join(ROOT, rel))
  const dirs = []
  while (dir.startsWith(ROOT)) { dirs.push(dir); if (dir === ROOT) break; dir = path.dirname(dir) }
  // 近的覆盖远的:先合并远处
  for (const d of dirs.reverse()) {
    const folder = path.join(d, 'i18n')
    if (!fs.existsSync(folder)) continue
    for (const f of fs.readdirSync(folder).filter((n) => n.endsWith('.js'))) {
      const mod = require(path.join(folder, f))
      if (mod && mod.zh) Object.assign(zh, mod.zh)
    }
  }
  return zh
}

function zhView(rel, source) {
  const zh = zhDict(rel)
  let s = source === undefined ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : source
  const val = (k) => (k in zh ? zh[k] : null)
  // 整个插值就是一个词条:="{{L.key}}" / >{{L.key}}<
  s = s.replace(/\{\{\s*L(?:\.(\w+)|\['([^']+)'\])\s*\}\}/g, (m, a, b) => { const v = val(a || b); return v === null ? m : v })
  // 插值表达式里的词条引用 → '中文'
  s = s.replace(/\{\{[^}]*\}\}/g, (mus) => mus.replace(/\bL(?:\.(\w+)|\['([^']+)'\])/g, (m, a, b) => {
    const v = val(a || b); return v === null ? m : "'" + v + "'"
  }))
  return s
}

// JS:把无参数的 tr('key') 还原成 '中文'(页面里 tr = (key) => i18n.t(ns, key))
function zhJs(rel, source) {
  const zh = zhDict(rel)
  const s = source === undefined ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : source
  return s.replace(/\btr\('([^']+)'\)/g, (m, k) => (k in zh ? "'" + zh[k] + "'" : m))
}

module.exports = zhView
module.exports.zhDict = zhDict
module.exports.zhJs = zhJs
