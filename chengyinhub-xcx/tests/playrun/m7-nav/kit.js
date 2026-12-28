'use strict'
// 真的弹层组件 + 真的页面方法(play-fly openMapPopup、flow-walk _onFlowLocation),画布是假的:记下画了什么。
const path = require('node:path')
const X = path.join(__dirname, '../../..')
const { pageData, ll } = require('./sample.js')

/** 收下每一次画:image 底图 / dots 圆 / texts 字 / lines 折线的点数 */
function canvas(paints) {
  const rec = { image: 0, texts: [], arcs: [], lines: [] }; let n = 0
  const own = { measureText: (t) => ({ width: String(t).length * 12 }), createRadialGradient: () => ({ addColorStop() {} }), drawImage: () => { rec.image += 1 }, fillText: (t) => rec.texts.push(String(t)), arc: (x, y, r) => rec.arcs.push({ x, y, r }), beginPath: () => { n = 0 }, moveTo: () => { n += 1 }, lineTo: () => { n += 1 }, stroke: () => rec.lines.push(n) }
  const ctx = new Proxy(own, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true })
  return { width: 0, height: 0, getContext: () => ctx, createImage: () => { const im = {}; Object.defineProperty(im, 'src', { get: () => im._s, set(v) { im._s = v; if (im.onload) im.onload() } }); return im }, toDataURL: () => { paints.push(rec); return 'data:' + paints.length } }
}

/** 开一页:L 是路线布局(null = 没有路线数据) */
function open({ grid, layout, done = 0, at = null, plain }) {
  const paints = [], opened = []
  global.wx = { createOffscreenCanvas: () => canvas(paints), openLocation() {}, getStorageSync: () => '', setStorageSync() {}, onCompassChange() {}, offCompassChange() {}, stopCompass() {} }
  global.Behavior = global.Behavior || ((d) => d)
  let def; const was = global.Component; global.Component = (d) => { def = d }
  const file = path.join(X, 'pages/playkit/components/map-popup/index.js'); delete require.cache[require.resolve(file)]; require(file); global.Component = was
  const page = Object.assign({}, require(path.join(X, 'tests/helpers/play-acts.js')).ready('play-fly').methods(), require(path.join(X, 'pages/play/utils/flow-walk.js')).methods())
  page.data = Object.assign(pageData(grid, done), plain); page._look = null; page._flyLayout = layout; page._flyFlat = layout && layout.img ? 'd.png' : ''
  page.openStoryMap = () => opened.push('全程地图'); page._distText = () => ''
  let pop = null
  const close = () => { if (!pop) return; const p = pop; pop = null; def.lifetimes.detached.call(p) }
  page.setData = (o, cb) => {
    Object.entries(o).forEach(([k, v]) => { const q = k.split('.'); let t = page.data; while (q.length > 1) t = t[q.shift()]; t[q[0]] = v })
    const m = page.data.mapPopup
    if (m.show && !pop) {
      pop = { data: Object.assign({}, def.data, { look: '', reducedMotion: false, info: m.info }), selectOwnerComponent: () => page, triggerEvent: (n) => { if (n === 'full') page.openMapFull(); else page.closeMapPopup() } }
      pop.setData = (p, f) => { Object.assign(pop ? pop.data : {}, p); shown.push(p); if (f) f() }
      Object.assign(pop, def.methods); def.lifetimes.attached.call(pop); def.observers.info.call(pop, m.info); def.observers['look, info'].call(pop, '', m.info)
    } else if (m.show && 'mapPopup' in o) { pop.data.info = m.info; def.observers.info.call(pop, m.info) } else if (!m.show) close()
    if (cb) cb()
  }
  const shown = []
  const go = (x, y) => { const q = ll(x, y); page._loc = { latitude: q.lat, longitude: q.lng, accuracy: 10 }; page._onFlowLocation() }
  if (at) { const q = ll(at[0], at[1]); page._loc = { latitude: q.lat, longitude: q.lng, accuracy: 10 }; page.data.fmPlayer = q }
  return { page, paints, opened, go, shown, pop: () => pop, view: () => pop && pop.data }
}
/** 让 Promise 走完(定时器是假的) */
const settle = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve() }
module.exports = { X, open, settle }
