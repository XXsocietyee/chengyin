'use strict'
// 够用的小程序 Component：属性、observers、setData、触发事件、按 wxml 挂子组件。没有画布（node 是空的），组件走自己的静态画面。
if (!global.Behavior) global.Behavior = (d) => d
const fs = require('node:fs'), path = require('node:path')
const real = { now: Date.now.bind(Date), wait: setTimeout }
const SPEED = 10
/** 时间快十倍：组件里等的几秒不用真等。kit 自己的等待用原来的钟 */
function fast() {
  if (Date.now !== real.now && Date.now.fast) return
  const t0 = real.now(); Date.now = () => t0 + (real.now() - t0) * SPEED; Date.now.fast = true
  global.setTimeout = (f, ms, ...a) => real.wait(f, (ms || 0) / SPEED, ...a)
}
const calc = (e, d) => { try { return new Function('d', 'with(d){return (' + e + ')}')(d) } catch (x) { return undefined } }
const value = (v, d) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(v); return m ? calc(/^\s*[\w$]+\s*:/.test(m[1]) ? '{' + m[1] + '}' : m[1], d) : v.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => calc(e, d)) }
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase())
/** 这个组件的 wxml 里用到的子组件：名字、文件、属性、事件 */
function tags(file) {
  const using = JSON.parse(fs.readFileSync(file + '.json', 'utf8')).usingComponents || {}, src = fs.existsSync(file + '.wxml') ? fs.readFileSync(file + '.wxml', 'utf8') : '', out = []
  Object.keys(using).forEach((name) => { for (const m of src.matchAll(new RegExp('<' + name + '\\s([^>]*?)/?>', 'g'))) {
    const at = {}; for (const a of m[1].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) at[a[1]] = a[2] === undefined ? '{{true}}' : a[2]
    out.push({ name, file: using[name][0] === '/' ? path.join(__dirname, '../../..', using[name]) : path.join(path.dirname(file), using[name]), at })
  } }); return out
}
/** 离屏画布：画什么都收下，不出图 */
const pen = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? (t) => ({ width: String(t).length * 10 }) : k === 'getImageData' || k === 'createImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) } } : pen), set: () => true, apply: () => pen })
const canvas = (o) => ({ width: o.width, height: o.height, getContext: (t) => (t === '2d' ? pen : null), createImage: () => ({}), toDataURL: () => '' })
function component(file, props, dataset) {
  let def; const was = global.Component; global.Component = (d) => { def = d }
  delete require.cache[require.resolve(file + '.js')]; require(file + '.js'); global.Component = was
  const flat = (d) => [].concat(...(d.behaviors || []).filter((b) => b && typeof b === 'object').map(flat), d), all = flat(def), pick = (k) => Object.assign({}, ...all.map((d) => d[k] || {}))
  const P = pick('properties'), c = Object.assign({}, pick('methods')), on = {}, kids = {}, T = tags(file), watch = []
  all.forEach((d) => Object.entries(d.observers || {}).forEach(([k, f]) => watch.push([k.split(',').map((x) => x.trim()), f])))
  const ZERO = new Map([[String, ''], [Number, 0], [Boolean, false]])
  c.data = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v && 'value' in v ? v.value : ZERO.has(v && v.type || v) ? ZERO.get(v && v.type || v) : null]))
  Object.assign(c.data, JSON.parse(JSON.stringify(pick('data'))), props || {}); c.properties = c.data; c.dataset = dataset || {}; c.live = true; c.sent = []; c.ears = on; c.page = { hide() { all.forEach((d) => { const h = (d.pageLifetimes || {}).hide; if (h) h.call(c) }) } }; if (!c.on) c.on = on; c.kids = kids   // 有的组件自己有个 on 方法，别盖掉

  const put = (o, k, v) => { const q = k.replace(/\[(\d+)\]/g, '.$1').split('.'); while (q.length > 1) { const s = q.shift(); o = o[s] = o[s] && typeof o[s] === 'object' ? o[s] : {} } o[q[0]] = v }
  const read = (k) => k.split('.').reduce((o, s) => (o == null ? undefined : o[s]), c.data)
  c.setData = (p, cb) => {
    if (!c.live) return
    const keys = Object.keys(p).map((k) => k.split(/[.[]/)[0]); Object.keys(p).forEach((k) => put(c.data, k, p[k]))
    watch.forEach(([w, f]) => { if (w.some((k) => k === '**' || keys.includes(k.split('.')[0]))) f.apply(c, w.map((k) => (k === '**' ? c.data : read(k)))) })
    c.draw(); if (cb) setImmediate(() => cb.call(c))
  }
  c.draw = () => T.forEach((t) => {
    if (t.file.includes('/ph/')) return
    const key = t.at['data-part'] || t.at.id || t.name, cond = t.at['wx:if'] || t.at['wx:elif'], show = !cond || value(cond, c.data); let k = kids[key]
    if (!show) { if (k) { delete kids[key]; k.gone() } return }
    const pass = {}, ds = {}; Object.entries(t.at).forEach(([n, v]) => { if (n.startsWith('data-')) ds[camel(n.slice(5))] = value(v, c.data); else if (!/^(wx:|bind|catch|class$|style$|id$|aria)/.test(n)) pass[camel(n)] = value(v, c.data) })
    if (k) { const diff = Object.fromEntries(Object.entries(pass).filter(([n, v]) => JSON.stringify(k.data[n]) !== JSON.stringify(v))); if (Object.keys(diff).length) k.setData(diff); return }
    k = component(t.file, pass, ds); kids[key] = k; k.tag = t; k.selectOwnerComponent = () => c; if (component.before) component.before(t.name, k)
    Object.entries(t.at).forEach(([n, v]) => { const m = /^bind:?(.+)$/.exec(n); if (m) k.ears[m[1]] = (e) => c[v](Object.assign({ currentTarget: { dataset: ds } }, e)) })
    k.up()
  })
  c.selectComponent = (id) => { if (id[0] === '.') { const h = T.find((x) => (x.at.class || '').split(/\s+/).includes(id.slice(1)) && kids[x.at['data-part'] || x.at.id || x.name]); return h ? kids[h.at['data-part'] || h.at.id || h.name] : null } const t = T.find((x) => '#' + x.at.id === id); if (!t) return null; const key = t.at['data-part'] || t.at.id; if (t.file.includes('/ph/')) return value(t.at['wx:if'] || '{{true}}', c.data) ? {} : null; return kids[key] || null }
  c.triggerEvent = (n, detail) => { c.sent.push([n, detail]); if (on[n]) on[n]({ detail }) }
  c.createSelectorQuery = () => { const r = [], q = { select: () => q, selectAll: () => q, in: () => q, boundingClientRect(f) { const b = { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 }; r.push(b); if (f) f(b); return q }, node(f) { r.push({ node: null }); if (f) f({ node: null }); return q }, fields(o, f) { const b = { node: null, width: 390, height: 844 }; r.push(b); if (f) f(b); return q }, exec(f) { setImmediate(() => { if (c.live && f) f(r) }) } }; return q }
  const life = (n) => all.forEach((d) => { const f = (d.lifetimes || {})[n] || d[n]; if (typeof f === 'function') f.call(c) })
  c.up = () => { if (c._upped) return; c._upped = true; life('created'); life('attached'); c.draw(); life('ready') }
  /** 这一页切到后台 hide、回来 show：组件自己的 pageLifetimes，里面的子组件一起 */
  c.pageLife = (n) => { all.forEach((d) => { const f = (d.pageLifetimes || {})[n]; if (f) f.call(c) }); Object.values(kids).forEach((k) => k.pageLife(n)) }
  c.gone = () => { c.draw = () => {}; Object.keys(kids).forEach((k) => { kids[k].gone(); delete kids[k] }); life('detached'); c.live = false }
  if (!props) c.up(); return c
}
module.exports = { component, canvas, fast, sleep: (ms) => new Promise((r) => real.wait(r, ms)), now: real.now }
