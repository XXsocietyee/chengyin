'use strict'
// 测试替身:Component / setData / worklet / WXS 节点的最小实现。node 和浏览器(shots.js)共用,跑的是真的 index.js、reveal.wxs。
/* global self */
;(function (root) {
  function make(def, env) {
    const e = env || {}, log = { events: [], setData: 0 }
    const c = Object.assign({}, def.methods, { data: JSON.parse(JSON.stringify(def.data)), properties: {}, id: e.id || 'pic', renderer: e.renderer || 'webview', log })
    Object.keys(def.properties).forEach((k) => { c.properties[k] = def.properties[k].value; if (k !== 'data') c.data[k] = def.properties[k].value })
    c.triggerEvent = (n, d) => { log.events.push([n, d]); if (e.onEvent) e.onEvent(n, d) }
    c.setData = (d, cb) => { log.setData += 1; Object.assign(c.data, d); if (e.render) e.render(c); if (cb) cb.call(c) }
    Object.assign(c, e.host || {})
    c.set = (o) => {
      Object.assign(c.properties, o)
      Object.keys(o).forEach((k) => { if (k !== 'data') c.data[k] = o[k] })
      Object.values(def.observers).forEach((f) => f.call(c))
    }
    c.attach = () => { def.lifetimes.attached.call(c); if (e.render) e.render(c); def.lifetimes.ready.call(c) }
    c.detach = () => def.lifetimes.detached.call(c)
    return c
  }
  /** worklet:shared + 依赖追踪;updater 读到的共享变量变了就重算 */
  function worklet() {
    let cur = null
    const shared = (v) => {
      const subs = new Set()
      return { get value() { if (cur) subs.add(cur); return v }, set value(n) { if (n === v) return; v = n; Array.from(subs).forEach((f) => f()) } }
    }
    const run = (up, out) => { let dead = false, busy = false; const f = () => { if (dead || busy) return; busy = true; const was = cur; cur = f; out(up()); cur = was; busy = false }; f(); return () => { dead = true } }
    return { shared, run, runOnJS: (f) => f }
  }
  root.RT = { make, worklet }
})(typeof self !== 'undefined' ? self : globalThis)
if (typeof module !== 'undefined') module.exports = globalThis.RT
