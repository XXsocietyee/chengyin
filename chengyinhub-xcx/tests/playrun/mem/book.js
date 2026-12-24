'use strict'
// 账本：假的 wx 给每块画布、每张图、每个 WebGL 对象、每段声音、每个监听、每个 setInterval 记一笔，走完一趟看还剩什么。
// 画布按「宽 × 高 × 4 字节」算，缩到 1×1 就是还了；图从取下来算到 src 清空；WebGL 的东西从 create 算到 delete，画笔算到 loseContext。
// 还掉的又拿来画也记下来（used）：还早了，屏上就会空一块。
const BIG = 64, MB = 1048576   // 8×8 以下的不算：量字、垫底用的
const PLACE = /pages\/(play|playrun|playkit)\/|subpackage/
function where() {
  const l = new Error().stack.split('\n').slice(2).map((s) => /\/chengyinhub-xcx\/((?:pages|subpackage)[^)]*?):(\d+):\d+/.exec(s)).filter((m) => m && PLACE.test(m[1]) && !/core\/canvas\.js|\/test\//.test(m[1]))
  return l.length ? l[0][1].replace(/^pages\//, '') + ':' + l[0][2] : '?'
}
const px = (n) => Math.max(0, Math.floor(Number(n) || 0))

function createBook() {
  const all = new Set(), used = [], ears = new Map(), beats = new Set(), sounds = new Set()
  let peak = 0, at = null, scene = '', marks = new Map(), quiet = false
  const bytes = () => { let n = 0; all.forEach((o) => { n += o.bytes }); return n }
  function weigh() {
    if (quiet) return
    const n = bytes(), m = marks.get(scene) || { bytes: 0, list: [] }
    if (n > m.bytes) { m.bytes = n; m.list = list(); marks.set(scene, m) }
    if (n > peak) { peak = n; at = scene }
  }
  const list = () => [...all].filter((o) => o.bytes > BIG * 4).map((o) => ({ what: o.what, size: o.size, mb: Math.round(o.bytes / MB * 100) / 100, by: o.by })).sort((a, b) => b.mb - a.mb)

  /* ---------- 图 ---------- */
  function image(by) {
    const im = { onload: null, onerror: null, width: 0, height: 0 }; let src = '', turn = 0
    const rec = { what: '图', by, bytes: 0, size: '', o: im }
    Object.defineProperty(im, 'src', { get: () => src, set(v) {
      src = String(v || ''); turn += 1; const mine = turn
      if (!src) { im.gone = rec.bytes > 0 || im.gone; im.width = im.height = 0; rec.bytes = 0; all.delete(rec); return }
      im.gone = false; all.add(rec); rec.size = src.split('/').pop().slice(-40); rec.bytes = BIG * 4 + 1   // 还在取的也占着
      setTimeout(() => { if (mine !== turn) return; im.width = 960; im.height = 762; rec.bytes = 960 * 762 * 4; weigh(); if (im.onload) im.onload() }, 40)
    } })
    return im
  }

  /* ---------- 二维画笔：什么都收下；贴图时看一眼是不是已经还掉的 ---------- */
  const fill = { addColorStop() {} }
  function pen2d(cv, by) {
    const own = {}, fns = {
      drawImage(q) { if (!q || q.gone) used.push(by + ' 画了还掉的' + (q && q.src !== undefined ? '图' : '画布') + '，在 ' + where()) },
      getImageData: (x, y, w, h) => { const d = new Uint8ClampedArray(px(w) * px(h) * 4).fill(255); return { width: px(w), height: px(h), data: d } },
      createImageData: (w, h) => ({ width: px(w), height: px(h), data: new Uint8ClampedArray(px(w) * px(h) * 4) }),
      measureText: (t) => { const z = Number((/([\d.]+)px/.exec(own.font) || [0, 10])[1]); return { width: [...String(t)].length * z, actualBoundingBoxAscent: z * 0.8, actualBoundingBoxDescent: z * 0.2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: z } },
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      createLinearGradient: () => fill, createRadialGradient: () => fill, createPattern: (q) => { if (q && q.gone) used.push(by + ' 拿还掉的铺底'); return fill },
    }
    return new Proxy(own, { get: (_, k) => (k in own ? own[k] : k === 'canvas' ? cv : fns[k] || (fns[k] = () => undefined)), set: (_, k, v) => { own[k] = v; return true } })
  }

  /* ---------- WebGL：对象一个个记，丢了的画笔再用就记下来 ---------- */
  const ENUM = { FLOAT: 5126, FLOAT_VEC2: 35664, FLOAT_VEC3: 35665, FLOAT_VEC4: 35666, FLOAT_MAT3: 35675, FLOAT_MAT4: 35676, SAMPLER_2D: 35678, RGBA: 6408, RGB: 6407, LUMINANCE: 6409, LUMINANCE_ALPHA: 6410 }
  const PER = { 6408: 4, 6407: 3, 6409: 1, 6410: 2 }
  function pen3d(cv, by) {
    const me = { what: 'WebGL 画笔', by, bytes: BIG * 4 + 1, size: '' }; all.add(me)
    let lost = false, tex = null, buf = null
    const own = (what) => { if (lost) used.push(by + ' 拿丢了的画笔做' + what + '，在 ' + where()); const r = { gl: me, what: 'GL ' + what, by: where(), bytes: BIG * 4 + 1, size: '' }; all.add(r); return { r } }
    const kill = (q) => { if (q && q.r) { q.r.bytes = 0; all.delete(q.r) } }
    const fns = {
      isContextLost: () => lost, getError: () => 0, getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderParameter: () => true,
      getProgramParameter: (p, a) => (a === 'LINK_STATUS' ? true : 0), getAttribLocation: () => 0, getUniformLocation: () => ({}),
      getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext() { lost = true; me.bytes = 0; all.delete(me); [...all].forEach((r) => { if (r.gl === me) all.delete(r) }) } } : {}),
      createShader: () => own('着色器'), deleteShader: kill, createProgram: () => own('程序'), deleteProgram: kill,
      createTexture: () => own('贴图'), deleteTexture: kill, createBuffer: () => own('缓冲'), deleteBuffer: kill, createFramebuffer: () => own('帧'), deleteFramebuffer: kill, createRenderbuffer: () => own('渲染缓冲'), deleteRenderbuffer: kill,
      bindTexture(_, t) { tex = t }, bindBuffer(_, b) { buf = b },
      texImage2D(...a) {
        const q = a[a.length - 1], raw = a.length > 6, w = raw ? a[3] : q.width, h = raw ? a[4] : q.height
        if (!raw && q.gone) used.push(by + ' 拿还掉的做贴图，在 ' + where())
        if (tex) { tex.r.bytes = Math.max(BIG * 4 + 1, px(w) * px(h) * (PER[a[2]] || 4)); tex.r.size = w + '×' + h; weigh() }
      },
      copyTexImage2D(...a) { if (tex) { tex.r.bytes = a[5] * a[6] * 4; tex.r.size = a[5] + '×' + a[6]; weigh() } },
      bufferData(_, d) { if (buf) buf.r.bytes = Math.max(BIG * 4 + 1, d && d.byteLength || Number(d) || 0) },
      readPixels() {},
    }
    return new Proxy({}, { get: (_, k) => (k in fns ? fns[k] : k in ENUM ? ENUM[k] : /^[A-Z][A-Z_0-9]+$/.test(String(k)) ? k : () => 0) })
  }

  /* ---------- 画布 ---------- */
  function canvas(o, by) {
    let w = px(o.width), h = px(o.height), pen = null, kind = '', deep = 1
    const rec = { what: o.node ? '画布' : '离屏画布', by: by || where(), bytes: 0, size: '' }
    const c = {
      get width() { return w }, set width(v) { w = px(v); set() }, get height() { return h }, set height(v) { h = px(v); set() },
      getContext(t, q) { if (kind && kind !== t) return null; if (!kind && t === 'webgl' && o.type === 'webgl') { deep = q && q.antialias === false ? 3 : 9; set() } kind = t; if (o.type === 'webgl' ? t !== 'webgl' : t !== '2d') return null; pen = pen || (t === 'webgl' ? pen3d(c, rec.by) : pen2d(c, rec.by)); return pen },
      createImage: () => image(where()), toDataURL: () => 'data:image/png;base64,AAA',
      requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 16), cancelAnimationFrame: (i) => clearTimeout(i),
    }
    /* WebGL 的按估的算：开了抗锯齿是颜色、深度各 4 份再加屏上一份；没开是颜色、深度、屏上各一份。真机各家不一样 */
    function set() {
      const n = w * h, was = rec.bytes; rec.bytes = n > BIG ? n * 4 * (o.type === 'webgl' ? deep : 1) : 0; rec.size = w + '×' + h
      if (rec.bytes) { all.add(rec); c.gone = false; if (rec.bytes > was) weigh() } else { if (was) c.gone = true; all.delete(rec) }
    }
    if (!o.node) delete c.requestAnimationFrame   // 离屏的没有自己的帧
    set(); return c
  }

  /* ---------- 声音、监听、定时 ---------- */
  function sound() { const by = where(), a = {}; sounds.add(a); a.by = by; ['play', 'pause', 'stop', 'seek'].forEach((k) => { a[k] = () => {} }); a.destroy = () => sounds.delete(a); return new Proxy(a, { get: (o, k) => (k in o ? o[k] : /^(on|off)/.test(String(k)) ? () => {} : undefined) }) }
  const listen = (w) => {
    const names = new Set(['AccelerometerChange', 'DeviceMotionChange', 'CompassChange', 'NetworkStatusChange', 'Error', 'MemoryWarning', 'LocationChange', 'LocationChangeError', 'KeyboardHeightChange', 'WindowResize'])
    names.forEach((n) => {
      const L = new Map(); ears.set(n, L)
      w['on' + n] = (f) => { L.set(f, where()) }; w['off' + n] = (f) => { if (f) L.delete(f); else L.clear() }
    })
    ;['Accelerometer', 'Compass', 'DeviceMotionListening'].forEach((n) => { w['start' + n] = w['stop' + n] = (q) => { if (q && q.success) q.success({}) } })
  }
  const raw = { set: global.setInterval, clear: global.clearInterval }
  function clocks() {
    global.setInterval = (f, ms, ...a) => { const by = where(), id = raw.set(f, ms / 10, ...a); if (by !== '?') beats.add(Object.assign(id, { by })); return id }
    global.clearInterval = (id) => { beats.delete(id); raw.clear(id) }
  }
  let n = 0
  function files(w) { w.canvasToTempFilePath = (o) => { if (o.canvas && o.canvas.gone) used.push('存了一张还掉的画布，在 ' + where()); setTimeout(() => { const r = { tempFilePath: 'wxfile://tmp_' + (n += 1) + '.png' }; if (o.success) o.success(r); if (o.complete) o.complete(r) }, 30) } }

  return {
    canvas, image, used, list, marks,
    /** 装进 wx */
    into(w) { w.createOffscreenCanvas = (o) => canvas(o); w.createInnerAudioContext = sound; listen(w); files(w); clocks(); return w },
    scene(s) { if (s !== scene) { scene = s; weigh() } }, get peak() { return { mb: peak / MB, at } },
    /** 还没还的，一样一行；同一处的并成一行 */
    left() {
      const m = new Map(), put = (k, b) => { const o = m.get(k) || { n: 0, b: 0 }; o.n += 1; o.b += b || 0; m.set(k, o) }
      all.forEach((o) => { if (o.bytes) put(o.what + ' ' + o.by + (o.what === '图' ? ' ' + o.size : ''), o.bytes) })
      sounds.forEach((s) => put('声音 ' + s.by)); beats.forEach((t) => put('定时 ' + t.by)); ears.forEach((L, k) => L.forEach((by) => put('监听 ' + k + ' ' + by)))
      return [...m].map(([k, o]) => k + ' ×' + o.n + (o.b > MB / 100 ? ' ' + (o.b / MB).toFixed(2) + 'MB' : ''))
    },
    get mb() { return bytes() / MB }, get files() { return n },
  }
}
module.exports = { createBook, MB }
