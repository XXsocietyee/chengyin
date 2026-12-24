'use strict'
/* 照 r11-zi/gl.js：__mute 为真不画；__mask 为真只画骰子、写出遮罩。不同：不只认 20，朝人那一面写几都出；小程序着色器最后那句是 vec4(C,op)，也认。红＝笔画里面，绿＝那一面的底。认不出着色器就报错，不闷着出空遮罩 */
module.exports = () => {
  const cur = new WeakMap(), die = new WeakMap(), loc = new WeakMap()
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue; const P = C.prototype, src = P.shaderSource, use = P.useProgram, att = P.attachShader
    P.shaderSource = function (s, t) { if (t.includes('hasO>.5')) { die.set(s, 1); const u = t.replace(/gl_FragColor=vec4\(C,(1\.|op)\);\}/, (m) => m.slice(0, -1) + 'if(dbg>.5){float z=me>.5?at(qc(q)):0.;gl_FragColor=vec4(z>.04?1.:0.,z<-.12&&z>-.995?1.:0.,0.,1.);}}'); if (u === t) throw new Error('骰子着色器变了，遮罩加不进去'); t = u.replace('uniform float face,', 'uniform float dbg,face,') } return src.call(this, s, t) }
    P.attachShader = function (p, s) { if (die.get(s)) die.set(p, 1); return att.call(this, p, s) }
    P.useProgram = function (p) { cur.set(this, p); return use.call(this, p) }
    for (const n of ['drawArrays', 'drawElements']) { const f = P[n]; P[n] = function (...a) { if (window.__mute) return; const p = cur.get(this), d = p && die.get(p); if (window.__mask && !d) return; if (d) { if (!loc.has(p)) loc.set(p, this.getUniformLocation(p, 'dbg')); this.uniform1f(loc.get(p), window.__mask ? 1 : 0) } return f.apply(this, a) } }
  }
}
