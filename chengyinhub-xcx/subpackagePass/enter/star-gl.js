'use strict'
// 星尘进场的显卡小工具：编程序、传贴图、一张整屏、拖尾巴的星。两半共用。
const S = require('./star-shade.js')

/** 只硬要算边缘这一样（几乎每台都有）。别的功能缺了各处自己换写法，不许在这儿加 */
function kit(gl) {
  if (!gl.getExtension('OES_standard_derivatives')) throw new Error('enter-star 缺 OES_standard_derivatives')
  const made = { t: [], b: [], f: [], p: [] }
  const G = {
    gl,
    /** 编着色器。先都交出去，用到再问，显卡能并着编 */
    program([vs, fs]) {
      const p = gl.createProgram(), so = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o })
      gl.linkProgram(p)
      made.p.push(p)
      const P = {
        p, u: null, a: null,
        ask() {
          if (P.u) return P
          if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('enter-star ' + so.map((o) => gl.getShaderInfoLog(o)).join(' ') + gl.getProgramInfoLog(p))
          P.u = {}; P.a = {}
          let n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
          while (n--) { const i = gl.getActiveUniform(p, n); P.u[i.name] = gl.getUniformLocation(p, i.name) }
          n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES)
          while (n--) { const i = gl.getActiveAttrib(p, n); P.a[i.name] = gl.getAttribLocation(p, i.name) }
          so.forEach((o) => gl.deleteShader(o))
          return P
        },
        use() { P.ask(); gl.useProgram(p); return P.u },
      }
      return P
    },
    /** src 给图片或画布，不然给 w、h 和一串数。pre：上传时乘好透明度 */
    tex(src, o) {
      const q = o || {}, t = gl.createTexture(), T = gl.TEXTURE_2D, k = q.type || gl.UNSIGNED_BYTE
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(T, t)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, q.pre ? 1 : 0)
      if (q.w) gl.texImage2D(T, 0, gl.RGBA, q.w, q.h, 0, gl.RGBA, k, src); else gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, k, src)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
      const f = q.near ? gl.NEAREST : gl.LINEAR
      gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, f)
      gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, q.mip ? gl.LINEAR_MIPMAP_LINEAR : f)
      gl.texParameteri(T, gl.TEXTURE_WRAP_S, q.rs ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.texParameteri(T, gl.TEXTURE_WRAP_T, q.rt ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      if (q.mip) gl.generateMipmap(T)
      made.t.push(t)
      return t
    },
    drop(t) { const i = made.t.indexOf(t); if (i >= 0) { made.t.splice(i, 1); gl.deleteTexture(t) } },
    /** 二维画布一条一条传：小程序里走 getImageData，一次读太多会卡 */
    async canvas(cv, rest, rows) {
      const w = cv.width, h = cv.height, x = cv.getContext('2d'), t = G.tex(null, { w, h }), k = rows || 256
      for (let y = 0; y < h; y += k) {
        const n = Math.min(k, h - y), d = x.getImageData(0, y, w, n).data
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength))
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
        if (rest) await rest()
      }
      return t
    },
    target(w, h, t) {
      const f = gl.createFramebuffer(), tx = t || G.tex(null, { w, h })
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0)
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      made.f.push(f)
      if (!ok) throw new Error('enter-star 画不进贴图')
      return { f, t: tx, w, h }
    },
    /** 一张带各级缩小的贴图 → 第 1 到第 6 级竖着排成一张没有缩小图的（着色器 PICK.own 照这个排法取）。一格对一点，正好取到那一级 */
    levels(P, t, w, h) {
      const f = G.target(w / 2 + 2, h + 12), u = P.use()
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.disable(gl.BLEND); G.bind(u.uT, t, 0)
      for (let l = 1, y = 0; l < 7; l++) { const a = w >> l, b = h >> l; gl.viewport(0, y, a + 2, b + 2); gl.uniform2f(u.uR, 0.5 + 1 / a, 0.5 + 1 / b); G.full(P); y += b + 2 }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      G.flat(t)
      return f.t
    },
    /** 以后只取原大的那一级 */
    flat(t) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR) },
    buffer(a) { const b = gl.createBuffer(); made.b.push(b); if (a) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW) } return b },
    /** L = [[名字, 几个数]]，按顺序排在一起 */
    link(P, b, stride, L) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
      let o = 0
      for (let i = 0; i < L.length; i++) { const a = P.a[L[i][0]]; if (a != null && a >= 0) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, L[i][1], gl.FLOAT, false, stride * 4, o * 4) } o += L[i][1] }
    },
    bind(u, t, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i) },
    full(P) { G.link(P, quad, 2, ONE); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) },
    over() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA) },
    glow() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE) },
    /** 一点光。q 从 star-lens.js 的 lampAt 来 */
    dot(P, q, W, H) {
      const u = P.use()
      gl.uniform4f(u.uS, q.x / W * 2 - 1, 1 - q.y / H * 2, q.R * 2 / W, q.R * 2 / H)
      gl.uniform4f(u.uM, q.rgb[0], q.rgb[1], q.rgb[2], q.al)
      G.link(P, quad, 2, DOTA)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    off() {
      made.t.forEach((t) => gl.deleteTexture(t)); made.b.forEach((b) => gl.deleteBuffer(b)); made.f.forEach((f) => gl.deleteFramebuffer(f)); made.p.forEach((p) => gl.deleteProgram(p))
      made.t = []; made.b = []; made.f = []; made.p = []
    },
  }
  const quad = G.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))
  return G
}
const ONE = [['a', 2]], DOTA = [['aP', 2]], DASHA = [['aP', 4], ['aC', 4]]

