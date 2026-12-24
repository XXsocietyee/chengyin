'use strict'
// 录像用的画面：真 index.wxml 整份 + 真组件自己的 wxml / wxss，按页面和组件此刻的数据排成一棵树，浏览器里按节点打补丁（同一个节点不重建，淡出和入场才在）。
// 做法照 ../m7-i/render.js；画布、wxs 逐帧写的样式这里没有。
const fs = require('node:fs'), path = require('node:path')
const { parse } = require('../story/lib/wxml.js')
const X = path.join(__dirname, '../../..'), PLAY = path.join(X, 'pages/play/index')
const read = (f) => fs.readFileSync(f, 'utf8'), at = (dir, p) => (p[0] === '/' ? path.join(X, p) : path.join(dir, p))
const px = (s) => s.replace(/(-?[\d.]+)rpx/g, (_, v) => (v * 390 / 750).toFixed(3) + 'px')

function wxsMod(src, dir) { const m = { exports: {} }; new Function('module', 'exports', 'require', 'getRegExp', 'getDate', src)(m, m.exports, (p) => { const f = at(dir, p); return wxsMod(read(f), path.dirname(f)) }, (s, g) => new RegExp(s, g), (t) => (t == null ? new Date() : new Date(t))); return m.exports }
const files = {}
function load(base) {
  if (files[base]) return files[base]
  const dir = path.dirname(base), L = files[base] = { dir, mods: {}, tpl: {}, using: {}, tree: parse(read(base.endsWith('.wxml') ? base : base + '.wxml')) }
  let id = 0
  const walk = (list) => list.forEach((n) => {
    n.id = ++id; if (!n.tag) return
    if (n.tag === 'wxs' && n.attrs.module) L.mods[n.attrs.module] = n.attrs.src ? wxsMod(read(at(dir, n.attrs.src)), path.dirname(at(dir, n.attrs.src))) : wxsMod(n.kids.map((k) => k.text).join(''), dir)
    else if (n.tag === 'template' && n.attrs.name) L.tpl[n.attrs.name] = n.kids
    walk(n.kids)
  })
  walk(L.tree)
  if (fs.existsSync(base + '.json')) { const u = JSON.parse(read(base + '.json')).usingComponents || {}; Object.keys(u).forEach((k) => { L.using[k] = at(dir, u[k]) }) }
  return L
}

// 表达式只编译一次。小程序里取空值的字段不报错
const made = new Map()
function run(e, d) {
  let f = made.get(e); if (!f) { try { f = new Function('d', 'with(d){return (' + e + ')}') } catch (_) { f = () => undefined } made.set(e, f) }
  try { return f(d) } catch (_) { return undefined }
}
const scope = (d) => new Proxy(d, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : globalThis[k]) })
const parts = new Map()
function val(s, d) {
  if (s == null) return true
  let p = parts.get(s); if (!p) { const one = /^\{\{((?:(?!\}\})[\s\S])*)\}\}$/.exec(s); p = one ? one[1] : s.split(/\{\{([\s\S]*?)\}\}/); parts.set(s, p) }
  return typeof p === 'string' ? run(p, d) : p.map((x, i) => { if (i % 2 === 0) return x; const v = run(x, d); return v == null ? '' : v }).join('')
}
const TAG = { text: 'span', image: 'img', view: 'div', 'scroll-view': 'div', button: 'div', canvas: 'canvas' }
const SKIP = /^(wx:|bind|catch|change:|worklet:|hover-|generic:|aria-|mode$|webp$|lazy-load$|scroll-|bounces$|enhanced$|type$|list-item$|show-|binderror)/

