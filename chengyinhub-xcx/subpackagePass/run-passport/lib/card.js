'use strict'
const { stillScale, freeImage } = require('./core/canvas.js')
const { skin } = require('../skin.js')
const { SANS } = require('../kit.js')
const { trace } = require('../city-stop.js')
const { round, hexagon } = require('../stardust-paint.js')
const { alpha, readable } = require('./core/tint.js')
const LONG = 8000   // 路线卡画到这么久还没好，这一页就不出
const IMAGE_WAIT = 1200   // 底图晚到也能先印站和路
const CARD = { w: 400, h: 440, pad: { top: 58, bottom: 62 } }
const PIN = 20
const kept = new Map()
function mark(im, url) { if (im && kept.has(url)) im.spots = kept.get(url); return im }

// 先筛再取站名和经纬度。保留原下标，不能把跳过、未到、缺坐标的站两头接起来。
function visited(nodes) {
  const road = []
  nodes.forEach((n, i) => {
    if (!n || (n.done !== true && n.done !== 1) || n.skipped || /^SKIPPED$/i.test(n.completionMode)) return
    const lat = Number(n.lat != null ? n.lat : n.latitude), lng = Number(n.lng != null ? n.lng : n.longitude)
    const ll = lat && lng && Math.abs(lat) <= 85.051129 && Math.abs(lng) <= 180 ? [lng, lat] : null
    road.push({ i, name: String(n.name || ''), ll, doneAt: Number(n.doneAt) || 0 })
  })
  if (road.every((s) => s.doneAt > 0)) road.sort((a, b) => a.doneAt - b.doneAt)
  return road.map((s, i) => ({ ...s, num: i + 1 }))
}

// 只认开场已经核对过的烘图；现算布局的 path 是站间平滑线，不能当街道。
// 清单可能多一个起点。除 fits 的整体验证，还逐站核对位置、顺序及在线上的下标。
const inside = (p, W, H) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H
function baked(page, stops, RF, G) {
  const L = page._flyLayout, n = page.data.nodes.length
  if (!L || !L.baked || L.drawn || !page._flyFor || String(page._flyFor) !== String(page.data.topicId) ||
      ![L.W, L.H].every((v) => Number.isFinite(v) && v > 0) || ![L.x0, L.y0].every(Number.isFinite) ||
      !Array.isArray(L.stopPts) || !Array.isArray(L.path) || !Array.isArray(L.dll) || L.dll.length !== 2 || !L.dll.every(Number.isFinite)) return null
  if (!L.stopPts.every((p, i) => inside(p, L.W, L.H) && Number.isInteger(p.k) && (!i || p.k > L.stopPts[i - 1].k))) return null
  if (!G.fits(L, n, stops.map((s) => s.ll))) return null
  const at = stops.map((s) => L.stopPts[s.i + L.stopPts.length - n])
  if (!at.every((p, i) => {
    if (!inside(L.path[p.k], L.W, L.H)) return false
    const q = RF.layoutPx(L, ...stops[i].ll)
    return Math.hypot(p.x - q.x, p.y - q.y) <= 60 && Math.hypot(p.x - L.path[p.k].x, p.y - L.path[p.k].y) <= 1
  })) return null
  return { at, path: L.path, W: L.W, H: L.H, src: L.img && (page._flyLocal || page._flyFlat) }
}

// 开场片的无标注末帧和 film.end 是一对，不能拿其中一个配另一套坐标。
// 只在原清单已核对，且外观、站序、末帧范围也合格时才用。
function frameOf(film, key, n) {
  const end = film && film.end
  if (!end || !film.map || film.key !== key || !Array.isArray(end.at) || end.at.length !== n ||
      !Array.isArray(end.route) || !end.route.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
        p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= .95) ||
      !end.at.every((k, i) => Number.isInteger(k) && end.route[k] && (!i || k > end.at[i - 1]))) return null
  return end
}

function legs({ at, path, W, H }, stops) {
  const lines = []
  at.forEach((p, i) => {
    const prev = at[i - 1]
    if (!prev || stops[i].i !== stops[i - 1].i + 1 || stops[i].num !== stops[i - 1].num + 1 || p.k <= prev.k + 1) return
    const leg = path.slice(prev.k, p.k + 1)
    if (leg.every((q) => inside(q, W, H))) lines.push(leg)
  })
  return lines
}

