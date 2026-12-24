'use strict'
// 星尘进场的数：什么时候镜头在哪、光线怎么绕弯。照网页定稿 finale/hole-a 的 hole-a.js（c131c6b1），数一个没改。
// 光线：史瓦西黑洞，u'' = 1.5u² − u（u = 洞半径 / 离洞多远）。弯多少只跟离洞多远有关，
// 所以票夹停着时先算好 48 个距离，动起来取相邻两张混一下，每一格不用再算、也不用再传。
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const mix = (a, b, u) => a + (b - a) * u
const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
const PI = Math.PI, RD = PI / 180
const HAND = 3400, HO = HAND + 400, LS = HAND + 610, TOUCH = HAND + 1480, FADE = LS + 880, SWAP = FADE + 150

/** 单调三次插值：不冲过头 */
function curve(P) {
  const n = P.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0])
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue }
    const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]
    m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i])
  }
  return (t) => {
    if (t <= P[0][0]) return P[0][1]
    if (t >= P[n - 1][0]) return P[n - 1][1]
    let i = 0
    while (t > P[i + 1][0]) i++
    const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s
    return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]
  }
}

/* ---------- 分镜 ---------- */
const KEY = {
  open: [[0, 2.6], [120, 0.9], [450, 0]],                                              // 洞从针尖张开
  inc: [[0, 0], [300, 2], [900, 16], [1500, 42], [2000, 67], [2500, 80], [2900, 82], [3400, 72]],   // 盘躺下去多少度
  roll: [[0, 0], [500, -2], [1200, -10], [1900, -24], [2600, -35], [3400, -46]],
  look: [[0, 0], [2000, 0], [2600, 3], [3400, 0]],                                      // 稍微抬头
  az: [[0, 0], [1200, 8], [2000, 32], [2700, 76], [3400, 140]],                         // 绕着洞走了多少度
  F: [[0, 900], [1200, 860], [2200, 700], [3000, 590], [3400, 540]],                    // 焦距
  eat: [[0, 0], [430, 0.034], [680, 0.016], [1000, 0.075], [1400, 0.2], [1800, 0.46], [2200, 0.78], [2600, 0.95]],   // 整页抽走几成
  tw: [[0, 0], [430, 0.10], [680, 0.08], [1100, 0.34], [1600, 1], [2100, 2], [2600, 3.2]],   // 拧多少
  shred: [[650, 0], [1050, 0.2], [1500, 0.56], [2100, 1]],                              // 散成光带几成
  gone: [[1150, -0.6], [1700, 0.02], [2150, 0.6], [2600, 1.75]],                        // 光带断到哪儿
  disc: [[0, 0], [160, 0.7], [700, 1]],
}
// 按速度写，一毫秒一毫秒加起来，只涨不落
const SPEED = {
  spin: [0, [[0, 2.5], [800, 3.4], [1600, 5.4], [2600, 9.5], [3400, 17]]],              // 盘最里圈每秒转多少弧度
  x: [4.57, [[0, -0.25], [800, -0.5], [1600, -0.88], [2400, -1.35], [3000, -2.1], [3400, -3.6]]],   // ln(离洞多远 / 洞半径 − 1)
}
let table = null
function at() {
  if (table) return table
  table = {}
  Object.keys(KEY).forEach((k) => { table[k] = curve(KEY[k]) })
  Object.keys(SPEED).forEach((k) => {
    const v = curve(SPEED[k][1]), A = new Float64Array(HAND + 2)
    A[0] = SPEED[k][0]
    for (let i = 0; i <= HAND; i++) A[i + 1] = A[i] + v(i + 0.5) / 1000
    table[k] = (s) => { s = clamp(s, 0, HAND); const i = s | 0; return mix(A[i], A[i + 1], s - i) }
  })
  return table
}
/** 某一刻镜头的全部数。W、H、cy 用来按屏幕对角线缩放焦距：不管多大的屏，亮环在同一刻擦出四角 */
function cam(s, W, H, cy) {
  const K = at(), o = {}
  for (const k in K) o[k] = K[k](s)
  o.X = o.x + o.open
  o.R = 1 + Math.exp(o.X)
  if (W) o.F *= mix(1, Math.hypot(W / 2, Math.max(cy, H - cy)) / 474, sm(1500, 3000, s))
  return o
}
/** 镜头朝向：先歪头再抬头。列是看出去的右、上、后在洞坐标里的方向 */
function turn(o) {
  const c = Math.cos(o.roll * RD), z = Math.sin(o.roll * RD), a = Math.cos(o.look * RD), b = Math.sin(o.look * RD)
  return [c, z * a, z * b, -z, c * a, c * b, 0, -b, a]
}

