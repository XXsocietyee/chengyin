'use strict'
// 手机的 Skyline 和网页在两件事上不一样，开发者工具里看不出：
//   1 fixed 的东西会跳到页面根上去比层级，外面那层的 z-index 管不着它，就被别的层盖住；
//   2 普通 view 默认就是定位基准。它自己没有高度、里面又全是绝对定位的，里面就跟着没有高度，裁没了。
// 只看写法：样式按类名合起来，写在 {{}} 里的类名不一定有，不算数。
const fs = require('fs'), path = require('path')
const { parse } = require('../story/lib/wxml.js')

/** 样式 → { 类名: 声明 }。只收「就这一个类」的规则，后写的盖先写的 */
function sheet(css) {
  const out = {}
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => {
    sel.split(',').forEach((s) => { const m = /^\.([\w-]+)$/.exec(s.trim()); if (m) out[m[1]] = (out[m[1]] || '') + ';' + body })
  })
  return out
}
const last = (d, k) => { const m = [...d.matchAll(new RegExp('(?:^|;)\\s*' + k + '\\s*:\\s*([^;]+)', 'g'))].pop(); return m ? m[1].trim() : '' }
const bare = (s) => String(s || '').replace(/\{\{[\s\S]*?\}\}/g, ' ')   // 只留写死的
const declOf = (n, css) => bare(n.attrs.class).split(/\s+/).filter(Boolean).map((c) => css[c] || '').concat(bare(n.attrs.style)).join(';')
const out = (d) => /^(absolute|fixed)$/.test(last(d, 'position'))
const pin = (d, k) => { const v = last(d, k); return !!v && v !== 'auto' }   // 写了 auto 不算钉住；下面写了 0 也不算有高度
/** 自己撑得出高度：写了高度、上下都钉住、有内边距，或者高度写在算出来的 style 里 */
const tall = (n, d) => ['height', 'min-height', 'padding', 'padding-top', 'padding-bottom'].some((k) => !/^(auto|0)?$/.test(last(d, k))) || !!last(d, 'flex') || /^(center|stretch|flex-)/.test(last(d, 'align-self')) || (pin(d, 'top') && pin(d, 'bottom')) || /\{\{/.test(n.attrs.style || '')

/** 外层没有高度、里面全是绝对定位的。rootOf(标签) = 那个组件最外一层的声明，不是组件回 null */
function flat(tree, css, rootOf) {
  const bad = []
  const kidsOf = (n) => n.kids.reduce((a, k) => a.concat(k.tag === 'block' ? kidsOf(k) : k.tag === 'wxs' ? [] : [k]), [])
  const go = (list) => list.forEach((n) => {
    if (!n.tag) return
    const kids = kidsOf(n), d = declOf(n, css)
    if (n.tag === 'view' && kids.length && !tall(n, d) && last(d, 'display') !== 'none'
      && kids.every((k) => k.tag && (out(declOf(k, css)) || (rootOf(k.tag) || []).some(out)))) bad.push({ line: n.line, cls: n.attrs.class || '（没有类名）', kids: kids.map((k) => k.tag + '.' + bare(k.attrs.class).trim()) })
    go(n.kids)
  })
  go(tree)
  return bad
}
/** 一个文件（xx.wxml）连同它的样式、它用的组件。src：拼好了 include 的整页，不给就读文件自己 */
function scan(file, src) {
  const dir = path.dirname(file), read = (f) => { try { return fs.readFileSync(f, 'utf8') } catch (e) { return '' } }
  const cssOf = (f, seen = new Set()) => { if (seen.has(f)) return ''; seen.add(f); return read(f).replace(/@import\s+["']([^"']+)["'];?/g, (_, p) => cssOf(p.startsWith('/') ? path.join(root(file), p) : path.join(path.dirname(f), p), seen)) }
  const json = read(file.replace(/wxml$/, 'json')), use = (json && JSON.parse(json).usingComponents) || {}
  const rootOf = (tag) => { const p = use[tag]; if (!p) return null; const f = (p.startsWith('/') ? path.join(root(file), p) : path.join(dir, p)) + '.wxml', src = read(f); if (!src) return null; const css = sheet(cssOf(f.replace(/wxml$/, 'wxss'))); return parse(src).filter((n) => n.tag && n.tag !== 'wxs').map((n) => declOf(n, css)) }
  return flat(parse(src || read(file)), sheet(cssOf(file.replace(/wxml$/, 'wxss'))), rootOf)
}
const root = (f) => f.slice(0, f.lastIndexOf('/pages/'))
const walk = (d, re, list = []) => { fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) walk(f, re, list); else if (re.test(e.name)) list.push(f) }); return list }
module.exports = { sheet, flat, scan, walk, last, bare, declOf, pin }
if (require.main === module) process.argv.slice(2).forEach((d) => walk(path.resolve(d), /\.wxml$/).forEach((f) => scan(f).forEach((b) => console.log(path.relative(process.cwd(), f) + ':' + b.line, b.cls, '⊃', b.kids.join(' ')))))