// 图、路、站只做同一次等比缩放。取景只看已走过的部分，给书页裁边和站牌留空。
function project(geo, stops) {
  const { at, W, H } = geo, lines = geo.path ? legs(geo, stops) : []
  const { w, h, pad } = CARD
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const points of [at, ...lines]) for (const { x, y } of points) {
    left = Math.min(left, x); right = Math.max(right, x)
    top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  const k = Math.min((w - 88) / Math.max(1, right - left), (h - pad.top - pad.bottom) / Math.max(1, bottom - top), W ? 2 : Infinity)
  const dx = (w - (left + right) * k) / 2, dy = (h + pad.top - pad.bottom - (top + bottom) * k) / 2
  const point = (p) => ({ x: dx + p.x * k, y: dy + p.y * k })
  return { spots: at.map(point), lines: lines.map((line) => line.map(point)), box: W && [dx, dy, W * k, H * k] }
}

// 同址首牌留在锚点，后续编号就近找空位。预留其它站的锚点，路线一直用原投影。
function badges(anchors) {
  const spots = []
  // 同一像素才挪牌。小牌宽含描边至多 27，按 30 排，邻近大牌留 35。
  const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  for (const a of anchors) {
    if (!spots.some((p) => gap(p, a) < 1)) { spots.push(a); continue }
    let best = null, distance = Infinity
    for (let x = a.x % 30; x <= CARD.w - 44; x += 30) {
      if (x < 44) continue
      for (let y = a.y % 30; y <= CARD.h - CARD.pad.bottom; y += 30) {
        const q = { x, y }, d = Math.hypot(x - a.x, y - a.y)
        if (y < CARD.pad.top || d >= distance || spots.some((p) => gap(p, q) < 28)) continue
        if (anchors.some((p) => gap(p, q) < (gap(p, a) < 1 ? 28 : 35))) continue
        best = q; distance = d
      }
    }
    spots.push(best || a)
  }
  return spots
}

function drawGeo(x, dpr, theme, stops, { spots: anchors, lines, box }, bg) {
  const spots = badges(anchors), { look, bg: base, ink } = theme
  const accent = readable(theme.acc, [base], 4.5)
  x.save(); x.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (bg) {
    x.globalAlpha = .78; x.drawImage(bg, ...box); x.globalAlpha = 1
  }
  x.lineJoin = x.lineCap = 'round'
  lines.forEach((line) => {
    trace(x, line.map((p) => [p.x, p.y]))
    x.strokeStyle = base; x.lineWidth = 8; x.stroke()
    x.strokeStyle = accent; x.lineWidth = 4; x.stroke()
  })
  x.textBaseline = 'middle'
  const labels = []
  const small = anchors.map((a, i) => anchors.some((p, j) => i !== j && Math.hypot(p.x - a.x, p.y - a.y) < 38))
  spots.forEach(({ x: a, y: b }, i) => {
    const s = stops[i]
    if (!s.name || small[i]) return
    const name = [...s.name].length > 7 ? [...s.name].slice(0, 6).join('') + '…' : s.name
    x.font = 'bold 14px ' + SANS
    const width = x.measureText(name).width
    for (const l of [a + 25, a - 25 - width]) {
      if (l < 18 || l + width > CARD.w - 18 || spots.some((p, j) => j !== i && Math.abs(p.y - b) < 30 && p.x > l - 24 && p.x < l + width + 24)) continue
      if (labels.some((p) => Math.abs(p.y - b) < 20 && p.right > l && p.left < l + width)) continue
      labels.push({ y: b, left: l - 6, right: l + width + 6 })
      x.textAlign = 'left'; x.strokeStyle = alpha(base, .94); x.lineWidth = 5; x.strokeText(name, l, b)
      x.fillStyle = ink; x.fillText(name, l, b); break
    }
  })
  spots.forEach(({ x: a, y: b }, i) => {
    const s = stops[i]
    const r = small[i] ? 10 : 16
    x.beginPath()
    if (look === 'paper') x.rect(a - r, b - r, r * 2, r * 2)
    else if (look === 'survival') round(x, a - r - 2, b - r * .8, r * 2 + 4, r * 1.6, 3)
    else if (look === 'cyber') hexagon(x, r + 2, a, b)
    else x.arc(a, b, r, 0, Math.PI * 2)
    x.fillStyle = base; x.fill(); x.lineWidth = 3; x.strokeStyle = accent; x.stroke()
    x.font = 'bold ' + r + 'px ' + SANS; x.textAlign = 'center'
    x.fillStyle = accent; x.fillText(String(s.num), a, b)
  })
  if (bg) {
    // 主图会按最下面的站裁切，出处也放在这条安全边以内。
    const bottom = Math.max(...spots.map((p) => p.y)), y = bottom + 20
    const note = '© OpenStreetMap 贡献者'
    x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = '10px ' + SANS
    x.fillStyle = ink; x.strokeStyle = base; x.lineWidth = 3
    const side = spots.some((p) => p.y > y - 28 && p.x > 235) ? 156 : CARD.w - 20
    x.strokeText(note, side, y); x.fillText(note, side, y)
  }
  x.restore()
  return spots
}

