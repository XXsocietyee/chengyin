'use strict'
/* 迷雾 Mist v2 · 画在页面现有的 #fogscreen 离屏画布上(不新开图层)。
 * 照原型 mist.js 的 draw():不透明雾 + 慢漂的云纹 → 路线擦出一条窄带(BAND_M,内半径全透、1.5 倍处渐隐)
 * → 圈住的块整块擦掉 → 走完的街一串紫点 → 圈出来的东西画成贴纸 → 雾里的光(慢慢呼吸)→ 圈的光往里涌 / 街的光沿街跑。
 * 只画「地图上的东西」;火花、彩纸这类粒子按业主 2026-12-05 的决定不画。
 * 放在漫游分包:迷雾 v2 默认关,主包不带这份画法(roam 页开着迷雾时 require.async 载入)。
 *
 * 坐标:引擎给的是以 origin 为原点的本地米(x 向东、y 向南),这里一次算出米 → 屏幕像素的线性系数。
 *
 * 窄带的画法(性能):原型把每个路线点在一张世界坐标的遮罩上「戳」一次(只戳一次,之后每帧贴遮罩)。
 * 小程序的雾每帧都按当前视野整张重画,逐点戳径向渐变 = 视野里有几千个点就几千次渐变填充
 * (实测 50 km 的存档一帧 3 万多次画布调用、node-canvas 上 1.3 s)。这里改成整条折线描 BAND_STROKES 次:
 * 每次一个宽度、一个透明度,叠出来的剖面就是原型密集戳点叠出来的那条剖面(见 BAND_LAYERS)。
 * 一次 stroke 内自身重叠的地方只算一次,和原型「走两遍不会更透」一致。 */

const { m2lng } = require('../../utils/roam-geo.js')
const { BAND_M, rgb, ink } = require('../../utils/mist-v2.js')

const FOG_RGB = '7,7,10' /* ds-ok 原型云底 #07070A */
const FOG_ALPHA = 0.8 /* 原型 FOG_ALPHA */
const DONE_DOT = 'rgba(94,92,230,.55)' /* ds-ok 原型走完的街 */
const CLOUD_A = '58,60,74' /* ds-ok 原型云纹亮团 */
const CLOUD_B = '30,32,42' /* ds-ok 原型云纹暗团 */
const CLOUD_TILE = 256
const PARALLAX = 0.6 /* 原型:云纹跟镜头走 0.6 倍 */
const CLOUD_BLOBS = (() => {
  let s = 20261205
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
  const out = []
  for (let i = 0; i < 18; i += 1) out.push({ x: r() * CLOUD_TILE, y: r() * CLOUD_TILE, r: 26 + r() * 60, c: i % 2 ? CLOUD_A : CLOUD_B })
  return out
})()
const easeOut = (q) => 1 - Math.pow(1 - q, 3)

/* 窄带剖面:原型 punch(0.5×BAND_M 内全擦、1.5×BAND_M 处到 0)沿路线每 ~3.2 m 戳一次叠出来的擦除量,
   切成 12 层 [半宽 m, 透明度]:叠到第 k 层的总擦除量是 k/12。数值由 tests/unit/mist-v2-review.test.js 按剖面重算核对(BAND_M = 20)。 */
const BAND_LAYERS = [[29.59, 1 / 12], [29.13, 1 / 11], [28.73, 1 / 10], [28.36, 1 / 9], [27.99, 1 / 8], [27.61, 1 / 7], [27.2, 1 / 6], [26.75, 1 / 5], [26.23, 1 / 4], [25.59, 1 / 3], [24.71, 1 / 2], [23.07, 1]]

