'use strict'
// 揭开的算法(原型 scroll.js),不依赖微信。reveal.wxs / sky.js 里各有一份同样的式子(WXS 与 worklet 都不能 require 普通模块),
// 三份由 tests/playrun/m7-a 逐点对拍。
const SLATS = 9
const DRIFT = 0.11 * 1.32   // 图高 132%,在框里最多挪自身的 ±11%(占框高的比例)

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
/** 框顶离滚动区顶 y、滚动区高 H → 揭到多少。框顶在 84% 处开始,48% 处揭满 */
const reveal = (y, H) => (H > 0 ? clamp((0.84 - y / H) / 0.36, 0, 1) : 0)
/** 只增不减 */
const step = (p, y, H) => Math.max(p || 0, reveal(y, H))
/** 第 i 条百叶(从下往上数)开了多少 */
const slat = (p, i) => clamp(p * 1.8 - (i / SLATS) * 0.8, 0, 1)
/** 图在框里的位移 px:框在屏下方时往下、上方时往上,所以走得比页面慢 */
const drift = (y, h, H) => (H > 0 ? clamp((y + h / 2 - H / 2) / ((H + h) / 2), -1, 1) * DRIFT * h : 0)

/** WebView 的滚动时间线:起止滚动位置 + 两头的位移。起点不能是负数,负的那一截按直线截掉 */
function timeline(y0, h, H) {
  const a = Math.max(0, y0 - H), b = y0 + h
  return b > a ? { start: Math.round(a), end: Math.round(b), from: drift(y0 - a, h, H), to: drift(y0 - b, h, H) } : null
}

const fillPet = (text, name) => String(text == null ? '' : text).replace(/\{pet\}/g, name || '')
/** 页面按路径更新时对象会临时缺字段,读的时候归一 */
function norm(data, petName) {
  const d = data && typeof data === 'object' ? data : {}
  return { id: d.id == null ? '' : String(d.id), src: String(d.src || ''), alt: fillPet(d.alt, petName) || '章节配图', seen: !!d.seen, h: d.h > 0 ? Math.round(d.h) : 0 }
}

module.exports = { SLATS, DRIFT, clamp, reveal, step, slat, drift, timeline, fillPet, norm }
