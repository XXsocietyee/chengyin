'use strict'
// 星尘进场的后半，在游戏页：星从灯那儿迎面冲来，灯一格比一格近，慢下来就是玩家的宠物，地和两颗骰子跟着到。
// 停稳以后整张慢慢变透，露出底下真的掷骰那一屏。
const L = require('./star-lens.js')
const S = require('./star-shade.js')
const { ground, soon } = require('./land.js')
const { kit, dashes } = require('./star-gl.js')
const { clamp, mix, sm, HAND, HO, LS, FADE, SWAP } = L

const OLD = L.curve([[0, 5400], [0.38, 5060], [1.115, 4800], [2.374, 4450], [3.36, 4150], [4.1, 3700]])
const TW = 260, TP = 46000 / 15
const SKIN = { bg: [10, 10, 10], ink: [242, 242, 240], acc: [233, 226, 208] }   // 星尘那一屏的底、字、点缀
const OPEN = [-2, -1, 2, 3]
const PICA = [['aP', 3], ['aU', 2]]

/**
 * o.buddy = { src: 说话那张图, cols, w, h, frames, frame() } —— 和掷骰那一屏同一张（skins/assets-manifest.js petArt(谁, 'talk', 'stage')）。
 *   frame()：底下真的那只画出来以后给它这一刻是第几格，没在说话给 -1。没有这一项就自己接着放。
 * o.die = [{ src, box: {d, x, y, w, h}, uv: [左, 上, 右, 下], win }]，远的在前，见 star-die.js。没有就不画骰子。
 */
