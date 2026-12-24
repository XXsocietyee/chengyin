'use strict'
// 星尘前半：同一毫秒「有扩展 | 没扩展 | 一个扩展都没有」逐点比，存拼图。用法：node star.js 输出目录 [从第几毫秒] [隔几毫秒] [到第几毫秒]
const fs = require('fs'), path = require('path')
const X = path.join(__dirname, '../../chengyinhub-xcx'), E = path.join(X, 'subpackagePass/enter')
const { launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js'))
const NAMES = ['star-shade.js', 'star-gl.js', 'star-lens.js', 'star-front.js']
const out = process.argv[2], [a = 0, d = 200, z = 3400] = process.argv.slice(3).map(Number)
const src = `<!doctype html><body style="margin:0"><script>
const D = {${NAMES.map((n) => `'./${n}': function(module, exports, require){${fs.readFileSync(path.join(E, n), 'utf8')}\n}`).join(',')}}, M = {}
const need = (n) => { if (!M[n]) { M[n] = { exports: {} }; D[n](M[n], M[n].exports, need) } return M[n].exports }
const HAVE = ['OES_standard_derivatives','OES_texture_float','OES_texture_float_linear','EXT_texture_filter_anisotropic','OES_vertex_array_object','WEBGL_depth_texture','OES_element_index_uint','ANGLE_instanced_arrays','EXT_blend_minmax']
const LIST = { full: null, phone: HAVE, bare: ['OES_standard_derivatives'] }
const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
function sample() {   // 样例票夹：三张票、标题、按钮，有细字有大色块
  const W = 390, H = 844, k = 1.6, cv = make(W * k, H * k), x = cv.getContext('2d'); x.scale(k, k)
  let g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#33405e'); g.addColorStop(1, '#5e3a2e'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const card = (b, c) => { g = x.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); c.forEach((q, i) => g.addColorStop(i / (c.length - 1), q)); x.fillStyle = g; x.fillRect(b.x, b.y, b.w, b.h) }
  const b0 = { id: 'card0', x: 45, y: 207, w: 300, h: 450 }; card(b0, ['#f3c969', '#c8553d', '#2b4162'])
  x.fillStyle = '#fff'; x.font = '26px sans-serif'; x.fillText('SAMPLE 样例票', 70, 600); x.font = '15px sans-serif'; for (let i = 0; i < 9; i++) x.fillText('line ' + i + ' 0123456789 样例', 70, 240 + i * 24); x.fillText('票夹', 180, 60)
  x.fillRect(100, 740, 190, 46); x.fillStyle = '#111'; x.fillText('开始游戏', 160, 768)
  const s = make(300, 450), y = s.getContext('2d'); y.fillStyle = '#4c8c74'; y.fillRect(0, 0, 300, 450)
  return { canvas: cv, w: W, boxes: [b0], sides: [{ canvas: s, x: -270, y: 230, w: 270, h: 405, r: 16 }, { canvas: s, x: 390, y: 230, w: 270, h: 405, r: 16 }] }
}
const R = {}
async function start() {
  for (const k in LIST) {
    const cv = make(585, 1266), gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }), get = gl.getExtension.bind(gl), has = gl.getSupportedExtensions()
    gl.getExtension = (n) => LIST[k] && !LIST[k].includes(n) ? null : get(n); gl.getSupportedExtensions = () => LIST[k] ? has.filter((n) => LIST[k].includes(n)) : has
    let far = 0, last = performance.now(); const t0 = last
    const half = await need('./star-front.js').front({ gl, w: 390, h: 844, make, page: sample(), rest: () => new Promise((f) => { const n = performance.now(); far = Math.max(far, n - last); setTimeout(() => { last = performance.now(); f() }) }) })
    R[k] = { cv, gl, half }; console.log(k, 'soft=' + half.soft, 'lod=' + half.lod, '备 ' + Math.round(performance.now() - t0) + 'ms 最长一块 ' + Math.round(far) + 'ms', 'err ' + gl.getError())
  }
}
function shot(t) {
  const px = {}, ms = {}
  for (const k in R) { const { gl, half } = R[k], p = px[k] = new Uint8Array(585 * 1266 * 4), t0 = performance.now(); half.draw(t); gl.readPixels(0, 0, 585, 1266, gl.RGBA, gl.UNSIGNED_BYTE, p); ms[k] = Math.round(performance.now() - t0) }
  const cmp = (k) => { let s = 0, m = 0, o = 0, at = 0; const A = px.full, B = px[k]; for (let i = 0; i < A.length; i++) { const e = Math.abs(A[i] - B[i]); s += e; if (e > 3) o++; if (e > m) { m = e; at = i } } return { avg: +(s / A.length).toFixed(3), max: m, over3: +(o / A.length * 100).toFixed(3), at: [(at >> 2) % 585, 1265 - ((at >> 2) / 585 | 0)] } }
  const s = make(585, 422), x = s.getContext('2d'); Object.values(R).forEach((q, i) => x.drawImage(q.cv, i * 195, 0, 195, 422))
  return { t, ms, phone: cmp('phone'), bare: cmp('bare'), jpg: s.toDataURL('image/jpeg', 0.9).split(',')[1] }
}
</script>`
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const b = await launch(), P = await openPage(b, { w: 390, h: 844, scale: 1, mounts: { '/': src } })
  P.page.on('console', (m) => console.log(m.text()))
  await P.page.goto('http://dice.shot/'); await P.page.evaluate('start()')
  let bad = 0
  for (let t = a; t <= z; t += d) { const r = await P.page.evaluate((q) => window.shot(q), t); fs.writeFileSync(path.join(out, String(t).padStart(4, '0') + '.jpg'), Buffer.from(r.jpg, 'base64')); delete r.jpg; if (r.phone.max > 3) bad++; console.log(JSON.stringify(r)) }
  console.log('手机那张单子里差超过 3 级的格数', bad, P.errors); await b.close()
})()
