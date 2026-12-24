'use strict'
// 揭开的算法(原型 scroll.js),不依赖微信。reveal.wxs / sky.js 里各有一份同样的式子(WXS 与 worklet 都不能 require 普通模块),
// 三份由 tests/playrun/m7-a 逐点对拍。
const SLATS = 9
const BAND = { soft: 0.35, flat: 0, melt: 0.6 }   // 边有多宽,占框高的几分之几
const STILL = 200, REST = 360   // 手停多久算停住、停住以后多久追满（毫秒）。和 App 同一组数
const DRIFT = 0.11 * 1.32   // 图高 132%,在框里最多挪自身的 ±11%(占框高的比例)

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
/** 框顶离滚动区顶 y、滚动区高 H → 揭到多少。框顶在 84% 处开始,48% 处揭满 */
const reveal = (y, H) => (H > 0 ? clamp((0.84 - y / H) / 0.36, 0, 1) : 0)
/** 只增不减 */
const step = (p, y, H) => Math.max(p || 0, reveal(y, H))
/** 停手 ms 毫秒以后揭到多少：先等 STILL，再用 REST 追满。p 是停手那一刻的进度 */
const rest = (p, ms) => { const k = clamp((ms - STILL) / REST, 0, 1); return p + (1 - p) * k * (2 - k) }
/** 停住以后要不要自己合完：露着的，已经揭开一点，或者整张都在屏里了（滚到底的矮图，永远到不了 84% 那条线） */
const due = (p, y, h, H) => y < H && y + h > 0 && (p > 0 || y + h <= H)
/** 第 i 条百叶(从下往上数)开了多少 */
const slat = (p, i) => clamp(p * 1.8 - (i / SLATS) * 0.8, 0, 1)
/** 第 i 扇窗离它揭满的位置还差多少 px。一扇窗:窗高 = 框高 × (1 + 边宽),从框底一直推到边整条出框;百叶:每条在自己那一格里往上推 */
const shift = (kind, p, i, h) => (kind === 'slat' ? (1 - slat(p, i)) * (h / SLATS + 1) : (1 - p * (1 + BAND[kind])) * h)
/** 图在框里的位移 px:框在屏下方时往下、上方时往上,所以走得比页面慢 */
const drift = (y, h, H) => (H > 0 ? clamp((y + h / 2 - H / 2) / ((H + h) / 2), -1, 1) * DRIFT * h : 0)

/** WebView 的滚动时间线:起止滚动位置 + 两头的位移。起点不能是负数,负的那一截按直线截掉 */
function timeline(y0, h, H) {
  const a = Math.max(0, y0 - H), b = y0 + h
  return b > a ? { start: Math.round(a), end: Math.round(b), from: drift(y0 - a, h, H), to: drift(y0 - b, h, H) } : null
}

/** 页面按路径更新时对象会临时缺字段,读的时候归一 */
function norm(data) {
  const d = data && typeof data === 'object' ? data : {}
  return { id: d.id == null ? '' : String(d.id), src: String(d.src || ''), seen: !!d.seen, h: d.h > 0 ? Math.round(d.h) : 0, fit: !!d.fit, r: d.r > 0 ? +d.r : 0 }
}

module.exports = { SLATS, BAND, DRIFT, STILL, REST, rest, due, clamp, reveal, step, slat, shift, drift, timeline, norm }
