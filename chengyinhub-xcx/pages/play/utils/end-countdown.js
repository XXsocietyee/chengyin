// r17 D8:活动局 play 顶栏「距活动结束 X 分钟」。只读 /api/play/nodes 的 playUntil(服务端算好:活动结束,
// 或结束前已开局 = 结束 + 宽限)与 playUntilInGrace;用服务端时刻,不自己推宽限。剩 2 小时内才出。
const SHOW_WITHIN_MS = 2 * 3600 * 1000

function text(until, inGrace, now) {
  if (!(until > 0)) return ''
  const left = until - (now || Date.now())
  if (left <= 0 || left > SHOW_WITHIN_MS) return ''
  const min = Math.max(1, Math.ceil(left / 60000))
  return (inGrace ? '活动已结束 · 本局还可玩 ' : '距活动结束 ') + min + ' 分钟'
}

module.exports = { text, SHOW_WITHIN_MS }
