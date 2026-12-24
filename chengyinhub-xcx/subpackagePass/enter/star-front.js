'use strict'
// 星尘进场的前半，在票夹页：整页绷住、一圈圈抽进洞里、贴着盘面俯冲、穿过亮环，到 HAND 只剩远处一点灯。
const L = require('./star-lens.js')
const S = require('./star-shade.js')
const { kit, dashes } = require('./star-gl.js')
const { clamp, mix, sm, PI, RD, HAND, NX, NY, FAR } = L

const SPAN = 2.4         // 整页那张图有几个屏宽：页面躺倒以后看得见屏幕外的两张票
const PAGE = 2048, REST_MS = 6
/* 降档，一档比一档省。0 是全开；黑的圆、亮环、光盘绕弯哪一档都不动 */
const GRADE = [
  { q: [1, 0.5], tap: 0, silk: 1, bits: 420 },
  { q: [1, 0.5], tap: 1, silk: 1, bits: 420 },       // 几乎没动的地方，票面少取几次色
  { q: [0.7, 0.42], tap: 1, silk: 1, bits: 420 },    // 画小一圈
  { q: [0.7, 0.42], tap: 1, silk: 0, bits: 420 },    // 光盘细丝少一层
  { q: [0.7, 0.42], tap: 1, silk: 0, bits: 200 },    // 碎光少一半
  { q: [0.5, 0.34], tap: 1, silk: 0, bits: 200 },
]

/** 丝的图：横着是离洞远近，竖着是转一整圈，每根慢慢亮、慢慢暗。能无缝平铺 */
async function threads(rest) {
  const N = 1024, M = 128, r = L.rng(41), P = 9
  let t0 = Date.now()
  const one = async (gap, sh) => {
    const n = Math.round(N / gap), f = new Float32Array(N * M), k = new Float64Array(P)
    for (let i = 0; i < n; i++) {
      const c = (i + r()) * gap, w = gap * (0.16 + r() * 0.3), a = 0.25 + 0.75 * Math.pow(r(), 1.6), from = Math.floor(c - 3 * w), wide = Math.floor(c + 3 * w) - from + 1, line = new Float64Array(wide)
      for (let j = 0; j < P; j++) k[j] = Math.max(0, r() * 1.5 - 0.4)
      for (let x = 0; x < wide; x++) line[x] = Math.exp(-Math.pow((from + x - c) / w, 2)) * sh
      for (let y = 0; y < M; y++) { const u = y / M * P, j = u | 0, q = u - j, e = mix(k[j], k[(j + 1) % P], q * q * (3 - 2 * q)) * a; for (let x = 0; x < wide; x++) f[y * N + (from + x + N) % N] += e * line[x] }
      if (Date.now() - t0 > REST_MS) { await rest(); t0 = Date.now() }
    }
    return f
  }
  const A = await one(5, 0.75), B = await one(13, 0.55), C = await one(60, 0.5), o = new Uint8Array(N * M * 4)
  for (let i = 0; i < N * M; i++) {
    o[i * 4] = clamp(A[i] * (0.45 + C[i]) + B[i] * 0.8 + 0.04, 0, 1) * 255
    o[i * 4 + 1] = clamp(C[i] + 0.2, 0, 1) * 255
    o[i * 4 + 3] = 255
    if (i % N === 0 && Date.now() - t0 > REST_MS) { await rest(); t0 = Date.now() }
  }
  return { data: o, w: N, h: M }
}
/** 封面绕成一圈：从中间到边铺成从里到外；太暗的提起来，颜色还是它的颜色。d 是 256×256 的封面 */
async function ring(d, rest) {
  const G = 256, w = 1024, q = 128, o = new Uint8Array(w * q * 4), tone = [0, 0, 0]
  let tw = 0, t0 = Date.now()
  for (let j = 0; j < q; j++) {
    const R = (0.16 + 0.80 * j / q) * G / 2
    for (let i = 0; i < w; i++) {
      const t = i / w * 6.28319, X = clamp(Math.round(G / 2 + Math.cos(t) * R), 0, G - 1), Y = clamp(Math.round(G / 2 - Math.sin(t) * R), 0, G - 1), p = (Y * G + X) * 4, e = (j * w + i) * 4
      let r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255
      const l = r * 0.3 + g * 0.59 + b * 0.11
      r = Math.max(0, l + (r - l) * 1.45); g = Math.max(0, l + (g - l) * 1.45); b = Math.max(0, l + (b - l) * 1.45)
      const m = Math.max(r, g, b, 0.04), k = Math.pow(m, 0.55) / m
      r *= k; g *= k; b *= k
      o[e] = clamp(r * r * 255, 0, 255); o[e + 1] = clamp(g * g * 255, 0, 255); o[e + 2] = clamp(b * b * 255, 0, 255); o[e + 3] = 255
      tone[0] += r * m; tone[1] += g * m; tone[2] += b * m; tw += m
    }
    if (Date.now() - t0 > REST_MS) { await rest(); t0 = Date.now() }
  }
  return { data: o, w, h: q, tone: tone.map((v) => v / tw) }
}

