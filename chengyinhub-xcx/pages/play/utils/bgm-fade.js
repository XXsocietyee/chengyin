'use strict'
/**
 * AUDIT-PLAY 3.5 / 3.6:主题配乐渐入、渐出(原型 music.js:9-13)。
 *   渐入:play 之后音量从 0 起,每 90ms 加满音量的 5%(≈ 1.8 秒到位);期间旁白压低照样生效(level × 当前目标音量)。
 *   渐出:玩家关掉「背景音乐」时,每 60ms 降 0.05 直到 0 再停,不是一刀切。
 * 时长乘慢放钩子(utils/motion-scale.js)。只动 InnerAudioContext.volume,没有提示音。
 */
const { ms } = require('../../../utils/motion-scale.js')

const STEP = 0.05
const IN_TICK_MS = 90
const OUT_TICK_MS = 60

const round = (v) => Math.max(0, Math.min(1, Math.round(v * 1000) / 1000))

function cancel(ctx) {
  if (!ctx) return
  if (ctx._cyFadeT) clearTimeout(ctx._cyFadeT)
  ctx._cyFadeT = 0
}

/** 渐入里走到哪了(0–1);没在渐入 = 1。压低音量时乘它,免得一压一抬把渐入跳过去。 */
function level(ctx) {
  return ctx && typeof ctx._cyFadeK === 'number' ? ctx._cyFadeK : 1
}

/** target():此刻该有的满音量(压没压低由调用方算) */
function fadeIn(ctx, target) {
  if (!ctx) return
  cancel(ctx)
  ctx._cyFadeK = 0
  try { ctx.volume = 0 } catch (e) {}
  const tick = () => {
    ctx._cyFadeK = Math.min(1, Math.round((ctx._cyFadeK + STEP) * 100) / 100)
    try { ctx.volume = round(target() * ctx._cyFadeK) } catch (e) { ctx._cyFadeK = 1 }
    if (ctx._cyFadeK < 1) ctx._cyFadeT = setTimeout(tick, ms(IN_TICK_MS))
    else { ctx._cyFadeT = 0; delete ctx._cyFadeK }
  }
  ctx._cyFadeT = setTimeout(tick, ms(IN_TICK_MS))
}

/** 从当前音量降到 0,再调 done()(停 / 销毁由调用方做) */
function fadeOut(ctx, done) {
  if (!ctx) { if (done) done(); return }
  cancel(ctx)
  delete ctx._cyFadeK
  let v = Number(ctx.volume)
  if (!(v > 0)) { if (done) done(); return }
  const tick = () => {
    v = round(v - STEP)
    if (v <= 0) { ctx._cyFadeT = 0; if (done) done(); return }
    try { ctx.volume = v } catch (e) { ctx._cyFadeT = 0; if (done) done(); return }
    ctx._cyFadeT = setTimeout(tick, ms(OUT_TICK_MS))
  }
  ctx._cyFadeT = setTimeout(tick, ms(OUT_TICK_MS))
}

module.exports = { fadeIn, fadeOut, cancel, level, STEP, IN_TICK_MS, OUT_TICK_MS }
