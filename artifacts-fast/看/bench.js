'use strict'
/* 四套进场每一格画多久。不开整页，只开进场自己的两块画布，票夹是画的样例。
   用法：ENTER_ART=<素材目录> [ENTER_DIR=<另一份 enter 目录>] node bench.js 外观 cpu|gpu|check|shot 输出目录 [毫秒,毫秒…]
     cpu  处理器降速 6 倍，每 16.7 毫秒一格，只算脚本占住多久。真画的那几句换成空的：软件显卡会抢处理器，量不准
     gpu  不降速，画完等显卡真的画完再停表。这里是软件显卡，绝对数比手机大得多，只看改前改后的比例
     check 自动检查：上面两样各跑一遍，超了就红（退出码 1）。显卡那一项和同一台机器上一段固定的活比，换机器也能用；标准见 MOST
     shot 指定的毫秒各存一张，不丢精度，拿来逐点比 */
const fs = require('fs'), path = require('path'), X = path.join(__dirname, '../../chengyinhub-xcx'), D = path.join(X, 'scripts/dice-shot')
const { launch, openPage, SITE } = require(path.join(D, 'browser.js')), { bundle } = require(path.join(D, 'bundle.js'))
const DIR = path.resolve(process.env.ENTER_DIR || path.join(X, 'subpackagePass/enter')), ART = path.resolve(process.env.ENTER_ART), [look, mode, out, list] = process.argv.slice(2)
const FILE = { paper: 'paper.js', surv: 'survival.js', cyber: 'cyber.js', star: 'star.js' }, W = 390, H = 844, K = 1.5
/* 脚本：降速 6 倍也不许过 16 毫秒。显卡：最长一格是「固定的活」的几倍，留了两成五的余地 */
const CPU = 16, MOST = { paper: 1.55, surv: 2.65, cyber: 1.05, star: 2.1 }
/* 固定的活：同样大的一屏，每点算 200 次正弦 */
const REF = `window.ref = () => { const c = document.createElement('canvas'); c.width = 585; c.height = 1266; const gl = c.getContext('webgl'), p = gl.createProgram(); [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, 'precision highp float;void main(){float s=gl_FragCoord.x;for(int i=0;i<200;i++)s=sin(s+gl_FragCoord.y);gl_FragColor=vec4(s);}']].forEach(([k, q]) => { const x = gl.createShader(k); gl.shaderSource(x, q); gl.compileShader(x); gl.attachShader(p, x) }); gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const u = new Uint8Array(4), v = []; for (let i = 0; i < 7; i++) { const s = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, u); v.push(performance.now() - s) } return v.sort((a, b) => a - b)[3] }\n`
const LAB = REF + `window.lab = async (look, W, H, D) => {
  const pic = (s) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error(s)); i.src = s }), make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
  const [art, big, die] = await Promise.all([pic('/art/assets/sample/s1.jpg'), pic('/art/pet/' + (look === 'star' ? 'talk' : 'idle') + '.webp'), pic('/art/assets/in/paper/dice-default.webp')])
  const pv = make(2880, 0); pv.height = look === 'star' ? 3 * 381 : 1524; pv.getContext('2d').drawImage(big, 0, 0, 2880, pv.height)
  const pet = await pic(URL.createObjectURL(await new Promise((f) => pv.toBlob(f, 'image/webp', .88)))); await pet.decode(); pv.getContext('2d').drawImage(pet, 0, 0)   // 和小程序一样给图片，不给画布；先解好码
  const pc = make(W * D, H * D), x = pc.getContext('2d'); x.scale(D, D)
  let g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#33405e'); g.addColorStop(1, '#3e2a2e'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const b0 = { id: 'card0', x: 45, y: 206.7, w: 300, h: 449.8, r: 28 }, s = 312.5; x.drawImage(art, b0.x, b0.y, b0.w, b0.h); x.globalAlpha = .6; x.drawImage(art, b0.x - s, b0.y, b0.w, b0.h); x.drawImage(art, b0.x + s, b0.y, b0.w, b0.h); x.globalAlpha = 1
  x.fillStyle = '#fff'; x.font = '26px sans-serif'; x.fillText('SAMPLE 样例票', 70, 600); x.font = '17px sans-serif'; x.fillText('票夹', 180, 70); x.fillText('<', 26, 70); x.fillRect(100, 740, 190, 46); x.fillStyle = '#111'; x.fillText('开始游戏', 160, 768)
  const box = (id, x, y, w, h) => ({ id, x, y, w, h }), boxes = [b0, box('card1', b0.x - s, b0.y, 300, 449.8), box('card2', b0.x + s, b0.y, 300, 449.8), box('title', 178, 50, 40, 26), box('back', 20, 50, 24, 26), box('go', 100, 740, 190, 46)]
  const page = { canvas: pc, w: W, boxes, sides: [{ canvas: art, x: -270, y: 230, w: 270, h: 405, r: 16 }, { canvas: art, x: 390, y: 230, w: 270, h: 405, r: 16 }] }, rest = () => new Promise((f) => setTimeout(f, 0))
  const maps = {}; if (KIT.FILES) for (const n in KIT.FILES) maps[n] = await pic('/online/' + KIT.FILES[n])
  const F0 = 603, hz = 249.4, dist = (v) => 9.6 * F0 / (200 + (H - 350) * v - hz), dd = [dist(.93), dist(.4) - 5], bx = [0, 1].map((i) => { const u = F0 / dd[i], w = (i ? 6.78 : 5) * u, X = i ? W * dd[1] / F0 * .25 : 0; return { d: dd[i], x: W / 2 + X * u - w / 2, y: hz + (9.6 - (i ? 2.183 : 1.629)) * u - w / 2, w, h: w } }), uv = [[0, 0, .625, 1], [656 / 1024, 0, 1016 / 1024, .5625]]
  const c = STUFF_CELL(look === 'star' ? 'talk' : 'idle', pet, look === 'star' ? 24 : 32)
  const o = (gl) => ({ gl, w: W, h: H, W, H, dpr: D, make, rest, page, at: [195, 431.6], maps, pal: 'default', seed: 7, buddy: c, die: look === 'paper' ? { img: die } : look === 'cyber' ? { img: die, near: [0, 0, .625, 1], far: [.6406, 0, .3516, .5625] } : [1, 0].map((i) => ({ src: die, box: bx[i], uv: uv[i] })) })
  const one = () => { const cv = make(W * D, H * D); return { cv, gl: cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true }) } }, A = one(), B = one(), L = { A, B, front: await KIT.front(o(A.gl)), back: await KIT.back(o(B.gl)) }
  L.at = (t) => { const f = t < KIT.HAND; (f ? L.front : L.back).draw(t, t); return f ? A : B }
  L.end = (q) => { const u = new Uint8Array(4); q.gl.readPixels(0, 0, 1, 1, q.gl.RGBA, q.gl.UNSIGNED_BYTE, u) }
  for (let t = 0; t < KIT.MS; t += 700) L.end(L.at(t))
  L.dry = () => { const G = WebGLRenderingContext.prototype; G.drawArrays = G.drawElements = G.clear = function () {} }; window.L = L; return { MS: KIT.MS, HAND: KIT.HAND }
}
window.STUFF_CELL = (name, img, frames) => { const w = img.width / 8, h = 381, b = { img, url: name, src: img, cols: 8, w, h, frames, live: null, now: null }
  b.cell = (x, size, f, was) => { const key = '' + f; if (key === was) return was; const k = size / (w * 7 / 6); x.clearRect(0, 0, size, size); x.save(); x.translate(size / 2, size / 2); x.drawImage(img, f % 8 * w, Math.floor(f / 8) * h, w, h, -w * k / 2, -h * k / 2, w * k, h * k); x.restore(); return key }
  b.frame = () => -1; if (name === 'talk') { b.w = w * 4 / 3; b.h = h * 4 / 3 } return b }`
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const b = await launch(), html = '<!doctype html><script>' + bundle(path.join(DIR, FILE[look]), 'KIT').replace(/<\/script/g, '<\\/script') + '\n' + LAB + '</script>'
  const P = await openPage(b, { w: 300, h: 300, scale: 1, mounts: { '/e.html': html, '/art': ART, '/online': path.join(__dirname, '../../artifacts-enter/surv/online') } }), pg = P.page
  await pg.goto(SITE + '/e.html'); const { MS, HAND } = await pg.evaluate(([l, w, h, k]) => window.lab(l, w, h, k), [look, W, H, K]); if (P.errors.length) throw new Error(P.errors.join('\n'))
  if (mode === 'shot') { for (const t of list.split(',').map(Number)) fs.writeFileSync(path.join(out, `${look}-${String(t).padStart(4, '0')}.png`), Buffer.from(await pg.evaluate((q) => window.L.at(q).cv.toDataURL().split(',')[1], t), 'base64')) } else {
    const bad = []
    for (const m of mode === 'check' ? ['gpu', 'cpu'] : [mode]) {   // cpu 会把画的那几句换空，放后面
      const ref = m === 'gpu' ? await pg.evaluate(() => window.ref()) : 0, gpu = m === 'gpu'
      if (!gpu) { const c = await pg.context().newCDPSession(pg); await c.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await pg.evaluate(() => window.L.dry()) }
      const rows = []; for (const [a, z] of [[0, HAND], [HAND, MS]]) rows.push(...await pg.evaluate(async ([a, z, gpu]) => { const v = [], d = gpu ? 250 : 1000 / 60; for (let t = a; t < z; t += d) { let m = 1e9; for (let r = 0; r < (gpu ? 2 : 1); r++) { if (gpu) window.L.end(window.L.at(t)); await new Promise((f) => setTimeout(f, 0)); const s = performance.now(), q = window.L.at(gpu ? t + 1 : t); if (gpu) window.L.end(q); m = Math.min(m, performance.now() - s); if (!gpu) window.L.end(q) } v.push([Math.round(t), +m.toFixed(1)]) } return v }, [a, z, gpu]))
      fs.writeFileSync(path.join(out, `${look}-${m}.json`), JSON.stringify({ ref: +ref.toFixed(1), rows }))
      for (const [n, f] of [['票夹那半', (t) => t < HAND], ['故事页那半', (t) => t >= HAND]]) { const v = rows.filter((r) => f(r[0])).map((r) => r[1]).sort((x, y) => x - y), w = (x) => gpu ? x + '（' + (x / ref).toFixed(2) + ' 倍）' : x; console.log(look, m, n, '平均', w(+(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)), '最长', w(v[v.length - 1]), v.length + '格') }
      if (gpu) console.log(rows.map((r) => r.join(':')).join(' '))
      const top = rows.reduce((x, y) => (y[1] > x[1] ? y : x)); if (mode === 'check' && (gpu ? top[1] / ref > MOST[look] : top[1] > CPU)) bad.push(`${m} 第 ${top[0]} 毫秒那一格 ${gpu ? (top[1] / ref).toFixed(2) + ' 倍，最多 ' + MOST[look] : top[1] + ' 毫秒，最多 ' + CPU}`)
    }
    if (mode === 'check') { console.log(bad.length ? '不过' : '过', look, bad.join('；')); process.exitCode = bad.length ? 1 : 0 }
  }
  if (P.errors.length) throw new Error(P.errors.join('\n')); await b.close()
})().catch((e) => { console.error(look, mode, e.message.slice(0, 1500)); process.exit(1) })