function load(cv, src) {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    let im, done = false
    const finish = (value) => {
      if (done) return
      done = true; clearTimeout(timer)
      if (!value) freeImage(im)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), IMAGE_WAIT)
    const open = (path) => {
      if (done) return
      try {
        im = cv.createImage(); im.onload = () => finish(im); im.onerror = () => finish(null); im.src = path
      } catch (e) { finish(null) }
    }
    if (/^https?:/i.test(src)) wx.getImageInfo({ src, success: (r) => open(r && r.path), fail: () => finish(null) })
    else open(src)
  }).catch(() => null)
}

/** 只返回这一次打开、这一局的图；超时后的导出回调不能再登记站位。 */
async function cardOf(page, q = page.data.dice || {}) {
  const { w, h } = CARD, theme = skin(q.look, q.pal), job = page._passJob
  const scope = () => {
    const dice = page.data.dice || {}
    return JSON.stringify([page.data.topicId, (page._routeState || {}).sessionId, page._bookFor, dice.look, dice.pal])
  }
  const key = scope(), road = visited(page.data.nodes || []), stops = road.filter((s) => s.ll)
  if (!road.length) return ''
  let cv, bg, timer, closed = false
  const live = () => !closed && !page._playDisposed && job === page._passJob && key === scope()
  async function paint() {
    const still = await require.async('../../../pages/playkit/utils/route-still.js')
    let geo = null, frame = null, src = ''
    if (stops.length) {
      const [RF, G, F] = await Promise.all([
        page._flyRF ? page._flyRF() : require.async('../../../pages/play/utils/route-fly.js'),
        require.async('../../../pages/playkit/utils/fly-geo.js'),
        require.async('../../../pages/playkit/utils/film.js'),
      ])
      if (!live()) return ''
      geo = baked(page, stops, RF, G)
      if (geo) {
        const film = page._flyLayout.film
        frame = frameOf(film, F.keyOf(theme.look, theme.pal), page.data.nodes.length)
        src = frame ? film.map : geo.src
      } else geo = { at: stops.map((s) => RF.mercPx(17, ...s.ll)) }
    }
    if (!live()) return ''
    const dpr = stillScale(w, h)
    cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) })
    const far = !geo && page._flyUnder && page._flyUnder().far
    bg = await load(cv, geo ? src : far && (far.src || far.tiny))
    if (closed) { freeImage(bg); return '' }
    if (geo && bg) {
      const { shows } = await require.async('../../../pages/playkit/components/run-map/board.js')
      if (!live()) return ''
      const make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
      const { width: W, height: H } = bg
      if (!(W > 0 && H > 0) || (!frame && Math.abs(W * geo.H / (H * geo.W) - 1) > .02) || !shows(bg, make, () => {})) {
        freeImage(bg); bg = null
      } else if (frame) {
        const path = frame.route.map(([x, y]) => ({ x: x * W, y: y * H }))
        const at = stops.map((s) => { const k = frame.at[s.i]; return { ...path[k], k } })
        geo = { W, H, at, path }
      }
    }
    if (!live()) return ''
    const x = cv.getContext('2d')
    // 抽象图默认连起所有站。站序有断点时只借它排位，不补线。
    const split = !geo && road.some((s, i) => i && s.i !== road[i - 1].i + 1)
    const flat = still.drawRoute(x, { ...CARD, dpr, look: theme.look, pal: theme.pal, bg: geo ? null : bg,
      stops: geo || split ? [] : road.map((s) => ({ name: s.name, state: 'done' })) })
    let spots = flat.spots
    if (geo) spots = drawGeo(x, dpr, theme, stops, project(geo, stops), bg)
    else if (split) spots = drawGeo(x, dpr, theme, road, { spots: still.place(road.length, w, h, CARD.pad).at, lines: [] }, null)
    const url = await new Promise((give) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => give(r.tempFilePath), fail: () => give('') }))
    if (!url || !live() || JSON.stringify(visited(page.data.nodes || [])) !== JSON.stringify(road)) return ''
    kept.set(url, spots.map((p) => ({ x: p.x / w, y: p.y / h, r: PIN / w })))
    if (kept.size > 8) kept.delete(kept.keys().next().value)
    return url
  }
  try {
    const late = new Promise((give) => { timer = setTimeout(() => { closed = true; give('') }, LONG) })
    return await Promise.race([paint(), late])
  } catch (e) { return '' } finally {
    closed = true; clearTimeout(timer); freeImage(bg)
    if (cv) cv.width = cv.height = 0
  }
}
module.exports = { cardOf, mark }
