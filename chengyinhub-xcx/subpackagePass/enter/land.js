'use strict'
// 进场最后落在哪：和掷骰那一屏同一张场景图（playrun/components/scene-pic），同样的位置和大小。四套后半共用，画在自己的地上面、阿蓬和骰子下面。
// 图没到先铺包里那张小的，和掷骰那一屏一样；到了用 EASE 毫秒淡进来。这一套没有图就什么都不画，照旧落在自己的地上。
const EASE = 400, NEAR = 0.95   // 还在走的时候图小一点，走到了正好 1：绕灭点放大还是同一块地
const VS = 'attribute vec2 a;uniform vec4 uB;varying vec2 v;void main(){v=a;gl_Position=vec4(uB.xy+a*uB.zw,0.,1.);}'
const FS = 'precision mediump float;varying vec2 v;uniform sampler2D uT;uniform float uA;void main(){gl_FragColor=texture2D(uT,v)*uA;}'

/** o = { gl, W, H, unit 用哪个贴图位, look, pal, image() 给一张空图, pen(w, h) 离屏二维画布，rest 让一帧 } */
function create({ gl, W, H, unit, look, pal, image, pen, rest }) {
  let S = null, F = null, small = null, list = [], full = 0, p = null, b = null, u = null, dead = false, since = 0, shade = null
  const load = (src) => new Promise((give) => { const im = image(); im.onload = () => give(im); im.onerror = () => give(null); im.src = src })
  function put(im, w, h) {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); w ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, im) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    ;[[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v))
    gl.activeTexture(gl.TEXTURE0)
    return t
  }
  function make() {
    p = gl.createProgram()
    ;[[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([k, s]) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); gl.deleteShader(o) })
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p)
    u = Object.fromEntries(['uB', 'uT', 'uA'].map((k) => [k, gl.getUniformLocation(p, k)]))
    b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  }
  async function start() {
    const Q = await require.async('../../pages/playrun/components/scene-pic/scene.js')
    if (dead || !Q.setOf(look, pal)) return
    const im = await load(Q.tiny(look, pal))
    if (dead || !im) return
    await rest(); if (dead) return
    F = Q.fit(W, H); make(); small = { t: put(im), b: { x: F.x, y: F.y, w: 1400 * F.z, h: 3100 * F.z } }; S = Q.setOf(look, pal)
    const src = await Q.layers(look, pal)
    if (dead || !src) return
    const pics = await Promise.all(src.map(load))
    if (pics.some((q) => !q)) return
    const at = Q.boxes(S, F), got = []
    for (let i = 0; i < pics.length; i += 1) { await rest(); if (dead) return; got.push({ t: put(pics[i]), b: at[i] }) }   // 一帧传一层
    list = got
    await dusk(src)
  }
  /** 影子、远骰子照亮的那片路：用掷骰那一屏自己的画法（run-ground/pic.js），照落地停稳的位置画一张。倒影四套自己有 */
  async function dusk(src) {
    const [{ createPic }, { theme }, L, { view }] = await Promise.all([require.async('../../pages/playrun/components/run-ground/pic.js'), require.async('../../pages/playrun/components/run-ground/themes.js'), require.async('../../pages/playrun/components/run-ground/lens.js'), require.async('../../pages/playrun/components/run-pet/space.js')])
    if (dead) return
    const v = view('duel', W, H), T = theme(look, pal, 'duel'), Y = (k) => 200 + (H - 350) * k, D = L.dOfY(v, Y(0.4)), far = D - 5, U = L.pxAt(v, far), N = L.pxAt(v, L.dOfY(v, Y(0.93)))
    if (T.kind !== 'pic') return
    const P = createPic(pen), cv = pen(Math.round(W), Math.round(H)), x = cv.getContext('2d'), die = (o) => Object.assign({ up: 0, lit: 0, c: [255, 255, 255], q: [0, 0, 0, 1] }, o)
    const two = [die({ x: W * 0.75, y: L.yOfD(v, far), r: 2.75 * U, main: true }), die({ x: W / 2, y: Y(0.93), r: 2.05 * N })]
    if (T.sunAt.far) {
      const c = pen(1, 1), ims = await Promise.all(src.slice(1).map((s) => new Promise((give) => { const im = c.createImage(); im.onload = () => give(im); im.onerror = () => give(null); im.src = s })))
      await rest(); if (dead) return
      if (ims.every(Boolean)) P.gild(v, T, two[0], ims)
      await rest(); if (dead) return
      P.shine(x, v, T, [Object.assign({}, two[0], { lit: 0.74 })], null, 1)
    }
    const tall = 186 * Math.min(1.05, Math.max(0.62, H / 844)), px = W * 0.4
    P.tread(x, v, T, { x: px, y: Y(0.4), tall, up: 0 }, L.toLand(v, { x: (px - W / 2) / (W / 2), near: L.nearOfD(v, D) }), null, 1)
    P.dice(x, v, T, two, null, 1, 0, null, 1)
    P.free()
    await rest(); if (dead) return
    const d = x.getImageData(0, 0, cv.width, cv.height)
    await rest(); if (dead) return
    shade = { t: put(new Uint8Array(d.data.buffer, d.data.byteOffset, d.data.byteLength), cv.width, cv.height), b: { x: 0, y: 0, w: W, h: H } }
    cv.width = cv.height = 1
  }
  start().catch(() => {})   // 没有它照样落地，只是落在自己的地上
  return {
    get full() { return list.length > 0 },
    /** a 露几成；hor 这一刻地平线在屏上多高；now 现在。画完贴图位 0 是当前的，程序和顶点要自己再设 */
    draw(a, hor, now) {
      if (dead || !small || a <= 0) return
      if (list.length && !since) since = now
      full = list.length ? Math.min(1, a > 0.02 ? (now - since) / EASE : 1) : 0
      const s = NEAR + (1 - NEAR) * a, dy = (hor == null ? F.hor : hor) - F.hor
      gl.useProgram(p); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); for (let i = 1; i < 4; i += 1) gl.disableVertexAttribArray(i)
      gl.uniform1i(u.uT, unit); gl.activeTexture(gl.TEXTURE0 + unit)
      const one = (q, k, cap) => {
        const x = F.cx + (q.b.x - F.cx) * s, y = F.hor + dy + (q.b.y - F.hor) * s
        gl.bindTexture(gl.TEXTURE_2D, q.t); gl.uniform1f(u.uA, k)
        if (cap) { gl.uniform4f(u.uB, x / W * 2 - 1, 1 - (y + 1) / H * 2, q.b.w * s / W * 2, q.b.h * s / H * 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }   // 地平线还没抬到位，天上面会空一截：把天倒过来接一段
        gl.uniform4f(u.uB, x / W * 2 - 1, 1 - y / H * 2, q.b.w * s / W * 2, -q.b.h * s / H * 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      if (full * a < 1) one(small, full > 0 ? a * (1 - full * a) : a, true)
      if (full > 0) list.forEach((q, i) => one(q, a * full, !i))
      if (shade) { const k = Math.min(1, Math.max(0, (a - 0.7) / 0.3)); if (k > 0) one(shade, k * full) }
      gl.activeTexture(gl.TEXTURE0)
    },
    off() {
      if (dead) return
      dead = true
      list.concat(small || [], shade || []).forEach((q) => gl.deleteTexture(q.t)); if (p) { gl.deleteProgram(p); gl.deleteBuffer(b) }
      list = []; small = shade = null
    },
  }
}
module.exports = { create, EASE }