/** 一组节点 → [key, 标签, 属性, 子节点]；kid(名字, 节点, 数据) 给出挂着的真组件 */
function build(list, d, L, kid, pre) {
  const out = []; let hit = false
  for (const n of list) {
    const key = pre + n.id
    if (n.text != null) { out.push([key, '#', String(val(n.text, d) == null ? '' : val(n.text, d))]); continue }
    const a = n.attrs
    if (a['wx:for'] && a['wx:if']) { const item = a['wx:for-item'] || 'item', index = a['wx:for-index'] || 'index', l = val(a['wx:for'], d); (Array.isArray(l) ? l : []).forEach((v, i) => { const e = scope(Object.assign(Object.create(d), { [item]: v, [index]: i })); if (val(a['wx:if'], e)) one(n, e, L, kid, key + '.' + i, out) }); continue }   // 写在一起时先循环，再逐个判断
    if ('wx:if' in a) { hit = !!val(a['wx:if'], d); if (!hit) continue } else if ('wx:elif' in a) { if (hit) continue; hit = !!val(a['wx:elif'], d); if (!hit) continue } else if ('wx:else' in a) { if (hit) continue; hit = true }
    if (a['wx:for']) { const item = a['wx:for-item'] || 'item', index = a['wx:for-index'] || 'index', l = val(a['wx:for'], d); (Array.isArray(l) ? l : []).forEach((v, i) => one(n, scope(Object.assign(Object.create(d), { [item]: v, [index]: i })), L, kid, key + '.' + i, out)) } else one(n, d, L, kid, key, out)
  }
  return out
}
function one(n, d, L, kid, key, out) {
  if (n.tag === 'block' || n.tag === 'slot') { out.push(...build(n.kids, d, L, kid, key + '/')); return }
  if (n.tag === 'include') { const I = load(at(L.dir, n.attrs.src)); out.push(...build(I.tree, scope(Object.assign(Object.create(d), I.mods)), I, kid, key + '/')); return }
  if (n.tag === 'template') { const m = n.attrs.is && L.tpl[val(n.attrs.is, d)]; if (m) out.push(...build(m, scope(Object.assign({}, L.mods, run('({' + n.attrs.data.slice(2, -2).replace(/^\s*(\w+)\s*$/, '$1') + '})', d))), L, kid, key + '/')); return }
  if (n.tag === 'wxs') return
  const attr = {}
  Object.entries(n.attrs).forEach(([k, v]) => { if (SKIP.test(k)) return; const x = val(v, d); if (x == null || x === false || typeof x === 'object') return; attr[k] = px(String(x)) })
  if (n.tag === 'image') attr['data-fit'] = String(val(n.attrs.mode || 'scaleToFill', d))
  const base = L.using[n.tag]
  if (!base) { out.push([key, TAG[n.tag] || 'div', attr, n.tag === 'image' ? [] : build(n.kids, d, L, kid, key + '/')]); return }
  const c = kid(n, d), host = {}; ['class', 'style', 'id'].forEach((k) => { if (attr[k] != null) host[k] = attr[k] })
  host.class = 'wxc ' + (c ? 's-' + path.relative(X, base).replace(/\W/g, '-') + ' ' : '') + (host.class || '')
  const inner = c ? tree(base, c.data, (m, e) => { const q = c.kids[val(m.attrs['data-part'], e) !== true && val(m.attrs['data-part'], e) || m.attrs.id || m.tag]; return q && q.live ? q : null }, key + '~') : []
  out.push([key, 'wx-c', host, c && n.kids.length ? build(n.kids, d, L, kid, key + '/').concat(inner) : inner])
}
function tree(base, data, kid, pre) { const L = load(base); return build(L.tree, scope(Object.assign(Object.create(data), L.mods)), L, kid, pre || '') }

