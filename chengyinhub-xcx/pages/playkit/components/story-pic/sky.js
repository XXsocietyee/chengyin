'use strict'
// Skyline:applyAnimatedStyle 的 updater 工厂。跑在 UI 线程,常量在这里定住,共享变量跨线程同步。式子同 model.js(测试逐点对拍)。
// g = { top, y0, H, h, p, fin }:top 是故事页的滚动位置(页面给),其余由组件量到后写入。

/** 第 i 扇窗(img = 窗里那张图,反着挪回来)。band 是边宽,百叶传 -1。只有第一扇的窗记进度、报揭满 */
function winUpdater(g, band, i, img, runOnJS, onFull, fit) {
  const { top, y0, H, h, p, fin } = g
  const lead = i === 0 && !img
  return () => {
    'worklet'
    const y = y0.value - top.value, V = H.value, hh = h.value
    const q = Math.max(p.value, V > 0 ? Math.min(Math.max((0.84 - y / V) / 0.36, 0), 1) : 0)
    if (lead) {
      if (q > p.value) p.value = q
      if (q >= 1 && !fin.value) { fin.value = 1; runOnJS(onFull)() }
    }
    const t = band < 0 ? (1 - Math.min(Math.max(q * 1.8 - i / 9 * 0.8, 0), 1)) * (hh / 9 + 1) : (1 - q * (1 + band)) * hh
    if (!img) return { transform: 'translateY(' + t.toFixed(2) + 'px)' }
    const k = V > 0 && !fit ? Math.min(Math.max((y + hh / 2 - V / 2) / ((V + hh) / 2), -1), 1) : 0
    return { transform: 'translateY(' + (k * 0.1452 * hh - t).toFixed(2) + 'px)' }
  }
}
/** 图在框里慢一点。只有位移,不重画图 */
function driftUpdater(g) {
  const { top, y0, H, h } = g
  return () => {
    'worklet'
    const k = H.value > 0 ? Math.min(Math.max((y0.value - top.value + h.value / 2 - H.value / 2) / ((H.value + h.value) / 2), -1), 1) : 0
    return { transform: 'translateY(' + (k * 0.1452 * h.value).toFixed(2) + 'px)' }
  }
}
module.exports = { winUpdater, driftUpdater }
