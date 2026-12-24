'use strict'
// 正文两头在碰到控件以前收住(原型 stage.js edges)。只在开了掷骰的主题里用;别的主题还是 index.wxss 里写死的那两道边。
// 量的是控件此刻在屏上的位置,不是猜的:顶上取最低的那个,底下取最高的那个。单位都是屏幕像素。
const FADE = 34
const GAP = 3
const PILL = 74   // 听读那颗占的高度:离底 26 + 高 48
const seen = (r) => !!(r && r.width > 0 && r.height > 0)

/** page = 正文那块,tops / bottoms = 上下各控件的框(看不见的传 null),pill = 听读在不在屏上 */
function edges({ page, tops, bottoms, pill }) {
  const H = page.height
  const top = (tops || []).filter(seen).reduce((m, r) => Math.max(m, r.bottom - page.top), 0)
  const low = (bottoms || []).filter(seen).reduce((m, r) => Math.min(m, r.top - page.top), pill ? H - PILL : H)
  return { top: Math.round(top + GAP), bottom: Math.round(H - low + GAP) }
}
/** 写在滚动区 style 上 */
function mask({ top, bottom }) {
  const g = `linear-gradient(transparent 0,transparent ${top}px,#000 ${top + FADE}px,#000 calc(100% - ${bottom + FADE}px),transparent calc(100% - ${bottom}px))`
  return `-webkit-mask-image:${g};mask-image:${g}`
}
/** 滚到底时,最后一行要整个露在控件上面:下面留多少 */
const pad = (e) => e.bottom + FADE + 10
/** 宠物的话压到听读那颗了:听读先让开 */
const yields = (bubble, pill) => seen(bubble) && seen(pill) && bubble.bottom > pill.top - 2

/** 往下读收成小圆,停 0.9 秒再展开。y = 滚动位置,put(收不收) */
function pillRest(put, wait, clear) {
  const later = wait || setTimeout
  const drop = clear || clearTimeout
  let last = null
  let timer = 0
  let min = false
  const set = (v) => { if (v !== min) { min = v; put(v) } }
  return {
    scroll(y) {
      const d = last === null ? 0 : y - last
      last = y
      drop(timer)
      if (d > 0) set(true)
      timer = later(() => set(false), 900)
    },
    /** 不是手滑的：记下位置，不收 */
    at(y) { last = y },
    free() { drop(timer) },
  }
}
module.exports = { FADE, GAP, PILL, edges, mask, pad, yields, pillRest }
