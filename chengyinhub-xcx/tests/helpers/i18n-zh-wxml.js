'use strict'
// 2026-12-09 中英双语:WXML 文案合同测试用。把 {{L.key}} / L.key / L['key'] 换回中文词典原文,
// 合同照旧断言中文文案(中文是默认语言)。dict 可传主包命名空间名('home')、词典文件路径或 { zh } 对象。
//   const zhWxml = require('../helpers/i18n-zh-wxml.js')
//   const wxml = zhWxml(fs.readFileSync(...), 'home')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')

function zhTable(dicts) {
  const out = {}
  ;[].concat(dicts).forEach((d) => {
    const mod = typeof d === 'string'
      ? require(d.indexOf('/') >= 0 ? path.resolve(ROOT, d) : path.join(ROOT, 'i18n', d + '.js'))
      : d
    Object.assign(out, (mod && mod.zh) || {})
  })
  return out
}

function zhWxml(source, dicts) {
  const zh = zhTable(dicts)
  const val = (k) => (k in zh ? zh[k] : null)
  const quote = (v) => "'" + String(v).replace(/'/g, "\\'") + "'"
  let s = String(source)
  // 共享组件的按原文反查:{{L['z.' + x] || x}} → {{x}}(中文下原文即译文)
  s = s.replace(/L\['z\.' \+ (\([^)]*\)|[\w$.]+)\] \|\| /g, '')
  // 整段 {{L.key}} / {{L['key']}} → 原文
  s = s.replace(/\{\{\s*L(?:\.([A-Za-z_$][\w$]*)|\['([^']+)'\])\s*\}\}/g, (m, a, b) => {
    const v = val(a || b); return v === null ? m : v
  })
  // 表达式里的 L.key / L['key'] → '原文'
  s = s.replace(/\{\{[\s\S]*?\}\}/g, (expr) => expr.replace(/\bL(?:\.([A-Za-z_$][\w$]*)|\['([^']+)'\])/g, (m, a, b) => {
    const v = val(a || b); return v === null ? m : quote(v)
  }))
  // 共享组件:tx.f('关闭{name}', 'name', title) → '关闭' + title;(x) → x(还原成译前的表达式写法)
  s = s.replace(/\{\{[\s\S]*?\}\}/g, (expr) => expr
    .replace(/tx\.f\('([^'{]*)\{(\w+)\}([^']*)', '\2', ([^(),]+?)\)/g, (m, pre, k, post, e) =>
      [pre && quote(pre), e.trim(), post && quote(post)].filter(Boolean).join(' + '))
    .replace(/([?:] )\(([\w$.]+)\)/g, '$1$2'))
  return s
}

// 按 WXML 同名 .js 里登记的词典自动换回中文:i18n.register('ns', require('…')) / i18n.behavior('ns')(主包命名空间)
function dictsFor(wxmlFile) {
  const fs = require('node:fs')
  const abs = path.isAbsolute(wxmlFile) ? wxmlFile : path.join(ROOT, wxmlFile)
  const js = abs.replace(/\.wxml$/, '.js')
  if (!fs.existsSync(js)) return []
  const src = fs.readFileSync(js, 'utf8')
  const out = []
  src.replace(/i18n\.register\(\s*'[^']+'\s*,\s*require\('([^']+)'\)/g, (m, rel) => { out.push(path.resolve(path.dirname(js), rel)) })
  // 分包组件的 behavior 命名空间不在主包 i18n/ 下(词典已由上面的 register 带上),不存在就跳过
  src.replace(/i18n\.behavior\(\s*'([^']+)'/g, (m, ns) => {
    const main = path.join(ROOT, 'i18n', ns + '.js')
    if (fs.existsSync(main)) out.push(main)
  })
  // 共享组件(components/cy/*、proto-pop)经 cy-i18n.js 登记 cy 命名空间
  if (/require\('[^']*cy-i18n\.js'\)/.test(src)) out.push(path.join(ROOT, 'i18n', 'cy.js'))
  return out
}

// 读文件;.wxml 自动换回中文
function read(file) {
  const fs = require('node:fs')
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, file)
  const text = fs.readFileSync(abs, 'utf8')
  return /\.wxml$/.test(abs) ? zhWxml(text, dictsFor(abs)) : text
}

module.exports = zhWxml
module.exports.zhTable = zhTable
module.exports.dictsFor = dictsFor
module.exports.read = read
