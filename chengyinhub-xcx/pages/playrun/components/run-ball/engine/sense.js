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
/** 手指直接玩球（单位都是设计像素）。按在球上就抓住，松手甩出去；从别处划过来碰到球，把它拨走；点一下，球朝那儿跳。
    sim 要有 b、over、hold(点|null)、fling(vx, vy)、push(x, y)。回的字是刚做成的那件事：grab / bat / fling / tap / '' */
function createHand(sim, R) {
  let h = null, bat = -1e9
  const speed = (q) => { const a = q[0], z = q[q.length - 1], t = Math.max(0.016, (z[2] - a[2]) / 1000); return [(z[0] - a[0]) / t, (z[1] - a[1]) / t] }
  const add = (p) => { h.q.push(p); while (h.q.length > 2 && p[2] - h.q[0][2] > 90) h.q.shift() }   // 出手快慢只看最后 90 毫秒
  return {
    get on() { return !!h },
    get held() { return !!(h && h.held) },
    down(x, y, t) {
      h = { s: [x, y], p: [x, y, t], q: [[x, y, t]], far: 0, held: !sim.over && Math.hypot(x - sim.b.x, y - sim.b.y) < R + 26 }
      if (h.held) sim.hold([x, y]); return h.held ? 'grab' : ''
    },
    move(x, y, t) {
      if (!h) return ''
      const o = h.p, b = sim.b, dx = x - o[0], dy = y - o[1], L = dx * dx + dy * dy
      h.p = [x, y, t]; h.far = Math.max(h.far, Math.hypot(x - h.s[0], y - h.s[1])); add(h.p)
      if (h.held) { sim.hold([x, y]); return '' }
      const u = L ? clamp(((b.x - o[0]) * dx + (b.y - o[1]) * dy) / L, 0, 1) : 0
      if (sim.over || t - bat < 160 || Math.hypot(o[0] + dx * u - b.x, o[1] + dy * u - b.y) >= R + 12) return ''
      const v = speed(h.q); bat = t; sim.fling(v[0], v[1]); return 'bat'
    },
    up(t) {
      const q = h; h = null; if (!q) return ''
      if (q.held) { sim.hold(null); const v = t - q.p[2] > 90 ? [0, 0] : speed(q.q); if (Math.hypot(v[0], v[1]) > 200) { sim.fling(v[0] * 1.1, v[1] * 1.1); return 'fling' } }
      if (sim.over || q.far >= 9) return ''
      const dx = q.s[0] - sim.b.x, dy = q.s[1] - sim.b.y, d = Math.hypot(dx, dy)
      if (q.held) sim.push(0, -620); else sim.push(dx / d * 560, dy / d * 560 - 120)
      return 'tap'
    },
    drop() { if (h && h.held) sim.hold(null); h = null },
  }
}
module.exports = { tiltOf, createShake, createHand }
