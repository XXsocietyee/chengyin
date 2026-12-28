'use strict'
/* 恢复球的物理和数数。纯计算：固定步长 1/120 秒，时间从 0 数。随机数从外面给。
   摇手机推球，感应不可用时可以点按推球。球碰一次屏幕边算 1，碰到一颗小心算 2。没有施力的碰撞一下不算；
   两次至少隔 GAP 毫秒，同一条边要离开 AWAY 再回来才算下一次。 */
const STEP = 1000 / 120, VMAX = 2300, SLOW = 0.78, BACK = 0.93, GAP = 120, AWAY = 22, REST = 26, DROP = 2.4, HIT = 80, BIT = 21
/* 摇一下的力 → 推多快：轻轻摇也走得动，猛摇不会快得看不清。a 是去掉重力的加速度（米/秒²），dt 秒 */
const SHAKE = 3.5, GAIN = 520, SOFT = 9, LOSS = 0.4   // 逆着球走的那半下只算四成：球越摇越快，不会在原地抖
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const shove = (x, y, dt) => { const m = Math.hypot(x, y); if (!(m > SHAKE)) return null; const k = GAIN * dt / (1 + m / SOFT); return [x * k, y * k] }

/** box {X0, X1, Y0, Y1, R}；keep [{x, y, w, h}…] 大数字、「摇一摇手机」、气泡那几块，小心不摆进去；start {x, y}；pet {x, y, r}；need 一共几次；left 上次还差几次；rnd 0～1 的随机数
    on(kind, d)：wall{v} count{left, by, edge} bit{i, x, y} ten{left} over{} */
