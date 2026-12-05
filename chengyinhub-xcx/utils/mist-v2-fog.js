'use strict'
/* 迷雾 Mist v2 · 画在页面现有的 #fogscreen 离屏画布上(不新开图层)。
 * 照原型 mist.js 的 draw():不透明雾 + 慢漂的云纹 → 路线擦出一条窄带(BAND_M,内半径全透、1.5 倍处渐隐)
 * → 圈住的块整块擦掉 → 走完的街一串紫点 → 圈出来的东西画成贴纸 → 雾里的光(慢慢呼吸)→ 圈的光往里涌 / 街的光沿街跑。
 * 只画「地图上的东西」;火花、彩纸这类粒子按业主 2026-12-05 的决定不画。 */

const { m2lat, m2lng } = require('./roam-geo.js')
const { BAND_M, rgb, ink } = require('./mist-v2.js')

const FOG_RGB = '7,7,10' /* ds-ok 原型云底 #07070A */
const FOG_ALPHA = 0.8 /* 原型 FOG_ALPHA */
const DONE_DOT = 'rgba(94,92,230,.55)' /* ds-ok 原型走完的街 */
const CLOUD_A = '58,60,74' /* ds-ok 原型云纹亮团 */
const CLOUD_B = '30,32,42' /* ds-ok 原型云纹暗团 */
const CLOUD_TILE = 256
const CLOUD_BLOBS = (() => {
  let s = 20261205
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
  const out = []
  for (let i = 0; i < 18; i += 1) out.push({ x: r() * CLOUD_TILE, y: r() * CLOUD_TILE, r: 26 + r() * 60, c: i % 2 ? CLOUD_A : CLOUD_B })
  return out
})()
const easeOut = (q) => 1 - Math.pow(1 - q, 3)