// 样式：组件的只管自己那一块
function css(f, seen = new Set()) { if (seen.has(f) || !fs.existsSync(f)) return ''; seen.add(f); return read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+["']([^"']+)["'];?/g, (_, p) => css(at(path.dirname(f), p), seen)) }
function lift(s) {   // @keyframes 不能写在 @scope 里：提出来
  let keep = '', key = '', i = 0
  for (const m of s.matchAll(/@(?:-webkit-)?keyframes[^{]*\{/g)) { if (m.index < i) continue; let e = m.index + m[0].length, n = 1; while (n && e < s.length) { if (s[e] === '{') n++; else if (s[e] === '}') n--; e++ } keep += s.slice(i, m.index); key += s.slice(m.index, e); i = e }
  return [keep + s.slice(i), key]
}
function style(bases) {
  const [page, keys] = lift(px(css(path.join(X, 'app.wxss')) + css(PLAY + '.wxss')).replace(/(^|[},\s])page(?=\s*[,{])/g, '$1body'))
  return keys + '@scope (body) to (.wxc > *){' + page + '}' + bases.map((b) => { const [s, k] = lift(px(css(b + '.wxss')).replace(/:host/g, ':scope')); return k + '@scope (.s-' + path.relative(X, b).replace(/\W/g, '-') + ') to (.wxc .wxc > *){' + s + '}' }).join('\n')
}

// ---- 跑在浏览器里 ----
function browser() {
  const root = document.getElementById('app')
  const patch = (par, want) => {
    const was = par._k || (par._k = new Map()), now = new Map(); let prev = null
    const stay = new Set(want.map((v) => v[0])); was.forEach((el, k) => { if (!stay.has(k)) { el.remove(); was.delete(k) } })   // 先撤走掉的：不然它后面的都要挪一遍，滚到哪就丢了
    for (const v of want) {
      let el = was.get(v[0])
      if (v[1] === '#') { if (!el) el = document.createTextNode(v[2]); else if (el.data !== v[2]) el.data = v[2] } else {
        if (!el) { el = document.createElement(v[1]); el._a = {} }
        const a = v[2], b = el._a
        for (const k in b) if (!(k in a)) el.removeAttribute(k)
        for (const k in a) if (a[k] !== b[k]) el.setAttribute(k, a[k])
        el._a = a
      }
      now.set(v[0], el)
      const next = prev ? prev.nextSibling : par.firstChild; if (next !== el) par.insertBefore(el, next)
      prev = el; if (v[1] !== '#') patch(el, v[3])
    }
    was.forEach((el, k) => { if (now.get(k) !== el) el.remove() }); par._k = now
  }
  // 这一帧真的看得见吗
  const seen = (el) => {
    if (!el || getComputedStyle(el).visibility !== 'visible') return false
    let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none') return false; o *= +s.opacity }
    return o > 0.01
  }
  const solid = (e) => { let o = 1; const s = getComputedStyle(e); if (s.visibility !== 'visible') return false; for (let p = e; p && p.nodeType === 1; p = p.parentElement) o *= +getComputedStyle(p).opacity; const m = /rgba?\(([^)]+)\)/.exec(s.backgroundColor), p = m[1].split(/[ ,/]+/), al = p.length > 3 ? +p[3] : 1; return al * o >= 0.99 }
  const shown = (el) => {   // 屏上九个点，有一个点上面没有不透明的东西盖着就算
    if (!seen(el)) return false
    const r = el.getBoundingClientRect(), x0 = Math.max(0, r.left), x1 = Math.min(innerWidth, r.right), y0 = Math.max(0, r.top), y1 = Math.min(innerHeight, r.bottom); if (x1 <= x0 || y1 <= y0) return false
    for (const fy of [0.15, 0.5, 0.85]) for (const fx of [0.15, 0.5, 0.85]) {
      let open = true
      for (const e of document.elementsFromPoint(x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy)) { if (e === el || el.contains(e)) break; if (e.contains(el)) continue; if (solid(e)) { open = false; break } }
      if (open) return true
    }
    return false
  }
  const $ = (s) => document.querySelector(s)
  // 接头要量的：章名那一行（封面上的、走着的、故事页的）、第一段各在哪；故事页的天气还剩几成；地图露没露
  const alpha = (el) => { if (!el || getComputedStyle(el).visibility !== 'visible') return 0; let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o }
  const box = (el, by) => { if (el) el = document.createTreeWalker(el, 4).nextNode(); const root = el; el = el && el.parentElement; const a = alpha(el); if (a < (by || 0.02)) return null; const r = document.createRange(); r.selectNodeContents(root); const b = r.getBoundingClientRect(); return b.width ? [b.left, b.top, b.height, a].map((v) => +v.toFixed(2)) : null }
  const seam = () => {
    const gate = $('.cf--gate'), veil = $('.ch-cin__veil'), sky = $('.wfx') || $('.look-city') || $('.pw-bg'), g = alpha(gate), map = $('.op')
    return [box($('.chh__t')), box($('.ch-cin__keep')), box($('.cf__ctl')), box($('.cf__ct')), +(gate ? g : 0).toFixed(2), sky ? +(alpha(sky) * (1 - (veil ? alpha(veil) : 0))).toFixed(2) : -1, map ? +alpha(map).toFixed(2) : 0, +alpha($('.op2__go')).toFixed(2), [...document.querySelectorAll('.nxd, .dice-stage .rp, .s-pages-playrun-components-run-pet-index > *')].some((e) => shown(e)) ? 1 : 0]
  }
  // 门上的画布：同一份绘制代码在 node 里跑，一笔一笔送过来照着画
  const held = {}, real = (v) => (v && v.$ ? held[v.$] : v)
  window.DRAW = (ops) => ops.forEach((o) => { try {
    if (o[0] === 'new') { held[o[1]] = document.createElement('canvas'); held[o[1]].width = o[2]; held[o[1]].height = o[3] } else if (o[0] === 'img') { const m = new Image(); m.src = o[2]; held[o[1]] = m } else if (o[0] === 'pen') held[o[1]] = (o[2] === 'cf' ? $('canvas#cf') : held[o[2]]).getContext('2d')
    else if (o[0] === 'size') { const c = o[1] === 'cf' ? $('canvas#cf') : held[o[1]]; if (c) c[o[2]] = o[3] } else if (o[0] === 'set') held[o[1]][o[2]] = real(o[3]); else { const r = held[o[1]][o[2]](...o[3].map(real)); if (o[4]) held[o[4]] = r }
  } catch (e) {} })
  window.LOG = []; window.NOW = {}
  window.PATCH = (v, now) => { patch(root, v); window.NOW = now }
  const tick = () => {
    const stage = $('.chfull__stage')
    window.LOG.push([Date.now(), window.NOW.layer, window.NOW.order, window.NOW.enter, shown(stage) ? 1 : 0, shown($('.fx-story__hd')) ? 1 : 0, stage && shown(stage.querySelector('.chh')) ? 1 : 0, stage && [...stage.querySelectorAll('.ch-cin__hide, .ch-route')].some(shown) ? 1 : 0, $('.st-boot') ? 1 : 0].concat(seam()))
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.RECTS = (list) => list.map(({ s, all }) => { const f = (e) => { const r = e.getBoundingClientRect(); return { id: e.id, dataset: Object.assign({}, e.dataset), left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, scrollTop: e.scrollTop, scrollLeft: 0, scrollHeight: e.scrollHeight } }; if (s === 'viewport') return { scrollTop: 0, scrollLeft: 0, left: 0, top: 0, width: innerWidth, height: innerHeight, right: innerWidth, bottom: innerHeight }; if (all) return [...document.querySelectorAll(s)].map(f); const e = $(s); return e ? f(e) : null })
}
/** 只记不画的画布：画了什么一条条记下，send 收走 */
function recorder(send) {
  let n = 0, list = [], due = false
  const say = (...o) => { list.push(o); if (!due) { due = true; setImmediate(() => { due = false; const l = list; list = []; send(l) }) } }
  const ref = (v) => (v && v.$ ? { $: v.$ } : v), made = (f) => Object.assign(f || {}, { $: 'o' + (++n) })
  const pen = (of) => { const p = made(); say('pen', p.$, of); return new Proxy(p, { get: (t, k) => (k === '$' ? t.$ : k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : k === 'getImageData' || k === 'createImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) } } : k === 'putImageData' ? () => {} : (...a) => { const r = /^create|^getTransform/.test(String(k)) ? made({ addColorStop: (x, c) => say('call', r.$, 'addColorStop', [x, c]) }) : null; say('call', t.$, k, a.map(ref), r && r.$); return r }), set: (t, k, v) => { t[k] = v; say('set', t.$, k, ref(v)); return true } }) }
  const canvas = (id, w, h) => { let W = w, H = h, c2 = null; return { $: id, get width() { return W }, set width(v) { W = v; say('size', id, 'width', v) }, get height() { return H }, set height(v) { H = v; say('size', id, 'height', v) }, getContext: () => c2 || (c2 = pen(id)), createImage: () => { const m = made({ width: 800, height: 1000 }); let s = ''; Object.defineProperty(m, 'src', { get: () => s, set: (v) => { s = v; if (v) { say('img', m.$, v); setTimeout(() => m.onload && m.onload(), 30) } } }); return m }, requestAnimationFrame: (f) => setTimeout(f, 33), cancelAnimationFrame: clearTimeout, toDataURL: () => '' } }
  return { main: () => canvas('cf', 0, 0), off: (w, h) => { const c = canvas('o' + (++n), w, h); say('new', c.$, w, h); return c } }
}
const BASE = 'html,body{margin:0;height:100%;overflow:hidden;background:#000}#app *{pointer-events:auto!important}#app{position:absolute;inset:0;overflow:hidden}wx-c{display:inline}img[data-fit=aspectFill]{object-fit:cover}img[data-fit=aspectFit]{object-fit:contain}img[data-fit=widthFix]{height:auto}img{max-width:none}[hidden]{display:none!important}.chfull__scroll{overflow-y:scroll;scrollbar-width:none}'
module.exports = { recorder, tree, style, browser, BASE, PLAY, X, load }