function projector(region, size, origin) {
  const sw = region && region.southwest, ne = region && region.northeast
  if (!sw || !ne || !size) return null
  const south = Number(sw.latitude), north = Number(ne.latitude), west = Number(sw.longitude), east = Number(ne.longitude)
  if (!(north > south) || !(east > west)) return null
  const W = Number(size.width), H = Number(size.height)
  const midLat = (south + north) / 2
  const pxPerM = W / ((east - west) / m2lng(1, midLat))
  const pyPerM = H / ((north - south) * 111320)
  const o = Array.isArray(origin) && origin.length === 2 ? origin : [midLat, (west + east) / 2]
  const ol = Number(o[0]), og = Number(o[1])
  /* 本地米 → 像素:lng = og + x/(K·cos ol),lat = ol − y/K,两条都是线性的 */
  const ax = W / ((east - west) * 111320 * Math.cos(ol * Math.PI / 180)), bx = (og - west) / (east - west) * W
  const ay = H / ((north - south) * 111320), by = (north - ol) / (north - south) * H
  return {
    W, H, pxPerM, pyPerM, ax, bx, ay, by,
    pt: (lat, lng) => [(Number(lng) - west) / (east - west) * W, (north - Number(lat)) / (north - south) * H],
    m: (x, y) => [ax * x + bx, ay * y + by],
    inView: (x, y, pad) => x > -pad && y > -pad && x < W + pad && y < H + pad,
  }
}

function unitBrush(g, inner) {
  const b = g.createRadialGradient(0, 0, 0, 0, 0, 1)
  b.addColorStop(0, 'rgba(0,0,0,1)')
  b.addColorStop(inner, 'rgba(0,0,0,1)')
  b.addColorStop(1, 'rgba(0,0,0,0)')
  return b
}
function stamp(g, x, y, rx, ry) {
  g.save(); g.translate(x, y); g.scale(rx, ry); g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore()
}
/** 圈(米)的外包框 */
function bboxOf(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  poly.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]) })
  return [x0, y0, x1, y1]
}
function polyPathM(g, P, poly) {
  g.beginPath()
  poly.forEach((q, i) => { const s = P.m(q[0], q[1]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]) })
  g.closePath()
}

/** 路线折线(米,null 断开),只收和视野(外扩 pad 像素)相交的线段。返回收进去的线段数。 */
function bandPath(g, P, path, pad) {
  g.beginPath()
  let prev = null, pen = false, segs = 0
  const x0 = -pad, y0 = -pad, x1 = P.W + pad, y1 = P.H + pad
  for (let i = 0; i < path.length; i += 1) {
    const q = path[i]
    if (!q) { prev = null; pen = false; continue }
    const s = P.m(q[0], q[1])
    if (!prev) {
      /* 一趟的第一个点:单独一点也要擦(圆头的零长线段) */
      if (s[0] > x0 && s[1] > y0 && s[0] < x1 && s[1] < y1) { g.moveTo(s[0], s[1]); g.lineTo(s[0] + 0.01, s[1]); pen = true; segs += 1 } else pen = false
      prev = s
      continue
    }
    const hit = Math.max(prev[0], s[0]) > x0 && Math.min(prev[0], s[0]) < x1 && Math.max(prev[1], s[1]) > y0 && Math.min(prev[1], s[1]) < y1
    if (hit) {
      if (!pen) g.moveTo(prev[0], prev[1])
      g.lineTo(s[0], s[1]); pen = true; segs += 1
    } else pen = false
    prev = s
  }
  return segs
}

/**
 * @param g     2D 上下文(页面的 #fogscreen)
 * @param size  {width,height}
 * @param region 地图 getRegion 的结果
 * @param o     { origin, path, loops, history, historyFeather, doneDots, spotted, glows, fx, t, reduced }
 *              path / loops / doneDots 是本地米 [x, y](path 里 null 表示两趟之间断开);spotted / glows / fx 带 x、y(米)
 * @returns {boolean} fx 是否还在播(调用方据此再排一帧)
 */
