'use strict'
/* 手机 → 手给的力。wx.onAccelerometerChange 的读数带着重力、单位是 g；慢慢变的那部分是重力，减掉剩下的才是手给的力。
   方向和 playkit-ballshake 一样：手往右一带，球往左跑。掷骰那边（run-duel/engine/shake.js）也用这一份。 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fin = Number.isFinite
/** feed(读数, 毫秒) → {x, y, m}：给骰子的力、手有多猛（米/秒²）；{ax, ay, dt}：给球的，前后摇也算进上下里 */
function createShake() {
  let g = null, last = 0
  return function feed(a, now) {
    if (!a || !fin(a.x) || !fin(a.y)) return null
    const z = fin(a.z) ? a.z : 0
    if (!g) { g = { x: a.x, y: a.y, z }; last = now; return null }
    const dt = clamp(now - last, 5, 60) / 1000; last = now
    const k = 1 - Math.exp(-dt * 5)
    g.x += (a.x - g.x) * k; g.y += (a.y - g.y) * k; g.z += (z - g.z) * k
    const x = (a.x - g.x) * 9.80665, y = (a.y - g.y) * 9.80665, d = (z - g.z) * 9.80665, m = Math.hypot(x, y)
    return { x: m > 1.5 ? -x * dt * 210 : 0, y: m > 1.5 ? y * dt * 210 : 0, m, ax: x, ay: Math.hypot(y, d) * (Math.abs(y) > Math.abs(d) ? Math.sign(y) : Math.sign(d)), dt }
  }
}
module.exports = { createShake }
