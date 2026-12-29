'use strict'
// 开了掷骰的主题：按钮按下去先震一下，等服务器的时候按钮里有样子。没开的一处不变。
// 发几次、用哪个键、断了怎么核对，还是原来那几处管；这里只管样子，不替它再发。
const act = require('../../../utils/act.js')
const PLAIN = ['noop', 'onStoryTap', 'onKitAreaTap', 'constructor']   // 挡板和整片能点的正文，不是按钮
const on = (page) => !!(page.data.dice && page.data.dice.on)

/** 页面上绑着的每个点击，先震再办。只包一次；掷骰关了就和没包一样 */
function feel(page) {
  if (page._tapFeel) return
  page._tapFeel = true
  for (const k in page) {
    const fn = page[k]
    if (typeof fn !== 'function' || k[0] === '_' || (k !== 'onStoryTap' && PLAIN.includes(k))) continue
    page[k] = function (e) {
      const d = page.data
      if (e?.type === 'tap' && k !== 'onStoryTap' && on(page)) act.press()
      const waiting = d?.order === 'read' && d.dice?.on && d.dice.scene === 'boot' && d.dice.lock && !d.dice.lost
      // 按下时还没接回，松开时已经接回：这一按仍不算。下一次按下重新判。
      if (k === 'onStationTouch' && e?.type === 'touchstart') page._heldStation = waiting
      if (page._heldStation && (k === 'onStationTouch' || k === 'onSeatGo' || k === 'onDiceLead')) return
      if (waiting && k !== 'openLeaveConfirm' && !d.leavePop?.show &&
          (e?.type === 'tap' || k === 'onSeatGo' || k === 'goStop' || k === 'onStoryTap')) return
      return fn.apply(this, arguments)
    }
  }
}

/** job 是已经发出去的那一次。data.act[key] 跟着它走，原样还回去；lost(结果) 说没说没送到；hold：它自己等满 35 秒才收，之前一直是「等着」 */
function wait(page, key, job, lost, hold) {
  if (!on(page)) return job
  const jobs = page._tapJobs || (page._tapJobs = {}), mine = { job, lost, hold }
  jobs[key] = mine
  const end = () => { mine.over = true }
  job.then(end, end)
  show(page, key)
  return job
}
function show(page, key) {
  const { job, lost, hold } = page._tapJobs[key]
  act.run(page, key, { mute: true, hold, send: () => job.then((r) => (lost && lost(r) ? { netFail: true } : r)) })
}

/** 还在路上又点了：不再发，按钮晃一下；已经写着「再试一次」的转回等着 */
function busy(page, key) { const j = on(page) && page._tapJobs && page._tapJobs[key]; if (j && !j.over) show(page, key) }

module.exports = { feel, wait, busy, drop: act.drop }
