'use strict'
// 在网页里跑，页面自己的代码还没来之前装上：把动画里不许做的几样都包一层，数「在动」的时候做了几次、是谁做的。
// 在动 = 票夹前半演着，或者游戏页后半已经离开交接那一格、那一层还没撤。
// 动画里每格都要改的 uniform、顶点不算；开一张空贴图（没有内容）也不算传图，只记在 blank 里。
window.COUNT = function COUNT() {
  const now = performance.now.bind(performance), M = (window.MOVED = { hits: [], frames: [], still: 0, marks: [] })
  let hand = null
  const phase = () => {
    const P = window.WX && window.WX.PAGES, p = P && P.length && P[P.length - 1].self, e = p && p._enter
    if (!e) { hand = null; return '' }
    if (/signup/.test(p.route)) { hand = null; return e.busy && e.t > 0 ? 'front' : '' }
    if (!p.data.enterIn || !p.data.enterIn.on) return ''
    if (hand === null) hand = e.t
    return e.t > hand + 0.5 ? (e.landed ? 'land' : 'back') : ''
  }
  window.PHASE = phase
  const who = () => ((new Error().stack || '').split('\n').slice(3).map((l) => (/at (?:Object\.|Array\.)?([^ ]+) /.exec(l) || [])[1]).filter((n) => n && !/^(new|async|eval)$/.test(n)).slice(0, 7).join(' < '))
  const hit = (what, size) => { const k = phase(); if (k) M.hits.push({ what, k, size: size || 0, who: who() }); else M.still += 1 }
  const wrap = (o, name, look) => { const f = o[name]; o[name] = function (...a) { const s = look(a, this); if (s !== false) hit(name, s); return f.apply(this, a) } }
  const C = CanvasRenderingContext2D.prototype, G = WebGLRenderingContext.prototype
  wrap(C, 'getImageData', (a) => a[2] * a[3])
  wrap(G, 'readPixels', (a) => a[2] * a[3])
  wrap(G, 'texImage2D', (a) => (a.length > 6 ? (a[8] ? a[3] * a[4] : false) : a[5].width * a[5].height))
  wrap(G, 'texSubImage2D', (a) => (a.length > 7 ? a[4] * a[5] : a[6].width * a[6].height))
  wrap(G, 'compileShader', () => 0)
  wrap(G, 'linkProgram', () => 0)
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  Object.defineProperty(HTMLImageElement.prototype, 'src', { get: src.get, set(v) { if (v && !/^data:image\/svg/.test(v)) hit('image.src', String(v).slice(0, 90)); src.set.call(this, v) } })
  // wx 和 setData 在小运行时里，等它有了再包
  window.HOOK = () => {
    const wx = window.WX, off = wx.createOffscreenCanvas
    wx.createOffscreenCanvas = (...a) => { hit('createOffscreenCanvas', (a[0].width || a[0]) * (a[0].height || a[1])); return off.apply(wx, a) }
    wx.__off = off
  }
  window.WATCH = (inst) => {
    const s = inst.self, f = s && s.setData
    if (!f || s.__counted) return
    s.__counted = 1
    s.setData = (patch, cb) => { const n = JSON.stringify(patch || {}).length; if (n > 2048) hit('setData', n); return f.call(s, patch, cb) }
  }
}
window.COUNT()
// 进场自己打的点（[cy-enter]），收着给外面看
window.TAPE = []
{ const f = console.info; console.info = (...a) => { if (a[0] === '[cy-enter]') window.TAPE.push(a[1]); f.apply(console, a) } }
