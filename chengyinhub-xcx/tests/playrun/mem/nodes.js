'use strict'
// 给假组件的画布节点：照 wxml 里写的，wx:if 关掉就没了，再开是新的一块；同一块一直是同一个节点。
const fs = require('node:fs'), { component } = require('../story-page/mount.js')
const cache = new Map()
function tags(file) {
  if (cache.has(file)) return cache.get(file)
  const src = fs.existsSync(file + '.wxml') ? fs.readFileSync(file + '.wxml', 'utf8').replace(/<!--[\s\S]*?-->/g, '') : '', out = []; let last = ''
  for (const m of src.matchAll(/<canvas\s([^>]*?)\/?>/g)) {
    const at = (k) => (new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(m[1]) || [])[1]
    let cond = (at('wx:if') || '').replace(/^\{\{|\}\}$/g, ''); if (/wx:else/.test(m[1])) cond = `!(${last})`; else last = cond || 'false'
    out.push({ cls: (at('class') || '').split(/\s+/), id: at('id'), type: at('type'), cond })
  }
  cache.set(file, out); return out
}
const truth = (e, d) => { try { return !!new Function('d', 'with(d){return (' + e + ')}')(d) } catch (x) { return true } }
/** c 是 mount.js 的假组件，file 是它的文件（不带后缀） */
function give(c, file, book) {
  const T = tags(file); if (!T.length) return
  const name = file.split('/').slice(-2)[0], live = new Map()
  const on = (t) => !t.cond || truth(t.cond, c.data), key = (t) => T.indexOf(t) + (c.data.cvs && c.data.cvs[0] ? c.data.cvs[0].id : '')   // run-duel 每开一次换一个 id
  const find = (s) => T.find((t) => on(t) && (s[0] === '#' ? t.id === s.slice(1) : t.cls.includes(s.slice(1).split('.')[0])))
  const node = (s) => { const t = find(s); if (!t || (c.data.cvs && !c.data.cvs.length)) return null; const k = key(t); if (!live.has(k)) live.set(k, book.canvas({ width: 300, height: 150, type: t.type, node: 1 }, name)); return live.get(k) }
  const set = c.setData; c.setData = (p, cb) => { set(p, cb); [...live.keys()].forEach((k) => { const t = T[parseInt(k, 10)]; if (!on(t) || k !== key(t)) live.delete(k) }) }
  const query = c.createSelectorQuery
  c.createSelectorQuery = () => {
    const q = query(); let s = ''; const want = [], sel = q.select; const wrap = (k) => { const f = q[k]; q[k] = (a, b) => { const mine = s, i = want.length; want.push([mine, k === 'node' || (a && a.node)]); void i; return f(a, b) } }
    q.select = (x) => { s = x; return sel(x) }; wrap('fields'); wrap('node'); wrap('boundingClientRect')
    const exec = q.exec; q.exec = (f) => exec((r) => { want.forEach(([x, n], i) => { if (n && r[i]) r[i].node = node(x) }); if (f) f(r) })
    return q
  }
}
/** 以后 mount.js 挂上的每个组件都有画布 */
function watch(book) { const was = component.before; component.before = (name, k) => { if (was) was(name, k); give(k, k.tag.file, book) } }
module.exports = { give, watch }
