'use strict'
/* 归零那一场的物理。纯计算：固定步长 1/120 秒，随机数能给种子，时间从 0 数。数值照原型 ball.js。
   没有时间、没有输。球停下来会被宠物踢回去，所以完全不动也撞得满。 */
const G = 620, STEP = 1000 / 120, VMAX = 1650, LOST = 6000
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
function rng(a) { a = (a >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** on(kind, data)：wall{v} hit{i,n,full} kick demo touch（玩家在动）gone{i} full */
function createSim({ lay, hits, seed, on }) {
  const rnd = rng(seed || 1), say = on || (() => {}), { R, s, X0, X1, Y0, Y1 } = lay
  const T = lay.targets.map((p, i) => ({ k: p.k, x: p.x, y: p.y, slot: p.slot, n: 0, u: 0, p: 0, t: i, hit: -1e9, born: 260 + i * 160, full: 0, f: 0, gone: 0 }))
  const b = { x: lay.start.x, y: lay.start.y, vx: 60, vy: 0, sq: 0, sa: 0, r: 0 }, P = { x: lay.pet.x, y: lay.pet.y, r: lay.pet.r, at: -1e9, w: 0 }
  const S = { b, T, P, now: 0, trail: [], rings: [], moved: false, over: false, aim: null, zone: null }   // zone：气泡底下那块，球只路过、不停
  // 完全不动时，宠物踢的那一脚算几下：原型是 2；发布者把颗数和下数都填得很满时按剩下的时间多算，一分钟内总能撞满（30 秒后每一下都算）
  const boost = () => Math.max(2, Math.ceil(T.reduce((a, q) => a + hits - q.n, 0) / Math.max(1, (40000 - S.now) / 5000)))
  const fly = 0.46 * Math.max(1, (Y1 - Y0) / 644)
  let acc = 0, idle = 0, wall = -1e9, id = 0, half = 0, wind = 0, lastHit = 0
  let tilt = null, tref = null, tstill = 0

  const cap = () => { const m = Math.hypot(b.vx, b.vy); if (m > VMAX) { b.vx *= VMAX / m; b.vy *= VMAX / m } }
  const touch = () => { wind = 0; S.aim = null; say('touch', {}) }
  function push(x, y) { if (!Number.isFinite(x) || !Number.isFinite(y)) return; b.vx += x; b.vy += y; cap(); if (Math.hypot(x, y) > 40) touch() }
  function boom(x, y, v, nx, ny) { b.sq = Math.min(0.42, v / 2600); b.sa = Math.atan2(ny, nx); if (v > 260) S.rings.push({ x, y, t: 0, v: v / VMAX }) }
  const open = () => T.filter((q) => q.n < hits)
  const lost = () => !S.over && S.now - lastHit > LOST
  const near = () => open().reduce((m, q) => (Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? q : m))
  function shoot(q, off, f) {
    const g = G * pull(), tx = q.x + off
    b.vx = (tx - b.x) / f; b.vy = (q.y + (b.y > q.y ? 26 : -8) - b.y) / f - 0.5 * g * f
  }
  function kick() {
    const a = open(), q = a[Math.floor(rnd() * a.length)]; if (!q) return
    P.at = S.now; P.w = 0; idle = 0; wind = 0; S.aim = null
    shoot(q, (rnd() - 0.5) * 40, fly); boom(b.x, b.y, 700, b.vx, b.vy); say('kick', {})
  }
  const under = (m) => { const z = S.zone; return !!z && b.x > z.l - m && b.x < z.r + m && b.y > z.t - m && b.y < z.b + m }
  /** 示范：球缩一下，自己朝最近的那颗空心撞过去。什么时候示范由外面的 core/nudge 说了算。
      正被踢出去、在气泡底下时做不了，回 false，外面等一会儿再叫 */
  function demo() { const a = open(); if (!a.length || wind || S.over || S.now < 520 || S.now - P.at < 1500 || under(R)) return false; wind = S.now + 340; S.aim = near(); say('demo', {}); return true }
  function score(q, v) {
    if (S.now - q.hit < 190 || v < 150) return
    q.hit = S.now; lastHit = S.now; q.p = 1; q.n = Math.min(hits, q.n + (!S.moved && (S.now - P.at < 900 || S.now > 30000) ? boost() : 1))
    const full = q.n >= hits; if (full) q.full = S.now + 260
    say('hit', { i: T.indexOf(q), n: q.n, full, v })
    if (!open().length) S.over = true
  }
  /** 手机搁在桌上：读数一丝不动，就当没有感应，球照样往下滚到宠物那儿 */
  const live = () => tilt && tstill < 1600
  const pull = () => (live() ? clamp(0.55 + tilt.y * 0.6, -0.6, 1) : 1)

  function step(dt) {
    const now = (S.now += dt * 1000), ground = b.y > Y1 - R - 2; tstill += dt * 1000
    if (wind) { b.vx *= Math.exp(-dt * 12); b.vy *= Math.exp(-dt * 12); b.sq = Math.min(0.3, b.sq + dt * 1.6); b.sa = Math.atan2(S.aim.y - b.y, S.aim.x - b.x); if (now >= wind) { const q = S.aim; wind = 0; S.aim = null; if (q.n < hits) shoot(q, 0, 0.42) } }
    else {
      b.vx += (live() ? tilt.x * 900 : ground ? clamp(P.x - 30 - b.x, -1, 1) * 420 : 0) * dt
      b.vy += G * pull() * dt
    }
    // 6 秒没撞到空着的（一直在晃也算）：球自己往最近的那颗偏，偏到撞上为止
    if (!wind && lost()) {
      const q = near(), dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy) || 1, k = 1 - Math.exp(-dt * 5)
      b.vx += (dx / d * 520 - b.vx) * k; b.vy += (dy / d * 520 - b.vy) * k
    }
    // 停在气泡底下会挡字：慢下来就往最近的空边滑出去。底下、右边贴着墙没地方去，就不往那边
    if (!wind && under(R) && Math.hypot(b.vx, b.vy) < 300) {
      const z = S.zone, go = [[b.x - z.l + R, -1, 0, z.l - R > X0 + R], [z.r + R - b.x, 1, 0, z.r + R < X1 - R], [z.b + R - b.y, 0, 1, z.b + R < Y1 - R]].filter((q) => q[3]).sort((p, q) => p[0] - q[0])[0]
      if (go) { b.vx += go[1] * 1500 * dt; b.vy += (go[2] ? 1500 : -G * pull()) * dt }
    }
    const air = Math.exp(-dt * 0.16); b.vx *= ground ? Math.exp(-dt * 0.5) : air; b.vy *= air
    const N = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9))
    for (let i = 0; i < N; i++) {
      b.x += b.vx * dt / N; b.y += b.vy * dt / N
      if (now <= 520) {   // 刚掉下来就压在空心、宠物上：先慢慢让出来，不瞬移
        for (const q of T) { const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1, r = s * 9 + R; if (d < r) { const m = Math.min(r - d, 420 * dt / N); b.x += dx / d * m; b.y += dy / d * m } }
        const px = b.x - P.x, py = b.y - P.y, pd = Math.hypot(px, py) || 1, pr = P.r + R; if (pd < pr) { const m = Math.min(pr - pd, 420 * dt / N); b.x += px / pd * m; b.y += (py / pd || -1) * m }
      } else {
        for (const q of T) {
          if (q.full) continue
          const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1, r = s * 9 + R; if (d >= r) continue
          const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = q.x + ux * r; b.y = q.y + uy * r; if (w <= 0) continue
          const m = lost() && w < 150 ? w + 460 : 1.86 * w   // 贴着蹭不算撞：先弹开，再撞回来
          b.vx += m * ux; b.vy += m * uy; boom(b.x - ux * R, b.y - uy * R, w, ux, uy); score(q, w)
        }
        const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1
        if (d < P.r + R && !S.over && now - P.at > 420) {
          const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = P.x + ux * (P.r + R); b.y = P.y + uy * (P.r + R)
          if (w > 0) { b.vx += 1.5 * w * ux; b.vy += 1.5 * w * uy }
          if (now - P.at > (S.moved ? 900 : 700)) { if (!P.w) P.w = now; if (w > 240 || now - P.w > 340) kick() }
        }
      }
      // 墙最后算：不管前面被谁顶了一下，球都在框里。已经往回走的（刚被踢出去）不再减速
      let v = 0, nx = 0, ny = 0
      if (b.x < X0 + R) { b.x = X0 + R; if (b.vx < 0) { v = -b.vx; b.vx *= -0.76; nx = 1 } } else if (b.x > X1 - R) { b.x = X1 - R; if (b.vx > 0) { v = b.vx; b.vx *= -0.76; nx = -1 } }
      if (b.y < Y0 + R) { b.y = Y0 + R; if (b.vy < 0) { v = Math.max(v, -b.vy); b.vy *= -0.76; ny = 1 } } else if (b.y > Y1 - R) { b.y = Y1 - R; if (b.vy > 0) { v = Math.max(v, b.vy); b.vy = b.vy < 46 ? 0 : -b.vy * 0.6; ny = -1 } }
      if (v > 90) { if (now - wall > 60) say('wall', { v }); wall = now; boom(b.x, b.y, v, nx, ny) }
    }
    b.r += b.vx * dt / R; if (!wind) b.sq *= Math.exp(-dt * 11)
    if (!S.over && now > 520 && !wind) {
      idle = Math.hypot(b.vx, b.vy) < 30 ? idle + dt : 0
      // 停住了，或者很久没碰到东西又跑得很慢（夹在两样东西中间来回蹭）：宠物来一脚
      const dry = now - Math.max(lastHit, P.at)
      if (idle > 2.4 || (dry > 9000 && Math.hypot(b.vx, b.vy) < 160) || (!S.moved && now > 30000 && dry > 2500 && ground)) kick()
    }
    T.forEach((q, i) => {
      q.t += dt; q.u += (q.n / hits - q.u) * (1 - Math.exp(-dt * 10)); q.p *= Math.exp(-dt * 5)
      if (q.full && now > q.full && !q.gone) { q.f = Math.min(1, q.f + dt / 0.46); if (q.f >= 1) { q.gone = now; say('gone', { i }); if (T.every((x) => x.gone)) say('full', {}) } }
    })
    if ((half ^= 1)) { S.trail.push([b.x, b.y, id++ % 997]); if (S.trail.length > 16) S.trail.shift() }
    S.rings.forEach((r) => { r.t += dt / 0.36 }); while (S.rings[0] && S.rings[0].t >= 1) S.rings.shift()
  }
  Object.assign(S, {
    push, kick, demo, touch, under,
    place(p) { P.x = p.x; P.y = p.y; P.r = p.r },
    /** 倾斜 {x,y}，-1～1；没有感应传 null */
    tilt(v) {
      if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) { tilt = null; return }
      tilt = { x: clamp(v.x, -1, 1), y: clamp(v.y, -1, 1) }
      if (!tref || Math.hypot(tilt.x - tref.x, tilt.y - tref.y) > 0.012) { if (tref && Math.hypot(tilt.x - tref.x, tilt.y - tref.y) > 0.12) touch(); tref = tilt; tstill = 0 }
    },
    /** 过了 ms 毫秒。切后台回来、掉帧，最多补 80 毫秒 */
    advance(ms) { acc += clamp(Number(ms) || 0, 0, 80); while (acc >= STEP) { acc -= STEP; step(STEP / 1000) } },
  })
  return S
}
module.exports = { createSim, rng, STEP }