/** 屏幕外面那一截，小小一张就够（看见的时候已经糊了）：先是边上那一列的颜色，60 像素里过渡到左右两张票 */
function around(page, make, W, H) {
  const N = 512, cv = make(N, N), x = cv.getContext('2d'), src = page.canvas, kx = N / (W * SPAN), ky = N / H, x0 = (SPAN - 1) / 2 * W
  x.setTransform(kx, 0, 0, ky, x0 * kx, 0)
  const round = (a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath() }
  ;(page.sides || []).forEach((s) => { if (!s) return; x.save(); round(s.x, s.y, s.w, s.h, s.r || 0); x.clip(); x.globalAlpha = 0.5; x.drawImage(s.canvas, s.x, s.y, s.w, s.h); x.restore() })
  const m = make(60, 256), y = m.getContext('2d')
  ;[[0, -59, 0], [src.width - 1, W - 1, 1]].forEach(([q, X, right]) => {
    const fade = (c, a, b) => { const g = c.createLinearGradient(a, 0, b, 0); g.addColorStop(right ? 0 : 1, 'rgba(0,0,0,1)'); g.addColorStop(right ? 1 : 0, 'rgba(0,0,0,0)'); return g }
    y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, 60, 256); y.drawImage(src, q, 0, 1, src.height, 0, 0, 60, 256)
    y.globalCompositeOperation = 'destination-in'; y.fillStyle = fade(y, 0, 60); y.fillRect(0, 0, 60, 256)
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = fade(x, X, X + 60); x.fillRect(X, 0, 60, H)
    x.globalCompositeOperation = 'source-over'; x.drawImage(m, X, 0, 60, H)
  })
  return cv
}
/** 没给封面就从整页那张里取正中那张票 */
function cover(page, make) {
  if (page.cover) return page.cover
  const b = page.boxes.find((q) => q.id === 'card0'), cv = make(256, 256), k = page.canvas.width / page.w
  cv.getContext('2d').drawImage(page.canvas, b.x * k, b.y * k, b.w * k, b.h * k, 0, (256 - 256 * b.h / b.w) / 2, 256, 256 * b.h / b.w)
  return cv
}

