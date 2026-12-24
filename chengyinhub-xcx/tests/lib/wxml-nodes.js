'use strict'
// 把一页 wxml 按数据展开成节点：[标签, 属性, 孩子]，字是字符串。wx:if / wx:for / template / wxs 都算；只在测试里用
const fs = require('fs'), path = require('path')
const { parse } = require('../playrun/m5-0/wx.js')
const PLAY = path.join(__dirname, '../../pages/play'), TAG = /<wxs\s([^>]*?)(?:\/>|>([\s\S]*?)<\/wxs>)/g
const fns = {}
const calc = (x, s) => { fns[x] = fns[x] || new Function('s', 'with(s){return (' + x + ')}'); try { return fns[x](new Proxy(s, { has: () => true, get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) })) } catch (e) { if (e instanceof TypeError) return undefined; throw e } }   // 空值往下取，小程序里也是 undefined
const val = (v, s) => { if (v === true) return true; const one = /^\{\{([\s\S]+)\}\}$/.exec(v); if (one && !one[1].includes('}}')) return calc(one[1], s); return v.replace(/\{\{([\s\S]+?)\}\}/g, (_, x) => { const r = calc(x, s); return r == null ? '' : String(r) }) }
function modules(src, dir) {
  const o = {}, run = (code, at) => { const m = { exports: {} }; new Function('module', 'exports', 'require', 'getRegExp', 'getDate', code)(m, m.exports, (q) => file(path.join(at, q)), (a, b) => new RegExp(a, b), (...a) => new Date(...a)); return m.exports }, file = (f) => run(fs.readFileSync(f, 'utf8'), path.dirname(f))
  for (const m of src.matchAll(TAG)) { const f = /src="([^"]+)"/.exec(m[1]); o[/module="([^"]+)"/.exec(m[1])[1]] = f ? file(path.join(dir, f[1])) : run(m[2], dir) }
  return o
}
/** 一页源码 → (数据) => 节点 */
function page(src, dir = PLAY) {
  const ast = parse(src.replace(TAG, '')), T = {}, own = modules(src, dir)
  const names = (l) => l.forEach((n) => { if (n.tag === 'template' && n.at.name) T[n.at.name] = n.kids; if (n.kids) names(n.kids) }); names(ast)
  const expand = (list, s) => { const out = []; let hit = false
    list.forEach((n) => {
      if (n.text != null) { out.push(String(val(n.text, s))); return }
      const a = n.at; if (n.tag === 'template' && a.name) return
      if ('wx:if' in a) { hit = !!val(a['wx:if'], s); if (!hit) return } else if ('wx:elif' in a) { if (hit) return; hit = !!val(a['wx:elif'], s); if (!hit) return } else if ('wx:else' in a) { if (hit) return; hit = true }
      const one = (c) => {
        if (n.tag === 'template') { out.push(...expand(T[val(a.is, c)] || [], a.data ? calc('({' + a.data.replace(/^\{\{|\}\}$/g, '') + '})', c) || {} : {})); return }
        if (n.tag === 'block') { out.push(...expand(n.kids, c)); return }
        const at = {}; Object.keys(a).forEach((k) => { if (/^wx:/.test(k)) return; const v = /^(bind|catch)/.test(k) ? a[k] : val(a[k], c); if (v !== '' && v != null && v !== false) at[k] = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v }); out.push([n.tag, at, expand(n.kids, c)])
      }
      if ('wx:for' in a) { (val(a['wx:for'], s) || []).forEach((item, index) => one(Object.assign(Object.create(s), { [a['wx:for-item'] || 'item']: item, [a['wx:for-index'] || 'index']: index }))) } else one(s)
    })
    return out }
  return (data) => expand(ast, Object.assign({}, own, data))
}
/** 带这个类名的节点，外层先 */
const pick = (list, cls) => list.reduce((o, n) => (typeof n === 'string' ? o : (' ' + (n[1].class || '') + ' ').includes(' ' + cls + ' ') ? o.concat([n]) : o.concat(pick(n[2], cls))), [])
module.exports = { page, pick }
