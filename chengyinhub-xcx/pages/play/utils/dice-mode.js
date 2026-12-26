'use strict'
// 宠物模式回到故事以后页面要接着做的（网页 proto/run/site/pet.js 的 goStop）。只有掷骰主题走得到。
const ABOVE = 160, OPEN = 350, AGAIN = 1600   // 卡顶停在正文框下面 160；350 毫秒后开题；这一站做完 1.6 秒再回宠物模式
const LOOK = 200, IDLE = 25                   // 开题被拦下了（太远、点了取消）：等 5 秒没动静就不再盯
const same = (a, b) => String(a) === String(b)

/** 滚到这一站那张卡；Skyline 里不在屏上的量不到，卡本来就在正文最后 */
function toCard(page) {
  page.createSelectorQuery().select('#nextSeat').boundingClientRect().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true }).exec((r) => {
    const [seat, box] = r || []
    if (page._playDisposed || !box || !box.node || !box.node.scrollTo) return
    const max = box.scrollHeight - (page.data.tail || 0) - box.height, to = seat && seat.width ? Math.min(max, box.scrollTop + seat.top - box.top - ABOVE) : max
    if (to >= 0) box.node.scrollTo({ top: to, animated: false })
  })
}

/** later 是能跟着页面一起收掉的定时；scene() 总控现在那一场；open() 进宠物模式 */
function toStop({ page, later, scene, open }) {
  const id = (page.data.nextNode || {}).nodeId
  if (id == null) return
  let idle = 0, quizzed = false
  const done = () => (page.data.nodes || []).some((n) => n.done && same(n.nodeId, id))
  const look = () => {
    const s = scene()
    if (page._playDisposed || s === 'pet') return
    if (s === 'story' && done()) { later(() => { if (scene() === 'story' && !page.data.allDone) open() }, AGAIN); return }
    if (s === 'quiz') quizzed = true
    else if (s === 'story' && (quizzed || !page._going && (idle += 1) > IDLE)) return   // 题收起来了还没做完：玩家自己退的
    later(look, LOOK)
  }
  toCard(page)
  later(() => { if (scene() === 'story' && page.goStop && page.goStop(id)) look() }, OPEN)
}

module.exports = { toStop, ABOVE, OPEN, AGAIN }
