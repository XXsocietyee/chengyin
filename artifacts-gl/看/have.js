'use strict'
// 把浏览器的 WebGL 收成某一台手机的样子。别处要用就 require 这份，单子只写这一处。
const PHONE = ['OES_standard_derivatives', 'OES_texture_float', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic', 'OES_vertex_array_object', 'WEBGL_depth_texture', 'OES_element_index_uint', 'ANGLE_instanced_arrays', 'EXT_blend_minmax']   // 业主那台安卓
const LIST = { full: null, phone: PHONE, bare: ['OES_standard_derivatives'] }
const run = (list, how) => {
  const G = WebGLRenderingContext.prototype, get = G.getExtension, all = G.getSupportedExtensions, asked = (window.ASKED = [])
  G.getExtension = function (n) { const ok = !list || list.includes(n), x = ok ? get.call(this, n) : null; if (!x && !asked.includes(n)) asked.push(n); return x }
  G.getSupportedExtensions = function () { const a = all.call(this) || []; return list ? a.filter((n) => list.includes(n)) : a }
  if (how === 'nogl') window.NOGL = (c) => !!c.closest && !!c.closest('.enter')
  if (how === 'nogl2') window.NOGL = (c) => !!c.closest && !!c.closest('.enter-in')
}
module.exports = { LIST, run, patch: (phone, how) => `(${run})(${JSON.stringify(LIST[phone])}, ${JSON.stringify(how || '')})` }
