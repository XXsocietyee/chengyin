'use strict'
/* 截图时的显卡那一层：__mute 为真就不画（滚着的那几百帧不用画，画面状态照走）。r11-zi 那份还会改骰子的着色器量遮罩，和网页第二版的骰子对不上，这里不要那一段 */
module.exports = () => { for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue; for (const n of ['drawArrays', 'drawElements']) { const f = C.prototype[n]; C.prototype[n] = function (...a) { if (!window.__mute) return f.apply(this, a) } } } }
