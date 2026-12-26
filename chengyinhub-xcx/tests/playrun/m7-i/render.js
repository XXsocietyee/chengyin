'use strict'
// 把真页面（pages/play）某一刻的数据按真 index.wxml / index.wxss 排成一份网页，只给截图用。自定义组件留空位，story-pic 由 shots.js 装真的。
const fs = require('node:fs'), path = require('node:path')
const { parse } = require('../story/lib/wxml.js')
const X = path.join(__dirname, '../../..'), PLAY = path.join(X, 'pages/play')
const at = (dir, p) => (p[0] === '/' ? path.join(X, p) : path.join(dir, p)), read = (f) => fs.readFileSync(f, 'utf8')

function wxsMod(src, dir) { const m = { exports: {} }; new Function('module', 'exports', 'require', 'getRegExp', 'getDate', src)(m, m.exports, (p) => { const f = at(dir, p); return wxsMod(read(f), path.dirname(f)) }, (s, g) => new RegExp(s, g), (t) => (t == null ? new Date() : new Date(t))); return m.exports }
const load = () => {
  const mods = {}, tpl = {}
  const walk = (list) => list.forEach((n) => { if (!n.tag) return; const a = n.attrs; if (n.tag === 'wxs' && a.module) { const f = a.src && at(PLAY, a.src); mods[a.module] = f ? wxsMod(read(f), path.dirname(f)) : wxsMod(n.kids.map((k) => k.text).join(''), PLAY) } else if (n.tag === 'template' && a.name) tpl[a.name] = n.kids; walk(n.kids) })
  const tree = parse(read(path.join(PLAY, 'index.wxml'))); walk(tree); return { mods, tpl, tree }
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const run = (e, d) => { try { return new Function('d', 'with(d){return (' + e + ')}')(new Proxy(d, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : globalThis[k]) })) } catch (_) { return undefined } }   // 小程序里取空值的字段不报错
const val = (s, d) => { if (s == null) return true; const m = /^\{\{((?:(?!\}\})[\s\S])*)\}\}$/.exec(s); if (m) return run(m[1], d); return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = run(e, d); return v == null ? '' : v }) }
const TAG = { text: 'span', image: 'img', view: 'div', 'scroll-view': 'div' }

function html(list, d, L) {
  let out = '', hit = false
  for (const n of list) {
    if (n.text != null) { out += esc(val(n.text, d)); continue }
    const a = n.attrs
    if ('wx:if' in a) { hit = !!val(a['wx:if'], d); if (!hit) continue } else if ('wx:elif' in a) { if (hit) continue; hit = !!val(a['wx:elif'], d); if (!hit) continue } else if ('wx:else' in a) { if (hit) continue; hit = true }
    if (a['wx:for']) { const item = a['wx:for-item'] || 'item', index = a['wx:for-index'] || 'index', l = val(a['wx:for'], d); (Array.isArray(l) ? l : []).forEach((v, i) => { out += one(n, Object.assign({}, d, { [item]: v, [index]: i }), L) }) } else out += one(n, d, L)
  }
  return out
}
function one(n, d, L) {
  if (n.tag === 'block') return html(n.kids, d, L)
  if (n.tag === 'template') { const m = n.attrs.is && L.tpl[val(n.attrs.is, d)]; return m ? html(m, Object.assign({}, L.mods, run('({' + n.attrs.data.slice(2, -2).replace(/^\s*(\w+)\s*$/, '$1') + '})', d)), L) : '' }
  if (n.tag === 'wxs') return ''
  if (n.tag === 'include') return html(parse(read(path.join(PLAY, n.attrs.src))), d, L)
  const t = TAG[n.tag] || 'div', skip = /^(wx:|bind|catch|change:|hover-|data-(?!look)|mode$|webp$|lazy-load$)/
  const at = Object.entries(n.attrs).filter(([k]) => !skip.test(k)).map(([k, v]) => [k, val(v, d)]).filter(([, v]) => typeof v !== 'object' && v !== false && v !== undefined).map(([k, v]) => ` ${k === 'aria-role' ? 'role' : k}="${esc(px(String(v)))}"`).join('')
  const fit = n.attrs.mode ? ` data-fit="${val(n.attrs.mode, d)}"` : ''
  return `<${t} data-tag="${n.tag}"${at}${fit}>` + (t === 'img' ? '' : (TAG[n.tag] ? html(n.kids, d, L) : '') + `</${t}>`)
}
const px = (s) => s.replace(/(-?[\d.]+)rpx/g, (_, v) => (v * 390 / 750).toFixed(3) + 'px')
function css(f, seen = new Set()) { if (seen.has(f) || !fs.existsSync(f)) return ''; seen.add(f); return read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+["']([^"']+)["'];?/g, (_, p) => css(at(path.dirname(f), p), seen)) }
const style = () => px(css(path.join(X, 'app.wxss')) + css(path.join(PLAY, 'index.wxss'))).replace(/(^|[},\s])page(?=\s*[,{])/g, '$1body')

const find = (list, f) => { for (const n of list) { if (!n.tag) continue; if (f(n)) return n; const r = find(n.kids, f); if (r) return r } return null }
/** 只排这一块（class 以 cls 开头的那一层），外面套页面根节点的类 */
function page(data, cls) {
  const L = load(), d = Object.assign({}, L.mods, data), root = L.tree.find((n) => n.tag === 'view' && /^play /.test(n.attrs.class || '')), part = find(L.tree, (n) => (n.attrs.class || '').split(' ')[0] === cls)
  return `<div class="${esc(val(root.attrs.class, d))}">` + html([part], d, L) + '</div>'
}
module.exports = { page, style }
