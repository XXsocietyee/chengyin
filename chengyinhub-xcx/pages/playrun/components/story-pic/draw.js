'use strict'
// 揭开的边长什么样。不盖底色:图装在一扇取景窗里,窗从框底往上推、图在窗里反着挪回来,所以图看着不动,窗没到的地方什么都没有,背景照常露着。
// 全程只动 transform。星尘 / 纸本 / 末世一扇窗,边的形状是窗上一张静态遮罩;城市九条,每条自己一扇。
// 遮罩用 SVG 图形:Skyline 认单张 SVG,渐变遮罩不认(docs/delivery/skyline-evidence/sky-c-1220-*.md)。万一不认,只是边变硬,照样藏得住、揭得开。
const { SLATS, BAND } = require('./model.js')
const EDGE = { stardust: 'soft', paper: 'flat', survival: 'melt', cyber: 'slat' }
const edge = (look) => EDGE[look] || 'soft'
/** 霜边的起伏 0..1(原型 WAVE) */
const wave = (x) => { const a = x * 6.283; return 0.5 + 0.3 * Math.sin(a * 1.5 + 0.6) + 0.2 * Math.sin(a * 3.2 + 2) }
const rgba0 = (hex) => 'rgba(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') + ',0)'
const n2 = (v) => String(+v.toFixed(2))
/** 一张铺满的遮罩。body 画在 100 × h 的格子里 */
function mask(h, body) {
  const u = 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='100' height='" + h + "' viewBox='0 0 100 " + h + "' preserveAspectRatio='none'>" + body + '</svg>') + '")'
  return ['-webkit-mask-', 'mask-'].map((k) => k + 'image:' + u + ';' + k + 'size:100% 100%;' + k + 'repeat:no-repeat').join(';')
}
/** 上下渐变 a→b(透明 → 不透明,b < a 就反过来)。一层层叠上去,不用 SVG 渐变,也没有接缝 */
function ramp(h, a, b, n) {
  let s = ''
  for (let i = 1; i <= n; i += 1) { const y = a + (b - a) * (i - 0.5) / n; s += "<path fill-opacity='" + +(1 / (n - i + 1)).toFixed(4) + "' d='M0 " + n2(y) + 'H100V' + (b < a ? 0 : h) + "H0Z'/>" }
  return s
}
function melt() {
  let d = 'M0 160'
  for (let i = 0; i <= 60; i += 1) d += 'L' + n2(i / 0.6) + ' ' + n2(60 * wave(i / 60))
  return "<path d='" + d + "L100 160Z'/>"
}
const MASK = { soft: () => mask(135, ramp(135, 0, 35, 40)), flat: () => '', melt: () => mask(160, melt()) }
const pct = (v) => +(v * 100).toFixed(3) + '%'
/** 每扇窗的静态样式:b 不动的外框,w 窗(一开始推到框外),c 图(和底下那张同样大小、同样位置)。没接上驱动时就停在框外 */
function wins(look, fit) {   // fit:图和框一样大,不裁不挪;不然图高 132%,上下各藏 16%
  const over = fit ? 0 : 0.16, tall = fit ? 1 : 1.32
  const k = edge(look)
  if (k !== 'slat') { const H = 1 + BAND[k]; return [{ i: 0, b: 'top:0;height:100%', w: 'height:' + pct(H) + ';transform:translateY(' + pct(1 / H) + ');' + MASK[k](), c: 'top:' + pct(-over / H) + ';height:' + pct(tall / H) }] }
  // 从下往上数。每条多 1px 压住下一条的顶,免得缝里漏;图的尺寸按多出来的 1px 扣回去
  return Array.from({ length: SLATS }, (_, i) => { const t = SLATS - 1 - i, top = -over * SLATS - t; return { i, b: 'top:' + pct(t / SLATS) + ';height:calc(' + pct(1 / SLATS) + ' + 1px)', w: 'height:100%;transform:translateY(100%)', c: 'top:calc(' + pct(top) + ' + ' + n2(-top) + 'px);height:calc(' + pct(tall * SLATS) + ' - ' + n2(tall * SLATS) + 'px)' } })
}
/** Skyline 上图的下沿渐隐(WebView 用 index.wxss 里的渐变遮罩) */
const foot = () => mask(100, ramp(100, 100, 72, 40))
/** Skyline 减弱动态时 view 上的遮罩会失效(同上文档),退回盖一条底色 */
const fade = (hex) => 'background-image:linear-gradient(to bottom,' + rgba0(hex) + ' 0%,' + hex + ' 100%)'
module.exports = { EDGE, edge, wave, wins, foot, fade }
