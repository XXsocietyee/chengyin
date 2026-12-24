'use strict'
// 在网页里跑，页面自己的代码之前装上：路线图在动的时候（走着，或者正在收拢）数一数不许做的几样。和 enter-smooth/count.js 同一条规矩
{
  const M = (window.MOVED = { hits: [], still: 0 })
  const phase = () => { const c = window.SEAM && window.SEAM.c, m = c && c.selectComponent('#run-map'), j = m && m._job; if (!j || !j.film || j.t <= 0 || (j.again && !m.data.ready)) return ''; return j.out >= 0 ? 'gone' : j.over ? '' : 'walk' }
  const who = () => ((new Error().stack || '').split('\n').slice(3).map((l) => (/at (?:async )?(?:Object\.|Array\.)?([^ ]+) /.exec(l) || [])[1]).filter((n) => n && n !== 'new').slice(0, 6).join(' < '))
  const hit = (what, size) => { const k = phase(); if (k) M.hits.push({ what, k, size: size || 0, who: who() }); else M.still += 1 }
  const wrap = (o, name, look) => { const f = o[name]; o[name] = function (...a) { const s = look(a, this); if (s !== false) hit(name, s); return f.apply(this, a) } }
  const G = WebGLRenderingContext.prototype
  wrap(CanvasRenderingContext2D.prototype, 'getImageData', (a) => a[2] * a[3]); wrap(G, 'readPixels', (a) => a[2] * a[3])
  wrap(G, 'texImage2D', (a) => (a.length > 6 ? (a[8] ? a[3] * a[4] : false) : a[5].width * a[5].height)); wrap(G, 'texSubImage2D', (a) => (a.length > 7 ? a[4] * a[5] : a[6].width * a[6].height)); wrap(G, 'compileShader', () => 0); wrap(G, 'linkProgram', () => 0)
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { get: src.get, set(v) { if (v && !/^data:image\/svg/.test(v)) hit('image.src', String(v).slice(0, 80)); src.set.call(this, v) } })
  const el = document.createElement.bind(document); document.createElement = (n, o) => { if (n === 'canvas') hit('createOffscreenCanvas'); return el(n, o) }
}
