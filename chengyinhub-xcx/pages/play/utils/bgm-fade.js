'use strict'
/**
 * AUDIT-PLAY 3.5 / 3.6 / 3.8:主题配乐(原型 music.js:9-13, 44)。
 *   开章 1.2 秒后起播;渐入:音量从 0 起,每 90ms 加满音量的 5%(≈ 1.8 秒),期间旁白压低照样生效(level × 目标音量);
 *   渐出:玩家关掉「背景音乐」时每 60ms 降 0.05 到 0 再停。只动 InnerAudioContext.volume,没有提示音。
 *   时长乘慢放钩子 getApp().globalData.motionScale(MOTION-POP 车道),线上恒为 1。
 */
const ms = (d) => { let k = 1; try { k = Number(getApp().globalData.motionScale) } catch (e) {} return d * (k > 0 && k <= 50 ? k : 1) }
const IN_TICK_MS = 90, OUT_TICK_MS = 60, START_MS = 1200
const cancel = (c) => { if (c) { clearTimeout(c._cyFadeT); c._cyFadeT = 0 } }
/** 渐入走到哪了(0–1);没在渐入 = 1 */
const level = (c) => (c && c._cyFadeK >= 0 ? c._cyFadeK : 1)

/** target():此刻该有的满音量 */
function fadeIn(c, target) {
  cancel(c)
  c._cyFadeK = 0; c.volume = 0
  const tick = () => {
    const k = c._cyFadeK = Math.min(1, Math.round(c._cyFadeK * 100 + 5) / 100)
    c.volume = Math.round(target() * k * 1000) / 1000
    if (k < 1) c._cyFadeT = setTimeout(tick, ms(IN_TICK_MS)); else c._cyFadeK = -1
  }
  c._cyFadeT = setTimeout(tick, ms(IN_TICK_MS))
}

/** 从当前音量降到 0,再调 done() */
function fadeOut(c, done) {
  cancel(c); c._cyFadeK = -1
  const tick = () => {
    const v = Math.round((Number(c.volume) - 0.05) * 1000) / 1000
    if (!(v > 0)) return done()
    c.volume = v
    c._cyFadeT = setTimeout(tick, ms(OUT_TICK_MS))
  }
  if (!(c.volume > 0)) return done()
  c._cyFadeT = setTimeout(tick, ms(OUT_TICK_MS))
}

module.exports = { fadeIn, fadeOut, cancel, level, ms, IN_TICK_MS, OUT_TICK_MS, START_MS }
