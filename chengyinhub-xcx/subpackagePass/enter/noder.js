'use strict'
// 手机没有「算边缘」（OES_standard_derivatives）：去掉着色器里的 #extension，fwidth 换成一个很窄的固定宽，dFdx / dFdy 当 0。边会硬一点，照样演。
// 用 dFdx 算面朝向的两处（cyber-gl.js 的 pag、paper-glsl.js）另有 NODER 分支。有这项功能的手机拿到的原样不动。
const HEAD = '#define NODER\n#define fwidth(v) (abs(v)*0.+.008)\n#define dFdx(v) ((v)*0.)\n#define dFdy(v) ((v)*0.)\n'
module.exports = (gl) => (gl.getExtension('OES_standard_derivatives')
  ? (src) => src
  : (src) => HEAD + src.replace(/#extension\s+GL_OES_standard_derivatives\s*:\s*\w+[ \t]*\n/g, ''))