/** 星和碎光：一颗一条，从上一刻拖到这一刻。一格里先 clear，再一条条 add，最后 flush 一次画完 */
function dashes(G, W, H, most) {
  const gl = G.gl, P = G.program(S.DASH), b = G.buffer(), V = new Float32Array(most * 48)
  let n = 0, i = 0
  const put = (x, y, u, v, r, g, l, a) => { V[i] = x; V[i + 1] = y; V[i + 2] = u; V[i + 3] = v; V[i + 4] = r; V[i + 5] = g; V[i + 6] = l; V[i + 7] = a; i += 8 }
  return {
    P,
    clear() { n = i = 0 },
    add(ax, ay, bx, by, w, k, r, g, l) {
      if (n >= most) return
      let dx = ax - bx, dy = ay - by
      const far = Math.sqrt(dx * dx + dy * dy)
      if (far > 420 || (ax > bx ? ax : bx) < -20 || (ax < bx ? ax : bx) > W + 20 || (ay > by ? ay : by) < -20 || (ay < by ? ay : by) > H + 20) return
      if (far < 0.01) { dx = 1; dy = 0 } else { dx /= far; dy /= far }
      const e = w * 1.6, nx = -dy * e, ny = dx * e, al = k * Math.pow(w * 2 / (w * 2 + far), 0.55)
      ax += dx * e; ay += dy * e; bx -= dx * e; by -= dy * e
      put(ax + nx, ay + ny, 1, 1, r, g, l, al); put(ax - nx, ay - ny, 1, -1, r, g, l, al); put(bx + nx, by + ny, -1, 1, r, g, l, al)
      put(ax - nx, ay - ny, 1, -1, r, g, l, al); put(bx + nx, by + ny, -1, 1, r, g, l, al); put(bx - nx, by - ny, -1, -1, r, g, l, al)
      n++
    },
    flush() {
      if (!n) return
      const u = P.use()
      gl.uniform2f(u.uS, W, H)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, V.subarray(0, n * 48), gl.DYNAMIC_DRAW)
      G.link(P, b, 8, DASHA)
      G.glow()
      gl.drawArrays(gl.TRIANGLES, 0, n * 6)
    },
    get n() { return n },
  }
}
module.exports = { kit, dashes }
