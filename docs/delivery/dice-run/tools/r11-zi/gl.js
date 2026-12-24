'use strict'
/* 截图时的显卡那一层：__mute 为真就不画（滚着的那几百帧不用画，画面状态照走）；__mask 为真只画骰子，写着 20 的那一面输出遮罩：红＝笔画里面，绿＝那一面的底。量对比用，产品代码不变 */
module.exports = () => {
  const cur = new WeakMap(), die = new WeakMap(), loc = new WeakMap()
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue; const P = C.prototype, src = P.shaderSource, use = P.useProgram, att = P.attachShader
    P.shaderSource = function (s, t) { if (t.includes('hasO>.5')) { die.set(s, 1); t = t.replace('gl_FragColor=vec4(C,1.);}', 'gl_FragColor=vec4(C,1.);if(dbg>.5){float z=abs(face-20.)<.5&&me>.5?at(qc(q)):0.;gl_FragColor=vec4(z>.04?1.:0.,z<-.12&&z>-.995?1.:0.,0.,1.);}}').replace('uniform float face,', 'uniform float dbg,face,') } return src.call(this, s, t) }
    P.attachShader = function (p, s) { if (die.get(s)) die.set(p, 1); return att.call(this, p, s) }
    P.useProgram = function (p) { cur.set(this, p); return use.call(this, p) }
    for (const n of ['drawArrays', 'drawElements']) { const f = P[n]; P[n] = function (...a) { if (window.__mute) return; const p = cur.get(this), d = p && die.get(p); if (window.__mask && !d) return; if (d) { if (!loc.has(p)) loc.set(p, this.getUniformLocation(p, 'dbg')); this.uniform1f(loc.get(p), window.__mask ? 1 : 0) } return f.apply(this, a) } }
  }
}