function createBounce({ box, start, pet, need, left, keep, rnd, on }) {
  const { X0, X1, Y0, Y1, R } = box, say = on || (() => {}), P = Object.assign({}, pet)
  const side = P.x > (X0 + X1) / 2 ? -1 : 1, rest = [clamp(P.x + side * (P.r + 44), X0 + R + 8, X1 - R - 8), clamp(P.y + 12, Y0 + R + 8, Y1 - R - 8)]   // 掉下来停在宠物脚边，气泡和大数字都不挡它
  const b = { x: start.x, y: start.y, vx: (rest[0] - start.x) * DROP, vy: (rest[1] - start.y) * DROP, sq: 0, sa: 0, r: 0 }, S = { b, P, bits: [], trail: [], rings: [], now: 0, left: left > 0 ? Math.min(need, left) : need, live: false, over: false, fresh: true }
  const armed = [true, true, true, true]; let acc = 0, last = -1e9, wall = -1e9, id = 0, half = 0
  const shut = (x, y) => (keep || []).some((o) => Math.abs(x - o.x) < o.w / 2 + BIT && Math.abs(y - o.y) < o.h / 2 + BIT)
  const cap = () => { const m = Math.hypot(b.vx, b.vy); if (m > VMAX) { b.vx *= VMAX / m; b.vy *= VMAX / m } }
  /** 换个地方：离球、离宠物、离别的几颗都远一点；试三十次取最空的 */
  function seat(q) {
    let best = [X0 + 60, Y0 + 60], far = -1
    for (let i = 0; i < 30; i++) {
      const x = X0 + 44 + rnd() * (X1 - X0 - 88), y = Y0 + 50 + rnd() * (Y1 - Y0 - 190)   // 最底下留给宠物和按钮
      const d = shut(x, y) ? -1 : Math.min(Math.hypot(x - b.x, y - b.y), Math.hypot(x - P.x, y - P.y) - P.r + 20, ...S.bits.filter((o) => o !== q).map((o) => Math.hypot(x - o.x, y - o.y)))
      if (d > far) { far = d; best = [x, y] }
    }
    q.x = best[0]; q.y = best[1]; q.born = S.now + 160; q.pop = 0
  }
  for (let i = 0; i < 3; i++) { const q = { x: 0, y: 0, born: 0, pop: 0, px: 0, py: 0 }; seat(q); q.born = 300 + i * 140; S.bits.push(q) }
  function count(by, edge) {
    if (S.over || !S.live) return false
    const was = S.left; S.left = Math.max(0, was - by); last = S.now; say('count', { left: S.left, by, edge })
    if (Math.ceil(was / 10) !== Math.ceil(S.left / 10)) say('ten', { left: S.left })
    if (!S.left) { S.over = true; b.vx = b.vy = 0; say('over', {}) }   // 数完就按住，等服务器的时候一点不动
    return true
  }
  function edge(i, v) {
    if (v > HIT) { if (S.now - wall > 60) { say('wall', { v }); wall = S.now } b.sq = Math.min(0.42, v / 2600); b.sa = i < 2 ? 0 : Math.PI / 2; if (v > 260) S.rings.push({ x: b.x, y: b.y, t: 0, v: v / VMAX }) }
    if (v > HIT && armed[i] && S.now - last >= GAP) count(1, i)
    armed[i] = false
  }
  function step(dt) {
    S.now += dt * 1000; if (S.over) { b.sq *= Math.exp(-dt * 11); S.trail.shift(); fade(dt); return }
    const f = Math.exp(-dt * (S.fresh ? DROP : SLOW)); b.vx *= f; b.vy *= f
    const n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9))
    for (let k = 0; k < n && !S.over; k++) {
      b.x += b.vx * dt / n; b.y += b.vy * dt / n
      if (b.x < X0 + R) { const v = -b.vx; b.x = X0 + R; b.vx = Math.abs(b.vx) * BACK; edge(0, v) } else if (b.x > X1 - R) { const v = b.vx; b.x = X1 - R; b.vx = -Math.abs(b.vx) * BACK; edge(1, v) }
      if (b.y < Y0 + R) { const v = -b.vy; b.y = Y0 + R; b.vy = Math.abs(b.vy) * BACK; edge(2, v) } else if (b.y > Y1 - R) { const v = b.vy; b.y = Y1 - R; b.vy = -Math.abs(b.vy) * BACK; edge(3, v) }
      const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1
      if (d < P.r + R) { const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = clamp(P.x + ux * (P.r + R), X0 + R, X1 - R); b.y = clamp(P.y + uy * (P.r + R), Y0 + R, Y1 - R); if (w > 0) { b.vx += 1.9 * w * ux; b.vy += 1.9 * w * uy; if (w > 200) say('pet', { v: w }) } }
      if (S.live && !S.over) for (let i = 0; i < 3; i++) {
        const q = S.bits[i]; if (S.now < q.born || Math.hypot(b.x - q.x, b.y - q.y) > R + BIT) continue
        q.px = q.x; q.py = q.y; q.at = S.now; say('bit', { i, x: q.x, y: q.y }); count(2, -1); seat(q); if (S.over) break
      }
    }
    if (b.x > X0 + R + AWAY) armed[0] = true; if (b.x < X1 - R - AWAY) armed[1] = true; if (b.y > Y0 + R + AWAY) armed[2] = true; if (b.y < Y1 - R - AWAY) armed[3] = true
    if (Math.hypot(b.vx, b.vy) < REST) { b.vx = b.vy = 0; S.live = false }
    b.r += b.vx * dt / R; b.sq *= Math.exp(-dt * 11)
    if ((half ^= 1)) { S.trail.push([b.x, b.y, id++ % 997]); if (S.trail.length > 16) S.trail.shift() }
    fade(dt)
  }
  function fade(dt) { S.rings.forEach((r) => { r.t += dt / 0.36 }); while (S.rings[0] && S.rings[0].t >= 1) S.rings.shift() }
  /** 宠物站定了、走开了 */
  S.place = (p) => Object.assign(P, p)
  /** 手机这一下的加速度（去掉重力，米/秒²），往右、往上为正；离上一下 dt 秒。摇得动才回 true */
  S.shake = (x, y, dt) => { const p = Number.isFinite(x) && Number.isFinite(y) && shove(-x, y, clamp(dt, 0.004, 0.06)); if (!p || S.over) return false; const o = b.vx * p[0] + b.vy * p[1] < 0 ? LOSS : 1; b.vx += p[0] * o; b.vy += p[1] * o; cap(); S.live = true; S.fresh = false; return true }
  // 点按只给球初速度；仍由场地碰撞、离边和间隔决定计数。
  S.tap = () => {
    if (S.over) return
    const right = S.live ? b.vx >= 0 : b.x < (X0 + X1) / 2
    const down = S.live ? b.vy >= 0 : b.y < (Y0 + Y1) / 2
    b.vx = right ? 1250 : -1250
    b.vy = down ? 640 : -640
    S.live = true; S.fresh = false
  }
  /** 过了 ms 毫秒。切后台回来、掉帧，最多补 80 毫秒 */
  S.advance = (ms) => { acc += clamp(Number(ms) || 0, 0, 80); while (acc >= STEP) { acc -= STEP; step(STEP / 1000) } }
  return S
}
module.exports = { createBounce, GAP, STEP }
