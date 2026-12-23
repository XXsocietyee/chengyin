'use strict'
// Skyline:applyAnimatedStyle 的 updater 工厂。跑在 UI 线程,常量在这里定住,共享变量跨线程同步。式子同 model.js(测试逐点对拍)。
// g = { top, y0, H, h, p, fin }:top 是故事页的滚动位置(页面给),其余由组件量到后写入。

/** 盖层。i < 0 = 整块上移;否则第 i 条百叶。只有第一个(整块 / 第 0 条)记进度、报揭满 */
function plateUpdater(g, i, runOnJS, onFull) {
  const { top, y0, H, p, fin } = g
  const lead = i <= 0
  return () => {
    'worklet'
    const t = H.value > 0 ? Math.min(Math.max((0.84 - (y0.value - top.value) / H.value) / 0.36, 0), 1) : 0
    const q = Math.max(p.value, t)
    if (lead) {
      if (q > p.value) p.value = q
      if (q >= 1 && !fin.value) { fin.value = 1; runOnJS(onFull)() }
    }
    if (i < 0) return { transform: 'translateY(' + (q * -100).toFixed(2) + '%)' }
    const s = Math.min(Math.max(q * 1.8 - i / 9 * 0.8, 0), 1)
    return { transform: 'scaleY(' + (1 - s).toFixed(4) + ')' }
  }
}
/** 图在框里慢一点。只有位移,不碰盖层、不重画图 */
function driftUpdater(g) {
  const { top, y0, H, h } = g
  return () => {
    'worklet'
    const k = H.value > 0 ? Math.min(Math.max((y0.value - top.value + h.value / 2 - H.value / 2) / ((H.value + h.value) / 2), -1), 1) : 0
    return { transform: 'translateY(' + (k * 0.1452 * h.value).toFixed(1) + 'px)' }
  }
}
module.exports = { plateUpdater, driftUpdater }