/* ---------- 光线表：横着是视线和洞的夹角（越靠近洞边越密），竖着是绕了多少角（0 到 2π） ---------- */
const NX = 256, NY = 64, FAR = 48
/** 洞在眼里有多大（从正对着洞算起的角） */
const shadow = (R) => Math.asin(Math.min(1, 2.598076 * Math.sqrt(1 - 1 / R) / R))
const psiC = (R) => (R > 1.5 ? shadow(R) : PI - shadow(R))
const skyOf = (R) => (R > 1.5 ? PI - psiC(R) : shadow(R))

const HF = new Float32Array(1), HI = new Uint32Array(HF.buffer)
function half(v) {
  HF[0] = v
  const x = HI[0], s = x >> 16 & 0x8000, e = (x >> 23 & 255) - 112
  return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | e << 10 | x >> 13 & 0x3ff
}
/** 一张表。put(格, 和直线差多少)、turned(列, 一共弯了多少)；inv.f、inv.b 是反查星星用的 */
function rays(R, put, turned, inv) {
  const pc = psiC(R), sky = skyOf(R), u0 = 1 / R, q = Math.sqrt(Math.max(0, 1 - u0)), h = 2 * PI / (NY - 1) / 2
  for (let i = 0; i < NX; i++) {
    const t = (i + 0.5) / NX * 2 - 1, c3 = t * t * t, a = t < 0 ? pc * (1 + c3) : pc + sky * c3, bk = t < 0 ? 0 : sky * (1 - c3)
    const sn = t < 0 ? Math.sin(a) : Math.sin(bk), cs = t < 0 ? Math.cos(a) : -Math.cos(bk), ct = cs / Math.max(sn, 1e-9)
    let u = u0, v = u0 * q * ct, end = 0, dead = u >= 1
    for (let j = 0; j < NY; j++) {
      const f = j * 2 * h, l = u0 * (COS[j] + SIN[j] * ct * q)
      put(j * NX + i, (dead ? 1.5 : end ? -0.2 : u) - l)
      for (let k = 0; k < 2 && !dead && !end; k++) {
        v += (1.5 * u * u - u) * h / 2
        const p = u
        u += v * h
        v += (1.5 * u * u - u) * h / 2
        if (u > 1.2) dead = true; else if (u < 0) end = f + (k + p / (p - u)) * h
      }
    }
    if (!end) end = dead || t < 0 ? 12 : 9
    const back = t < 0 ? PI - a : bk
    inv.f[i] = end
    inv.b[i] = back
    turned(i, clamp(end - back, 0, 9))
  }
}
const COS = new Float64Array(NY), SIN = new Float64Array(NY)
for (let j = 0; j < NY; j++) { COS[j] = Math.cos(j * 2 * PI / (NY - 1)); SIN[j] = Math.sin(j * 2 * PI / (NY - 1)) }