function projector(region, size) {
  const sw = region && region.southwest, ne = region && region.northeast
  if (!sw || !ne || !size) return null
  const south = Number(sw.latitude), north = Number(ne.latitude), west = Number(sw.longitude), east = Number(ne.longitude)
  if (!(north > south) || !(east > west)) return null
  const W = Number(size.width), H = Number(size.height)
  const midLat = (south + north) / 2
  const pxPerM = W / ((east - west) / m2lng(1, midLat))
  const pyPerM = H / ((north - south) / m2lat(1))
  return {
    W, H, pxPerM, pyPerM,
    pt: (lat, lng) => [(Number(lng) - west) / (east - west) * W, (north - Number(lat)) / (north - south) * H],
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
function polyPath(g, P, poly) {
  g.beginPath()
  poly.forEach((q, i) => { const s = P.pt(q[0], q[1]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]) })
  g.closePath()
}

/**
 * @param g     2D 上下文(页面的 #fogscreen)
 * @param size  {width,height}
 * @param region 地图 getRegion 的结果
 * @param o     { path, loops, history, historyFeather, doneDots, spotted, glows, fx, t, reduced }
 * @returns {boolean} fx 是否还在播(调用方据此再排一帧)
 */
function drawMistFog(g, size, region, o) {
  const P = projector(region, size)
  if (!g || !P) return false
  const t = Number(o.t) || 0, reduced = !!o.reduced
  g.save()
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, P.W, P.H)
  g.fillStyle = 'rgba(' + FOG_RGB + ',' + FOG_ALPHA + ')'
  g.fillRect(0, 0, P.W, P.H)
  /* 云纹:只落在雾上(source-atop),随时间慢漂;减少动态时不漂 */
  g.globalCompositeOperation = 'source-atop'
  const ox = reduced ? 0 : ((t / 90) % CLOUD_TILE), oy = reduced ? 0 : ((t / 160) % CLOUD_TILE)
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
  /* 窄带:原型 punch —— 半径 0.5×BAND_M 内全透,1.5×BAND_M 处渐隐到 0 */
  g.fillStyle = unitBrush(g, 1 / 3)
  const bx = BAND_M * 1.5 * P.pxPerM, by = BAND_M * 1.5 * P.pyPerM
  let lx = -1e9, ly = -1e9
  const minGap = Math.max(1.5, bx / 8)
  ;(o.path || []).forEach((q) => {
    const s = P.pt(q[0], q[1])
    if (!P.inView(s[0], s[1], bx)) return
    if (Math.abs(s[0] - lx) < minGap && Math.abs(s[1] - ly) < minGap) return
    lx = s[0]; ly = s[1]
    stamp(g, s[0], s[1], bx, by)
  })
  /* 圈:整块擦掉,描边 26 m 把边缘也带走(原型 punchPoly) */
  g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineJoin = 'round' /* ds-ok 擦雾遮罩色,不上屏 */
  g.lineWidth = 26 * P.pxPerM
  ;(o.loops || []).forEach((poly) => { if (poly && poly.length > 2) { polyPath(g, P, poly); g.fill(); g.stroke() } })

  g.globalCompositeOperation = 'source-over'
  /* 走完的街:一串柔和的紫点 */
  if (o.doneDots && o.doneDots.length) {
    g.beginPath()
    o.doneDots.forEach((d) => { const s = P.pt(d.lat, d.lng); if (!P.inView(s[0], s[1], 20)) return; g.moveTo(s[0] + 2.2, s[1]); g.arc(s[0], s[1], 2.2, 0, Math.PI * 2) })
    g.fillStyle = DONE_DOT; g.fill()
  }
  /* 圈出来、还没捡的东西:贴纸圆 + 种类首字 */
  ;(o.spotted || []).forEach((f) => {
    const s = P.pt(f.lat, f.lng)
    if (!P.inView(s[0], s[1], 30)) return
    const R = 10
    g.beginPath(); g.arc(s[0], s[1], R + 2.5, 0, Math.PI * 2); g.fillStyle = '#F5F5F7'; g.fill() /* ds-ok 原型贴纸白边 */
    g.beginPath(); g.arc(s[0], s[1], R, 0, Math.PI * 2); g.fillStyle = f.c; g.fill()
    g.fillStyle = ink(f.c); g.font = '800 ' + Math.round(R * 1.05) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(f.ch, s[0], s[1] + 0.5)
  })
  /* 雾里的光:离得越近越大,慢慢呼吸(减少动态时不呼吸) */
  if (o.glows && o.glows.length) {
    g.save(); g.globalCompositeOperation = 'lighter'
    o.glows.forEach((f) => {
      const s = P.pt(f.lat, f.lng), pulse = reduced ? 1 : 0.7 + 0.3 * Math.sin(t / 560 + f.x), R = 22 + f.close * 20, c = rgb(f.c)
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
      const c = P.pt(e.center.lat, e.center.lng), R = (e.r + 40) * P.pxPerM
      const inner = Math.max(0, 1 - easeOut(Math.min(1, q * 1.5))) * R
      g.save(); polyPath(g, P, e.poly); g.clip()
      const gr = g.createRadialGradient(c[0], c[1], inner, c[0], c[1], R + 1)
      gr.addColorStop(0, 'rgba(255,255,255,0)')
      gr.addColorStop(0.35, 'rgba(255,255,255,' + (0.75 * (1 - q)) + ')')
      gr.addColorStop(1, 'rgba(255,255,255,' + (0.95 * (1 - q)) + ')')
      g.fillStyle = gr; g.fillRect(0, 0, P.W, P.H); g.restore()
      polyPath(g, P, e.poly); g.strokeStyle = 'rgba(255,255,255,' + (1 - q) + ')'; g.lineWidth = 3 + 10 * (1 - q); g.stroke()
    }
    if (e.k === 'sweep' && e.dots) {
      const reach = easeOut(q) * 1300
      g.beginPath()
      e.dots.forEach((d) => {
        if (d.m > reach) return
        const s = P.pt(d.lat, d.lng)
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

module.exports = { drawMistFog, projector, FOG_ALPHA }
