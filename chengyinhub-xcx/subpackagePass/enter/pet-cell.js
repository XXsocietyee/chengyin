'use strict'
// 宠物换格：整张帧图先传一次，换格只在显卡里从大图抄一块到小方贴图上，动的时候不解图、不读画布、不传图。
// 小方贴图和原来二维画布画出来的是同一张（脚的位置、个头、透明的边都一样），用它的着色器一处不改。
//   const c = cell(gl, { size, mip, unit }); c.add('idle', 图); await …; c.show(q) → 换了没有；c.t 是小方贴图；c.off()
//   q = { name, frame, flip }，格子 cols、w、h 照 add 时的图算；没先传过的那一张不认，返回 false，不在动的时候补传。
// 叫 show 以后：程序、0 号顶点、视口、混合、深度都变了，调用的那一套自己摆回去；绑着的贴图位只动 unit 这一个，最后停在小方贴图上。
const VS = 'attribute vec2 aP;varying highp vec2 v;void main(){v=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}'
// uB 这一格落在方块的哪儿，uC 大图里取哪一块，uH 半个点：贴着边取，不沾到隔壁那一格
const FS = 'precision highp float;varying highp vec2 v;uniform sampler2D uT;uniform vec4 uB,uC;uniform vec2 uH;uniform float uX;void main(){vec2 p=vec2(uX>.5?1.-v.x:v.x,v.y),q=(p-uB.xy)/uB.zw;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){gl_FragColor=vec4(0.);return;}gl_FragColor=texture2D(uT,uC.xy+clamp(q*uC.zw,uH,uC.zw-uH));}'

/** 大图一格多大：窄格 360×381，伸手那几张见方。八列 */
const grid = (img) => { const w = img.width / 8; return { w, h: w % 140 ? w * 381 / 360 : w } }

function cell(gl, { size, mip, unit }) {
  const T = gl.TEXTURE_2D, sheets = {}, at = gl.TEXTURE0 + (unit || 0), junk = [], u = {}
  let key = null
  const tex = (min) => {
    const t = gl.createTexture()
    gl.activeTexture(at); gl.bindTexture(T, t)
    ;[[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, min]].forEach(([k, v]) => gl.texParameteri(T, k, v))
    junk.push(() => gl.deleteTexture(t))
    return t
  }
  const p = gl.createProgram()
  ;[[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([k, s]) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); junk.push(() => gl.deleteShader(o)) })
  gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p); junk.push(() => gl.deleteProgram(p))
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('enter 宠物换格 ' + gl.getProgramInfoLog(p))
  ;['uT', 'uB', 'uC', 'uH', 'uX'].forEach((n) => { u[n] = gl.getUniformLocation(p, n) })
  const b = gl.createBuffer(); junk.push(() => gl.deleteBuffer(b))
  gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const t = tex(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR), f = gl.createFramebuffer(); junk.push(() => gl.deleteFramebuffer(f))
  gl.texImage2D(T, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  if (mip) { gl.generateMipmap(T); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, 4) }
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, t, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return {
    t,
    has: (name) => !!sheets[name],
    /** 传一整张。慢，只在停着的时候叫 */
    add(name, img) {
      if (!img || sheets[name]) return
      if (Math.max(img.width, img.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) {
        if (Object.keys(sheets).length) return             // 后加的放不下：到时候接着画待机
        throw new Error('enter 宠物图放不进这台手机')      // 头一张就放不下：走短版
      }
      const s = tex(gl.LINEAR)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.bindTexture(T, t)
      sheets[name] = Object.assign({ t: s, W: img.width, H: img.height }, grid(img))
    },
    show(q) {
      const s = sheets[q.name], k = q.name + q.frame + (q.flip ? 'f' : '')
      if (!s) return false
      if (k === key) return false
      key = k
      const z = 1 / (s.w === s.h ? s.w : s.w * 7 / 6), w = s.w * z, h = s.h * z   // 脚的位置和个头，窄格宽格一样
      gl.activeTexture(at); gl.bindTexture(T, s.t); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, size, size)
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.useProgram(p)
      gl.uniform1i(u.uT, unit || 0); gl.uniform4f(u.uB, (1 - w) / 2, (1 - h) / 2, w, h); gl.uniform4f(u.uC, q.frame % 8 * s.w / s.W, Math.floor(q.frame / 8) * s.h / s.H, s.w / s.W, s.h / s.H)
      gl.uniform2f(u.uH, 0.5 / s.W, 0.5 / s.H); gl.uniform1f(u.uX, q.flip ? 1 : 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 1; i < 4; i += 1) gl.disableVertexAttribArray(i)
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(T, t); if (mip) gl.generateMipmap(T)
      return true
    },
    off() { junk.splice(0).forEach((x) => x()) },
  }
}
module.exports = { cell }