const span = () => { const K = at(); return [K.x(HAND), K.x(0) + K.open(0)] }
/** 第 k 张表。soft：半精度，直接平滑；'float'：全精度，也直接平滑；不然一个数拆成高低两格 */
function sheet(k, soft) {
  const [lo, hi] = span(), R = 1 + Math.exp(mix(lo, hi, k / (FAR - 1))), n = NX * NY
  const inv = { f: new Float64Array(NX), b: new Float64Array(NX) }, full = soft === 'float', num = full ? (v) => v : half, out = full ? new Float32Array(n * 4) : soft ? new Uint16Array(n * 4) : new Uint8Array(n * 4)
  const two = (at_, v) => { const q = Math.round(clamp(v, 0, 1) * 65535); out[at_] = q >> 8; out[at_ + 1] = q & 255 }
  if (soft) rays(R, (i, v) => { out[i * 4] = num(clamp(v, -9, 9)) }, (i, v) => { const d = num(v); for (let j = 0; j < NY; j++) out[(j * NX + i) * 4 + 1] = d }, inv)
  else rays(R, (i, v) => two(i * 4, (v + 2) / 4), (i, v) => { for (let j = 0; j < NY; j++) two((j * NX + i) * 4 + 2, v / 9) }, inv)
  return { data: out, inv }
}
/** 这个距离落在哪两张中间 */
function where(X) {
  const [lo, hi] = span(), p = clamp((X - lo) / (hi - lo), 0, 1) * (FAR - 1), i = Math.min(FAR - 2, p | 0)
  return { i, k: p - i }
}
/** 反查表混好写进 out */
function blend(invs, X, out) {
  const { i, k } = where(X), a = invs[i], b = invs[i + 1]
  for (let j = NX >> 1; j < NX; j++) { out.f[j] = a.f[j] + (b.f[j] - a.f[j]) * k; out.b[j] = a.b[j] + (b.b[j] - a.b[j]) * k }
  return out
}
/** 天上离正后方 f 弧度的一颗星，在眼里离正后方多少弧度 */
function seek(inv, f) {
  let a = NX >> 1, b = NX - 1
  if (f >= inv.f[a]) return inv.b[a]
  if (f <= inv.f[b]) return inv.b[b] * f / Math.max(inv.f[b], 1e-9)
  while (b - a > 1) { const m = a + b >> 1; if (inv.f[m] > f) a = m; else b = m }
  return mix(inv.b[a], inv.b[b], (inv.f[a] - f) / (inv.f[a] - inv.f[b] + 1e-12))
}

/* ---------- 两半都要的：灯在哪、多大 ---------- */
const Z0 = 3.8
const ZZ = (s) => Z0 * Math.pow(1 - clamp((s - HAND) / (TOUCH - HAND), 0, 1), 2.3)
/** at：正中那张票的中心。票夹和游戏页要传一样的，不传就照 signup/index.wxss 的卡位算 */
function place(W, H, at_) {
  const r = W / 750, [CX, CY] = at_ || [W / 2, Math.max(H / 2 - 414 * r, 290 * r) + 432.5 * r]
  const F = 603 * Math.max(0.72, H / 844), HZ = 200 + (H - 350) * 0.1, PF = 9.6 * F / (200 + (H - 350) * 0.4 - HZ), PX = -W * PF / F * 0.1
  const D9 = PF * (Math.exp(Z0) - 1), p0 = 186 * PF / F / 330, p1 = p0 * 508, SZ9 = p1 * F / (PF + D9)
  return { W, H, CX, CY, F, HZ, PF, PX, DIE: 9.6 * F / (200 + (H - 350) * 0.93 - HZ), D9, p0, p1, SZ9, LX: W / 2 + F * PX / (PF + D9), LY: CY + 8 - SZ9 * 0.42 }
}
/** 灯这一格：中心、多大一块、几成亮、几成橙 */
function lampAt(G, d, al, z, k, spot) {
  const hh = 9.6 + Math.min(120, d * 0.16), hor = mix(200 + (G.H - 350) * 0.4, G.CY + 8, sm(0, 420, d)) - G.F * hh / (G.PF + d)
  const sz = G.p1 * G.F / (G.PF + d), R = (26 + sz * 0.8) * z
  return { x: spot ? spot[0] : G.W / 2 + G.F * G.PX / (G.PF + d), y: spot ? spot[1] : hor + G.F * (hh - G.p1 * 0.42) / (G.PF + d), R, rgb: [mix(0.9, 1, k), mix(0.92, 0.42, k), mix(1, 0.08, k)], al }
}

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

module.exports = { clamp, mix, sm, PI, RD, HAND, HO, LS, TOUCH, FADE, SWAP, curve, cam, turn, NX, NY, FAR, psiC, skyOf, half, rays, sheet, where, blend, seek, span, ZZ, Z0, place, lampAt, rng }