async function front(o) {
  const { gl, w: W, h: H, make, page } = o, rest = o.rest || (() => Promise.resolve())
  // 光线表用哪种数：半精度、全精度都要「能存」「能平滑」两样都有才行，只查前一半会整片黑；都没有就拆成高低两格
  const both = (n) => { const x = !o.plain && gl.getExtension(n); return x && gl.getExtension(n + '_linear') ? x : null }
  const hf = both('OES_texture_half_float'), soft = hf ? true : both('OES_texture_float') ? 'float' : false, lod = !o.plain && !!gl.getExtension('EXT_shader_texture_lod')
  const G = kit(gl)
  try {
    const card = page.boxes.find((q) => q.id === 'card0'), at = L.place(W, H, o.at || (card && [card.x + card.w / 2, card.y + card.h / 2])), CW = gl.drawingBufferWidth, CH = gl.drawingBufferHeight
    const P = { hole: G.program(S.hole(soft, lod)), copy: lod ? null : G.program(S.COPY), blit: G.program(S.BLIT), dot: G.program(S.DOT) }, D = dashes(G, W, H, 1320)
    await rest()
    // 光线表
    const T = [], inv = []
    let t0 = Date.now()
    for (let k = 0; k < FAR; k++) {
      const q = L.sheet(k, soft)
      inv.push(q.inv)
      if (soft === 'float') {   // 一张是别的四倍大：算完先看要不要让一帧，再分四条传
        const t = G.tex(null, { w: NX, h: NY, type: gl.FLOAT }), n = NY / 4
        T.push(t)
        for (let j = 0; j < 4; j++) {
          if (Date.now() - t0 > REST_MS) { await rest(); t0 = Date.now() }
          gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, j * n, NX, n, gl.RGBA, gl.FLOAT, q.data.subarray(j * n * NX * 4, (j + 1) * n * NX * 4))
        }
      } else T.push(G.tex(q.data, { w: NX, h: NY, type: soft ? hf.HALF_FLOAT_OES : gl.UNSIGNED_BYTE, near: !soft }))
      if (Date.now() - t0 > REST_MS) { await rest(); t0 = Date.now() }
    }
    const silk = await threads(rest), nz = G.tex(silk.data, { w: silk.w, h: silk.h, rs: 1, rt: 1, mip: 1 }), nz1 = lod ? null : G.levels(P.copy, nz, silk.w, silk.h)
    await rest()
    const cv = cover(page, make), rg = await ring(cv.getContext('2d').getImageData(0, 0, 256, 256).data, rest), tone = rg.tone
    let rt = G.tex(rg.data, { w: rg.w, h: rg.h, rs: 1, mip: 1 })
    if (!lod) {   // 颜色只取第 4 级，抄出来单独一张
      const big = rt, f = G.target(rg.w >> 4, rg.h >> 4, G.tex(null, { w: rg.w >> 4, h: rg.h >> 4, rs: 1 })), u = P.copy.use()
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.disable(gl.BLEND); gl.viewport(0, 0, f.w, f.h); G.bind(u.uT, big, 0); gl.uniform2f(u.uR, 0.5, 0.5); G.full(P.copy)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      G.drop(big); rt = f.t
    }
    await rest()
    // 整页：屏幕里照原样，屏幕外垫小图，拼进一张带各级缩小的大图
    let pg, pn = [PAGE, PAGE]
    if (page.whole) { pg = G.tex(page.whole, { pre: 1, mip: 1 }); pn = [page.whole.width, page.whole.height] }
    else {
      const side = await G.canvas(around(Object.assign({ w: W }, page), make, W, H), rest), mid = await G.canvas(page.canvas, rest)
      pg = G.tex(null, { w: PAGE, h: PAGE })
      const f = G.target(PAGE, PAGE, pg), u = P.blit.use(), x0 = Math.round((SPAN - 1) / 2 / SPAN * PAGE), x1 = Math.round((SPAN + 1) / 2 / SPAN * PAGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.disable(gl.BLEND)
      gl.viewport(0, 0, PAGE, PAGE); G.bind(u.uT, side, 0); G.full(P.blit)
      gl.viewport(x0, 0, x1 - x0, PAGE); G.bind(u.uT, mid, 0); G.full(P.blit)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      G.drop(side); G.drop(mid)
      await rest()
      gl.bindTexture(gl.TEXTURE_2D, pg); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
    const pg1 = lod ? null : G.levels(P.copy, pg, pn[0], pn[1])
    await rest()
    P.hole.ask()
    await rest()
    P.blit.ask(); P.dot.ask(); D.P.ask()
    // 天上的星（方向）和盘面上方的碎光（离洞多远、哪个角、多高）。r 的先后和网页一样，先把后半段那 760 颗的数走掉
    const r = L.rng(77), far = new Float64Array(900 * 5), bits = new Float64Array(420 * 5)
    for (let i = 0; i < 760 * 4; i++) r()
    for (let i = 0; i < 900; i++) { const z = r() * 2 - 1, a = r() * 2 * PI, m = Math.pow(r(), 5), k = Math.sqrt(1 - z * z); far.set([k * Math.cos(a), k * Math.sin(a), z, m, r()], i * 5) }
    for (let i = 0; i < 420; i++) bits.set([2.8 + 15 * Math.pow(r(), 1.3), r() * 2 * PI, (r() - 0.35) * 1.5, r(), r()], i * 5)

    let g = GRADE[0]
    const small = {}, IA = { f: new Float64Array(NX), b: new Float64Array(NX) }, IB = { f: new Float64Array(NX), b: new Float64Array(NX) }
    const fbo = (q) => small[q] || (small[q] = G.target(Math.round(CW * q), Math.round(CH * q)))
    let more = 0   // 等故事页的时候盘接着转，转过的不收回：到交接那一格盘已经看不见了
    const eye = (s, I) => { const c = L.cam(s, W, H, at.CY); c.spin += more; const k = sm(1600, 2800, s), a = c.inc * RD; L.blend(inv, c.X, I); return { c, M: L.turn(c), mx: mix(at.CX, at.LX, k), my: mix(at.CY, at.LY, k), si: Math.sin(a), ci: Math.cos(a), ca: Math.cos(-c.az * RD), sa: Math.sin(-c.az * RD), I, sky: L.skyOf(c.R), x: 0, y: 0, k: 0, l: 0, ang: 0 } }
    /** 一个方向此刻落在屏幕哪儿 */
    const put = (C, x, y, z) => { const M = C.M, d = M[6] * x + M[7] * y + M[8] * z; if (d > -0.05) return false; C.x = C.mx + C.c.F * (M[0] * x + M[1] * y + M[2] * z) / -d; C.y = C.my - C.c.F * (M[3] * x + M[4] * y + M[5] * z) / -d; return true }
    const star = (C, i) => { const x = far[i] * C.ca - far[i + 1] * C.sa, q = far[i] * C.sa + far[i + 1] * C.ca, y = q * C.ci + far[i + 2] * C.si, z = -q * C.si + far[i + 2] * C.ci, l = Math.sqrt(x * x + y * y) || 1e-6, b = L.seek(C.I, Math.atan2(l, z)), k = Math.sin(b) / l; C.k = sm(0, 0.16, 1 - b / C.sky); return put(C, x * k, y * k, Math.cos(b)) }
    const bit = (C, i) => { const a = bits[i + 1] - C.c.az * RD - C.c.spin * Math.pow(3 / bits[i], 1.5), x = bits[i] * Math.cos(a), q = bits[i] * Math.sin(a), y = q * C.ci + bits[i + 2] * C.si, z = -q * C.si + bits[i + 2] * C.ci - C.c.R, l = Math.sqrt(x * x + y * y + z * z); C.l = l; C.ang = PI - Math.atan2(Math.sqrt(x * x + y * y), z); return put(C, x / l, y / l, z / l) }

    function specks(s, A) {
      const show0 = sm(1300, 2100, s) * (1 - sm(HAND - 50, HAND - 2, s)), near = sm(1700, 2400, s) * (1 - sm(HAND - 50, HAND - 2, s))
      if (show0 <= 0 && near <= 0) return
      const B = eye(Math.max(0, s - 26), IB), show = Math.min(2.4, Math.pow(1 - 1 / A.c.R, -0.45)) * show0, thin = clamp(A.sky * 2.2, 0.22, 1), pc = L.psiC(A.c.R)
      B.mx = mix(at.CX, at.LX, sm(1600, 2800, s - 26)); B.my = mix(at.CY, at.LY, sm(1600, 2800, s - 26))
      D.clear()
      // 远处的星：绕着洞滑，越靠近洞边越亮
      if (show > 0) for (let i = 0; i < 4500; i += 5) {
        if (!star(A, i) || !star(B, i)) continue
        const m = far[i + 3], warm = far[i + 4] < 0.3
        D.add(A.x, A.y, B.x, B.y, (0.55 + m * 1.5) * thin, show * (0.6 + 1.2 * Math.sqrt(m)) * A.k, warm ? 1 : 0.84, warm ? 0.93 : 0.91, warm ? 0.86 : 1)
      }
      // 近处的碎光：浮在盘面上，跟着盘转，从两边擦过去
      if (near > 0) for (let i = 0; i < g.bits * 5; i += 5) {
        const a = bit(A, i), l = A.l
        if (A.ang < pc * 1.25 && l > Math.min(3.2, A.c.R - 1.6) || !a || !bit(B, i)) continue
        const m = bits[i + 3], own = bits[i + 4] < 0.45
        D.add(A.x, A.y, B.x, B.y, clamp(3.2 / l, 0.5, 2.6) * (0.5 + m), near * (0.25 + 0.6 * m) * clamp(5 / l, 0.15, 1), own ? 0.35 + tone[0] * 0.8 : 0.86, own ? 0.35 + tone[1] * 0.8 : 0.92, own ? 0.35 + tone[2] * 0.8 : 1)
      }
      D.flush()
    }
    function hole(s, A) {
      const c = A.c, pc = L.psiC(c.R), u = P.hole.use(), k = L.where(c.X), end = (a) => 1 - sm(HAND - a, HAND - 2, s)
      G.bind(u.uT, T[k.i], 0); G.bind(u.uN, nz, 1); G.bind(u.uR, rt, 2); G.bind(u.uP, pg, 3); G.bind(u.uT2, T[k.i + 1], 4)
      if (!lod) { G.bind(u.uN1, nz1, 5); G.bind(u.uP1, pg1, 6); gl.uniform2f(u.uPn, pn[0], pn[1]) }
      gl.uniform3f(u.uQ, g.tap, g.silk, k.k)
      gl.uniform4f(u.uS, W, H, A.mx, A.my); gl.uniform4f(u.uH, c.R, pc, A.sky, c.F); gl.uniform2f(u.uI, A.si, A.ci)
      gl.uniform4f(u.uG, c.spin, c.disc * end(30), c.az * RD, 0)
      gl.uniform4f(u.uE, c.eat, 0, c.shred, 1 - sm(2450, 2600, s)); gl.uniform2f(u.uX, c.gone, c.tw)
      gl.uniform1f(u.uX2, c.F * Math.tan(Math.min(pc, 1.5)) / 2.598)
      gl.uniform4f(u.uC, -(SPAN - 1) / 2 * W, SPAN * W, sm(0, 160, s) * end(20), sm(900, 2000, s) * end(60) * Math.min(3, Math.pow(1 - 1 / c.R, -0.6)))
      gl.uniform3f(u.uK, tone[0], tone[1], tone[2]); gl.uniformMatrix3fv(u.uM, false, A.M)
      G.full(P.hole)
    }
    return {
      draw(t, now, idle) {
        more = (idle || 0) / 1000 * 3.4
        const s = clamp(t, 0, HAND), A = eye(s, IA), q = g.q[s < 1300 ? 0 : 1], f = q === 1 ? null : fbo(q)
        if (f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.viewport(0, 0, f.w, f.h); gl.disable(gl.BLEND); hole(s, A); gl.bindFramebuffer(gl.FRAMEBUFFER, null) }
        gl.viewport(0, 0, CW, CH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)
        specks(s, A)
        G.over()
        if (f) { const u = P.blit.use(); G.bind(u.uT, f.t, 0); G.full(P.blit) } else hole(s, A)
        // 灯从头就在洞的正中，一格比一格近
        G.glow()
        G.dot(P.dot, L.lampAt(at, at.D9, sm(150, 700, s), mix(0.16, 1, Math.pow(s / HAND, 2.4)), 1, [A.mx, A.my]), W, H)
      },
      grade(n) { g = GRADE[clamp(n, 0, GRADE.length - 1)] },
      off() { G.off() },
      soft, lod, at: [at.CX, at.CY],
    }
  } catch (e) { G.off(); throw e }
}
module.exports = { front, GRADES: GRADE.length - 1, SPAN }