async function back(o) {
  const { gl, w: W, h: H, buddy, die } = o, rest = o.rest || (() => Promise.resolve()), G = kit(gl)
  try {
    const at = L.place(W, H, o.at), { F, PF, PX, HZ, CY } = at, CW = gl.drawingBufferWidth, CH = gl.drawingBufferHeight
    const P = { land: G.program(S.LAND), dot: G.program(S.DOT), pic: G.program(S.PIC), veil: G.program(S.VEIL) }, D = dashes(G, W, H, 760), dyn = G.buffer()
    const tint = Object.assign({}, SKIN, o.skin), rgb = (c) => c.map((v) => v / 255), BG = rgb(tint.bg), INK = rgb(tint.ink), ACC = rgb(tint.acc), LIT = INK.map((v, i) => (v + ACC[i]) / 2)
    await rest()
    // 说话那 24 格一次传上去，之后只换取哪一格
    const pet = buddy && buddy.src ? G.tex(buddy.src, { pre: 1 }) : null
    await rest()
    const same = new Map(), once = (src, t) => { if (!same.has(src)) same.set(src, t()); return same.get(src) }     // 两颗在同一张上，只传一次
    const dice = (die || []).map((q) => Object.assign({}, q, { t: once(q.src, () => G.tex(q.src.data || q.src, q.src.data ? { w: q.src.w, h: q.src.h } : { pre: 1 })) }))
    await rest()
    P.land.ask(); P.dot.ask()
    await rest()
    P.pic.ask(); P.veil.ask(); D.P.ask()
    const r = L.rng(77), sky = new Float32Array(760 * 4)
    for (let i = 0; i < 760; i++) { sky[i * 4] = (r() * 2 - 1) * 700; sky[i * 4 + 1] = r() * 1700 - 850; sky[i * 4 + 2] = r() * 1400; sky[i * 4 + 3] = r() }

    const Q = new Float32Array(20)
    const quad = (x0, y0, z, x1, y1, u0, v0, u1, v1) => {
      Q[0] = x0; Q[1] = y0; Q[2] = z; Q[3] = u0; Q[4] = v1; Q[5] = x1; Q[6] = y0; Q[7] = z; Q[8] = u1; Q[9] = v1
      Q[10] = x0; Q[11] = y1; Q[12] = z; Q[13] = u0; Q[14] = v0; Q[15] = x1; Q[16] = y1; Q[17] = z; Q[18] = u1; Q[19] = v0
      gl.bindBuffer(gl.ARRAY_BUFFER, dyn); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.DYNAMIC_DRAW)
      G.link(P.pic, dyn, 5, PICA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    let q1 = 0           // 等了多久
    let lit = 0, stood = 0   // 停在交接那一格：灯轻轻闪，起步以后 0.2 秒收回去
    /** 张着手迎你：来回放，倒着数到第 0 格，正好接上真的那只开口；等过骰子的，把多走的拍子凑成整圈 */
    const pose = (s, q2) => { const e = mix(q1, Math.round(q1 / TP) * TP, sm(0, 1100, q2)), f = Math.floor(Math.abs(LS + 860 - s - e) * 0.015) % 46; return f > 23 ? 46 - f : f }

    const veil = (left) => { if (left < 1) { const u = P.veil.use(); gl.uniform1f(u.uA, left); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); G.full(P.veil); G.over() } }
    function paint(raw, n) {
      const s0 = clamp(raw, HAND, SWAP), q2 = q1 ? Math.max(0, s0 - HO) : 0, off = TW * (Math.exp(-q2 / TW) - Math.exp(-q1 / TW)), now = soon(s0, HO, 4830, 4560) + off * sm(HAND, HO, s0), a = sm(HAND, HAND + 45, s0)
      const zz = L.ZZ(now) * (1 - 0.3 * (1 - Math.exp(-q1 / 3500)) * sm(HAND, HO, now)), d = PF * (Math.exp(zz) - 1), s = OLD(zz), hh = 9.6 + Math.min(120, d * 0.16)
      const hor = mix(200 + (H - 350) * 0.4, CY + 8, sm(0, 420, d)) - F * hh / (PF + d), fx = 2 * F / W, fy = 2 * F / H, fw = 1 - 2 * hor / H, lift = sm(4300, 5100, s)
      gl.viewport(0, 0, CW, CH); G.over()
      gl.clearColor(BG[0] * lift, BG[1] * lift, BG[2] * lift, 1); gl.clear(gl.COLOR_BUFFER_BIT)
      const lit = a * sm(4100, 4700, s)
      if (lit > 0) {     // 地还没亮的时候整屏那一遍省掉
        const u = P.land.use()
        gl.uniform4f(u.uF, fx, fy, 0, fw); gl.uniform4f(u.uP, -d, hh, sm(4500, 5000, s), lit); gl.uniform4f(u.uL, 0, at.DIE + 1.6, PX, PF + 3)
        gl.uniform3f(u.uBg, BG[0], BG[1], BG[2]); gl.uniform3f(u.uInk, INK[0], INK[1], INK[2]); gl.uniform3f(u.uLit, LIT[0], LIT[1], LIT[2]); gl.uniform2f(u.uR, 170, H / 2); gl.uniform1f(u.uT, n % 1e5 / 1000)
        G.full(P.land)
      }
      // 星：从灯那儿散开，掉得快就拖尾巴，收住了就是点
      const al = a * (1 - sm(4950, 5400, s))
      if (al > 0) {
        const d2 = PF * (Math.exp(L.ZZ(Math.max(HAND, now - 26))) - 1), hh2 = 9.6 + Math.min(120, d2 * 0.16), h2 = mix(200 + (H - 350) * 0.4, CY + 8, sm(0, 420, d2)) - F * hh2 / (PF + d2), low = sm(4300, 4800, s), fast = mix(1, 3.6, sm(3, 40, d2 - d))
        D.clear()
        for (let i = 0; i < 3040; i += 4) {
          const x = sky[i], y = sky[i + 1], m = sky[i + 3]
          if (y < 0 && low > 0.98) continue
          const z = ((sky[i + 2] + d) % 1400 + 1400) % 1400 + 6
          if (z > 1395 || z < 6.5) continue
          const z2 = Math.min(z + (d2 - d), z * 3), k = (0.35 + 0.65 * m) * sm(6, 60, z) * (1 - sm(900, 1400, z)) * (y < 0 ? 1 - low : 1), warm = m * 7.3 % 1 < 0.4
          D.add(W / 2 + F * x / z, hor + F * (hh * low - y) / z, W / 2 + F * x / z2, h2 + F * (hh2 * low - y) / z2, (0.6 + m * m * m * 1.5) * (1 + 30 / (z + 30)), al * k * fast, warm ? 1 : 0.84, warm ? 0.92 : 0.91, warm ? 0.84 : 1)
        }
        D.flush(); G.over()
      }
      // 远得看不出是谁的时候只是一点光
      const sz = at.p1 * F / (PF + d), who = pet ? sm(11, 26, sz) : 0
      if (who < 1) { G.glow(); G.dot(P.dot, L.lampAt(at, d, (1 - who) * (1 + 0.1 * lit * Math.sin(stood / 130) * Math.sin(stood / 47)), 1, 1), W, H); G.over() }
      veil(ground(s0, SWAP, 220, o.under))
      if (a * who > 0 || (a > 0 && dice.length)) {
        const u = P.pic.use()
        gl.uniform4f(u.uF, fx, fy, 0, fw); gl.uniform3f(u.uE, 0, hh, -d)
        if (a * who > 0) {
          // 网页的格子是 560 见方，脚底在下沿往上 64，330 点算一个身高单位。小图是从 560 正中裁下来的一块，照原位置放
          const real = s0 >= LS && buddy.frame ? buddy.frame() : -1, f = (real >= 0 ? real : pose(s0, q2)) % buddy.frames, c = buddy.cols, rows = Math.ceil(buddy.frames / c), ux = 0.5 / (c * buddy.w), uy = 0.5 / (rows * buddy.h)
          const p = at.p0, ft = p * 64, lx = PX - p * buddy.w / 2, by = p * (560 - buddy.h) / 2 - ft, cx = f % c, cy = f / c | 0
          gl.uniform1f(u.uM, a * who); gl.uniform1f(u.uK, 0.25)
          // 上半身暗一点按整格 560 算，小图要换算回去
          gl.uniform4f(u.uW, OPEN[0], OPEN[1], OPEN[2], OPEN[3]); G.bind(u.uT, pet, 0)
          gl.uniform2f(u.uV, cy / rows - (560 - buddy.h) / 2 / buddy.h / rows, 560 / buddy.h / rows)
          quad(lx, by, PF, lx + p * buddy.w, by + p * buddy.h, cx / c + ux, cy / rows + uy, (cx + 1) / c - ux, (cy + 1) / rows - uy)
        }
        gl.uniform1f(u.uK, 0); gl.uniform1f(u.uM, a * sm(11, 26, sz))
        gl.uniform2f(u.uV, 0, 1)
        for (let i = 0; i < dice.length; i++) {
          const q = dice[i], b = q.box, v = q.uv, win = q.win || OPEN, X = (x) => (x - W / 2) * b.d / F, Y = (y) => 9.6 - (y - HZ) * b.d / F
          gl.uniform4f(u.uW, win[0], win[1], win[2], win[3]); G.bind(u.uT, q.t, 0)
          quad(X(b.x), Y(b.y + b.h), b.d, X(b.x + b.w), Y(b.y), v[0], v[1], v[2], v[3])
        }
      }
      const left = 1 - sm(FADE, SWAP, s0)
      veil(left)
    }
    return {
      draw(t, n) { lit = Math.min(lit, clamp(1 - (t - HAND) / 200, 0, 1)); paint(t, n || 0) },
      idle(ms) { stood = ms; lit = Math.min(1, ms / 300); paint(HAND, 0) },
      /** 骰子没好：先滑着慢下来，再一直慢慢往前飘 */
      wait(ms, n) { q1 = ms; paint(HO, n || 0) },
      off() { G.off() },
    }
  } catch (e) { G.off(); throw e }
}

