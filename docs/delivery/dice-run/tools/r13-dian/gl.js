'use strict'
/* 截图时的显卡那一层：__mute 为真就不画（不用拍的那几百帧，画面状态照走）。产品代码不变 */
module.exports = () => {
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue; for (const n of ['drawArrays', 'drawElements']) { const f = C.prototype[n]; C.prototype[n] = function (...a) { if (!window.__mute) return f.apply(this, a) } } }
}
