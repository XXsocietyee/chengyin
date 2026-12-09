'use strict'
// 队伍邀请码胶囊:点开后上面那一行分三拍落定(弹出略过冲 → 压回一条 → 展开回稳)。
// 节拍是对着参考片逐帧数的(原型 invite.js),这里只管「第几拍、什么时候」,不碰 wx,单测直接跑。
// 每一拍的位移与曲线在 pages/team/detail/index.wxss 的 .ivp--ph1/2/3 里,两边的毫秒要一起改。

const OPEN_BEATS = [
  { ph: 1, at: 0 },     // 胶囊压扁掀起,上面那行从胶囊上沿弹出(100ms,起跑等 80ms)
  { ph: 2, at: 180 },   // 被压回一条(200ms)
  { ph: 3, at: 380 },   // 展开回稳(300ms),此后才可点
]
const COPIED_MS = 2200  // 「已复制」停留多久回到「复制」

/** 展开要走的拍。减弱动态:不走位移,直接落到第三拍。 */
function openPlan(reduced) {
  return reduced ? [{ ph: 3, at: 0 }] : OPEN_BEATS.map((beat) => Object.assign({}, beat))
}

/**
 * 一段节拍一个令牌:重开 / 收起 / 卸载时 next(),上一段排的定时器到点发现令牌变了就不动手。
 * clock 可注入(单测用假时钟),默认用全局 setTimeout / clearTimeout。
 */
function createBeatRunner(clock) {
  const set = (clock && clock.setTimeout) || setTimeout
  const clear = (clock && clock.clearTimeout) || clearTimeout
  let epoch = 0
  let timers = []
  return {
    next() {
      timers.forEach((id) => clear(id))
      timers = []
      epoch += 1
      return epoch
    },
    later(fn, ms) {
      const mine = epoch
      const id = set(() => {
        timers = timers.filter((t) => t !== id)
        if (mine === epoch) fn()
      }, ms)
      timers.push(id)
      return id
    },
    pending() { return timers.length },
  }
}

module.exports = { OPEN_BEATS, COPIED_MS, openPlan, createBeatRunner }
