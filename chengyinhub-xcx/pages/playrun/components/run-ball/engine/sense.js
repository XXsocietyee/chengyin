'use strict'
/* 手和手机 → 推球的力。
   倾斜：wx.onDeviceMotionChange 的 gamma、beta，折法和 pages/play/utils/tilt.js 一样。
   摇晃：wx.onAccelerometerChange 的读数带着重力、单位是 g；慢慢变的那部分是重力，减掉剩下的才是手给的力。
   方向和 playkit-ballshake 一样：手往右一带，球往左跑。 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fin = Number.isFinite

function tiltOf(res) {
  if (!res || !fin(res.gamma) || !fin(res.beta)) return null
  return { x: clamp(res.gamma / 25, -1, 1), y: clamp((res.beta - 50) / 25, -1, 1) }
}
/** feed(读数, 毫秒) → {x, y, m, tilt}：给球的力、手有多猛（米/秒²）、没有陀螺仪时用重力算的倾斜 */
function createShake() {
  let g = null, last = 0
  return function feed(a, now) {
    if (!a || !fin(a.x) || !fin(a.y)) return null
    const z = fin(a.z) ? a.z : 0
    if (!g) { g = { x: a.x, y: a.y, z }; last = now; return null }
    const dt = clamp(now - last, 5, 60) / 1000; last = now
    const k = 1 - Math.exp(-dt * 5)
    g.x += (a.x - g.x) * k; g.y += (a.y - g.y) * k; g.z += (z - g.z) * k
    const x = (a.x - g.x) * 9.80665, y = (a.y - g.y) * 9.80665, m = Math.hypot(x, y)
    const tilt = { x: clamp(-g.x / 0.4226, -1, 1), y: clamp((Math.atan2(g.y, Math.abs(g.z)) * 180 / Math.PI - 50) / 25, -1, 1) }
    return { x: m > 1.5 ? -x * dt * 210 : 0, y: m > 1.5 ? y * dt * 210 : 0, m, tilt }
  }
}
/** 按住屏幕来回晃：手往右猛地一带，球往左跑；整块场地跟着手挪一点。点一下是朝那边推一把 */
function createHand(push) {
  let h = null; const O = [0, 0], OT = [0, 0]
  return {
    O,
    get on() { return !!h },
    down(x, y, t) { h = { s: [x, y], p: [x, y, t], v: [0, 0], far: 0 } },
    move(x, y, t) {
      if (!h) return false
      const dt = Math.max(0.006, (t - h.p[2]) / 1000), a = Math.min(1, dt / 0.03)
      const nx = h.v[0] + ((x - h.p[0]) / dt - h.v[0]) * a, ny = h.v[1] + ((y - h.p[1]) / dt - h.v[1]) * a
      h.far = Math.max(h.far, Math.hypot(x - h.s[0], y - h.s[1]))
      push(-(nx - h.v[0]) * 0.8, -(ny - h.v[1]) * 0.8)
      h.v = [nx, ny]; h.p = [x, y, t]
      OT[0] = clamp((x - h.s[0]) * 0.34, -30, 30); OT[1] = clamp((y - h.s[1]) * 0.34, -30, 30)
      return h.far > 14
    },
    /** 抬手：没怎么动就是点了一下，回点的位置 */
    up() { const q = h; h = null; return q && q.far < 9 ? q.s : null },
    drop() { h = null; O[0] = O[1] = OT[0] = OT[1] = 0 },
    sway(x) { if (!h) OT[0] = x },
    tick(dt) { for (let i = 0; i < 2; i++) { if (!h) OT[i] *= Math.exp(-dt * 14); O[i] += (OT[i] - O[i]) * (1 - Math.exp(-dt * 26)) } },
  }
}
module.exports = { tiltOf, createShake, createHand }