function drawMistFog(g, size, region, o) {
  const P = projector(region, size, o.origin)
  if (!g || !P) return false
  const t = Number(o.t) || 0, reduced = !!o.reduced
  const pxm = (P.pxPerM + P.pyPerM) / 2
  g.save()
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, P.W, P.H)
  g.fillStyle = 'rgba(' + FOG_RGB + ',' + FOG_ALPHA + ')'
  g.fillRect(0, 0, P.W, P.H)
  /* 云纹:只落在雾上(source-atop)。原型的偏移 = 时间漂移 − 镜头位置 × 0.6(镜头 = 视野中心在世界里的像素位置);
     减少动态时不随时间漂,仍跟镜头走 */
  g.globalCompositeOperation = 'source-atop'
  const camX = P.W / 2 - P.bx, camY = P.H / 2 - P.by
  const mod = (v) => ((v % CLOUD_TILE) + CLOUD_TILE) % CLOUD_TILE
  const ox = mod((reduced ? 0 : t / 90) - camX * PARALLAX), oy = mod((reduced ? 0 : t / 160) - camY * PARALLAX)
  for (let tx = -CLOUD_TILE; tx < P.W + CLOUD_TILE; tx += CLOUD_TILE) {
    for (let ty = -CLOUD_TILE; ty < P.H + CLOUD_TILE; ty += CLOUD_TILE) {
      CLOUD_BLOBS.forEach((b) => {
        const x = tx + b.x - ox, y = ty + b.y - oy
        if (x + b.r < 0 || y + b.r < 0 || x - b.r > P.W || y - b.r > P.H) return
        const gr = g.createRadialGradient(x, y, 0, x, y, b.r)
        gr.addColorStop(0, 'rgba(' + b.c + ',.5)')
        gr.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = gr
        g.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2)
      })
    }
  }
  /* 擦雾 */
  g.globalCompositeOperation = 'destination-out'
  const feather = Number(o.historyFeather) > 1 ? Number(o.historyFeather) : 1.6
  g.fillStyle = unitBrush(g, 1 / feather)
  ;(o.history || []).forEach((h) => {
    const s = P.pt(h.lat, h.lng), r = Number(h.r) || 55
    const rx = r * P.pxPerM * feather, ry = r * P.pyPerM * feather
    if (P.inView(s[0], s[1], Math.max(rx, ry))) stamp(g, s[0], s[1], rx, ry)
  })
  /* 窄带:整条折线描 BAND_STROKES 次(由宽到窄、各自的透明度),叠成原型密集戳点的剖面 */
  if (o.path && o.path.length && bandPath(g, P, o.path, BAND_M * 1.5 * pxm + 2)) {
    g.lineCap = 'round'; g.lineJoin = 'round'
    BAND_LAYERS.forEach((L) => {
      g.lineWidth = Math.max(1, 2 * L[0] * pxm)
      g.strokeStyle = 'rgba(0,0,0,' + L[1].toFixed(4) + ')' /* ds-ok 擦雾遮罩色,不上屏 */
      g.stroke()
    })
  }
  /* 圈:整块擦掉,描边 26 m 把边缘也带走(原型 punchPoly)。视野外的圈不画;描边全并成一条一次描完 */
  g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineJoin = 'round' /* ds-ok 擦雾遮罩色,不上屏 */
  const seen = (o.loops || []).filter((poly) => {
    if (!poly || poly.length < 3) return false
    const bb = bboxOf(poly), a = P.m(bb[0], bb[1]), b = P.m(bb[2], bb[3]), pad = 13 * pxm + 2
    return Math.max(a[0], b[0]) > -pad && Math.min(a[0], b[0]) < P.W + pad && Math.max(a[1], b[1]) > -pad && Math.min(a[1], b[1]) < P.H + pad
  })
  seen.forEach((poly) => { polyPathM(g, P, poly); g.fill() })
  if (seen.length) {
    g.beginPath()
    seen.forEach((poly) => { poly.forEach((q, i) => { const s = P.m(q[0], q[1]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]) }); g.closePath() })
    g.lineWidth = 26 * pxm
    g.stroke()
  }

  g.globalCompositeOperation = 'source-over'
  /* 走完的街:一串柔和的紫点 */
  if (o.doneDots && o.doneDots.length) {
    g.beginPath()
    let any = false
    o.doneDots.forEach((d) => { const s = P.m(d[0], d[1]); if (!P.inView(s[0], s[1], 20)) return; any = true; g.moveTo(s[0] + 2.2, s[1]); g.arc(s[0], s[1], 2.2, 0, Math.PI * 2) })
    if (any) { g.fillStyle = DONE_DOT; g.fill() }
  }
  /* 圈出来、还没捡的东西:贴纸圆 + 种类首字 */
  ;(o.spotted || []).forEach((f) => {
    const s = P.m(f.x, f.y)
    if (!P.inView(s[0], s[1], 30)) return
    const R = 10
    g.beginPath(); g.arc(s[0], s[1], R + 2.5, 0, Math.PI * 2); g.fillStyle = '#F5F5F7'; g.fill() /* ds-ok 原型贴纸白边 */
    g.beginPath(); g.arc(s[0], s[1], R, 0, Math.PI * 2); g.fillStyle = f.c; g.fill()
    g.fillStyle = ink(f.c); g.font = '800 ' + Math.round(R * 1.05) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(f.ch, s[0], s[1] + 0.5)
  })
  /* 雾里的光:离得越近越大(原型 (22 + close·20) × max(.7, 缩放)),慢慢呼吸(减少动态时不呼吸) */
  if (o.glows && o.glows.length) {
    g.save(); g.globalCompositeOperation = 'lighter'
    const zoom = Math.max(0.7, pxm)
    o.glows.forEach((f) => {
      const s = P.m(f.x, f.y), pulse = reduced ? 1 : 0.7 + 0.3 * Math.sin(t / 560 + f.x), R = (22 + f.close * 20) * zoom, c = rgb(f.c)
      if (!P.inView(s[0], s[1], R)) return
      const gr = g.createRadialGradient(s[0], s[1], 0, s[0], s[1], R)
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.9 * pulse) + ')')
      gr.addColorStop(0.2, 'rgba(' + c + ',' + (0.72 * pulse) + ')')
      gr.addColorStop(1, 'rgba(' + c + ',0)')
      g.fillStyle = gr; g.beginPath(); g.arc(s[0], s[1], R, 0, Math.PI * 2); g.fill()
    })
    g.restore()
  }
  /* 效果:圈的光从边缘往里涌;走完的街一道光沿街跑过去 */
  let live = false
  ;(o.fx || []).forEach((e) => {
    const q = reduced ? 1 : (t - e.t0) / e.dur
    if (q < 0 || q >= 1) return
    live = true
    if (e.k === 'flood' && e.poly && e.poly.length > 2) {
      const c = P.m(e.cx, e.cy), R = (e.r + 40) * pxm
      const inner = Math.max(0, 1 - easeOut(Math.min(1, q * 1.5))) * R
      g.save(); polyPathM(g, P, e.poly); g.clip()
      const gr = g.createRadialGradient(c[0], c[1], inner, c[0], c[1], R + 1)
      gr.addColorStop(0, 'rgba(255,255,255,0)')
      gr.addColorStop(0.35, 'rgba(255,255,255,' + (0.75 * (1 - q)) + ')')
      gr.addColorStop(1, 'rgba(255,255,255,' + (0.95 * (1 - q)) + ')')
      g.fillStyle = gr; g.fillRect(0, 0, P.W, P.H); g.restore()
      polyPathM(g, P, e.poly); g.strokeStyle = 'rgba(255,255,255,' + (1 - q) + ')'; g.lineWidth = 3 + 10 * (1 - q); g.stroke()
    }
    if (e.k === 'sweep' && e.dots) {
      const reach = easeOut(q) * 1300
      g.beginPath()
      e.dots.forEach((d) => {
        if (d.m > reach) return
        const s = P.m(d.x, d.y)
        if (!P.inView(s[0], s[1], 20)) return
        const head = d.m > reach - 90 ? 4.2 : 2.6
        g.moveTo(s[0] + head, s[1]); g.arc(s[0], s[1], head, 0, Math.PI * 2)
      })
      g.fillStyle = 'rgba(255,255,255,' + (0.95 * (1 - q * q)) + ')'; g.fill()
    }
  })
  g.restore()
  return live
}

module.exports = { drawMistFog, projector, BAND_LAYERS, FOG_ALPHA }