/** 交接那一格：纯黑里一颗灯。照灯的着色器一点一点算，和两半画出来的那一格一样 */
function cover(o) {
  const { w: W, h: H, make } = o, k = o.dpr || 1, cw = Math.round(W * k), ch = Math.round(H * k), cv = make(cw, ch), x = cv.getContext('2d'), at = L.place(W, H, o.at), q = L.lampAt(at, at.D9, 1, 1, 1)
  x.fillStyle = 'rgb(0,0,0)'; x.fillRect(0, 0, cw, ch)
  const kx = cw / W, ky = ch / H, x0 = Math.max(0, Math.floor((q.x - q.R) * kx)), y0 = Math.max(0, Math.floor((q.y - q.R) * ky)), w = Math.min(cw, Math.ceil((q.x + q.R) * kx)) - x0, h = Math.min(ch, Math.ceil((q.y + q.R) * ky)) - y0, d = x.createImageData(w, h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = ((x0 + i + 0.5) / kx - q.x) / q.R, b = ((y0 + j + 0.5) / ky - q.y) / q.R, r = Math.sqrt(a * a + b * b), core = sm(0.16, 0.07, r), halo = Math.exp(-r * r * 40) * 0.6 + Math.exp(-r * r * 7) * 0.16 * sm(1, 0.5, r), p = (j * w + i) * 4, inside = Math.abs(a) <= 1 && Math.abs(b) <= 1 ? 255 : 0
    d.data[p] = Math.round((mix(q.rgb[0], 1, 0.55) * core + q.rgb[0] * halo) * inside)
    d.data[p + 1] = Math.round((mix(q.rgb[1], 0.86, 0.55) * core + q.rgb[1] * halo) * inside)
    d.data[p + 2] = Math.round((mix(q.rgb[2], 0.66, 0.55) * core + q.rgb[2] * halo) * inside)
    d.data[p + 3] = 255
  }
  x.putImageData(d, x0, y0)
  return cv
}
module.exports = { back, cover, SKIN }
