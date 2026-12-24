'use strict'
// 进场时的手：按着拖、手机歪一歪。只有认它的那套接（kit.TOUCH，末世的风雨）。画面每帧自己读 touch，这里一帧都不要。
const { holdAccelerometer } = require('../../utils/play-shake.js')
const SLOP = 8    // 挪过这么远才算拖，不到的还是轻点
const GAIN = 2    // 歪 0.5 g 算推到头
const clamp = (v) => Math.max(-1, Math.min(1, v))

/** stale：收不到松手事件的地方给，停手这么久就当放开了 */
function create({ stale, now } = {}) {
  const clock = now || Date.now
  let from = null, seen = 0, dragged = false, free = null, base = null, turn = 0
  const touch = { x: 0, y: 0, tx: 0, ty: 0, get down() { return !!from && dragged && (!stale || clock() - seen < stale) } }
  return {
    touch,
    down(x, y) { from = { x, y }; dragged = false; seen = clock(); touch.x = x; touch.y = y },
    move(x, y) {
      if (!from) return false
      dragged = dragged || Math.hypot(x - from.x, y - from.y) > SLOP
      seen = clock(); touch.x = x; touch.y = y
      return dragged
    },
    /** 松手。没拖开、没被取消的给回落指那一点，当轻点 */
    up(cancelled) { const f = from; from = null; return f && !cancelled && !dragged ? f : null },
    get dragged() { return dragged },
    /** 倾斜。要先弹隐私同意的不开：不为这个多问一次 */
    tilt(api) {
      if (free || !api || !api.getPrivacySetting) return
      const mine = turn
      api.getPrivacySetting({ success: (r) => {
        if (r.needAuthorization || mine !== turn || free) return
        free = holdAccelerometer(api, (a) => {
          if (!base) base = { x: a.x, y: a.y }
          touch.tx = clamp((a.x - base.x) * GAIN); touch.ty = clamp((base.y - a.y) * GAIN)
        })
      } })
    },
    stop() { turn += 1; if (free) free(); free = base = from = null; touch.tx = touch.ty = 0 },
  }
}
module.exports = { create }
