'use strict'
// 盖层长什么样。Skyline 上渐变遮罩、SVG 遮罩都抠不出形(pages/play/index.wxss V18、story-sky.js 的实测),
// 所以不遮图,改成盖一层同底色的面往上收,只动 transform;揭满就拆掉。
// 星尘 / 纸本 / 末世的边是一块硬板平移:板高 = 框高 × (1 + 边的宽度),上移 p × 自身高,和原型遮罩逐点相同。
const { SLATS } = require('./model.js')
const EDGE = { stardust: 'soft', paper: 'flat', survival: 'melt', cyber: 'slat' }
const BAND = { soft: 0.35, flat: 0, melt: 0.6 }

const edge = (look) => EDGE[look] || 'soft'
/** 霜边的起伏 0..1(原型 WAVE) */
const wave = (x) => { const a = x * 6.283; return 0.5 + 0.3 * Math.sin(a * 1.5 + 0.6) + 0.2 * Math.sin(a * 3.2 + 2) }
/** 纯色的盖层优先跟故事页自己的底色(纸本蓝色配色 skins 与页面不同值);渐变和 SVG 里只能用色值 */
const page = (hex) => 'var(--lk-bg,' + hex + ')'
const rgba0 = (hex) => 'rgba(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') + ',0)'

function meltSvg(hex) {
  let d = 'M0 0H100'
  for (let i = 60; i >= 0; i -= 1) d += 'L' + (i / 0.6).toFixed(1) + ' ' + (100 + 60 * wave(i / 60)).toFixed(1)
  return 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160' preserveAspectRatio='none'><path fill='" + hex + "' d='" + d + "Z'/></svg>") + '")'
}
/** 整块盖层的样式(百叶见 slats) */
function plate(look, hex) {
  const k = edge(look)
  if (k === 'slat') return ''
  const h = 'height:' + (100 + BAND[k] * 100) + '%;'
  if (k === 'soft') return h + 'background-image:linear-gradient(to bottom,' + hex + ' 0%,' + hex + ' 74.07%,' + rgba0(hex) + ' 100%)'
  if (k === 'melt') return h + 'background-image:' + meltSvg(hex)
  return h + 'background-color:' + page(hex)
}
/** 九条百叶,从下往上数;每条往自己的上沿收。多叠 1px,免得条缝里漏出图 */
function slats(hex) {
  return Array.from({ length: SLATS }, (_, i) => ({ i, s: 'top:' + ((SLATS - 1 - i) / SLATS * 100).toFixed(3) + '%;height:calc(' + (100 / SLATS).toFixed(3) + '% + 1px);background-color:' + page(hex) }))
}
/** Skyline 上图的下沿渐隐(WebView 用静态遮罩,见 index.wxss) */
const fade = (hex) => 'background-image:linear-gradient(to bottom,' + rgba0(hex) + ' 0%,' + page(hex) + ' 100%)'

module.exports = { EDGE, BAND, edge, wave, plate, slats, fade }
