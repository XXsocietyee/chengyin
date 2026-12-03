'use strict'

const { limitTrack, normalizeTrack } = require('./roam-track-simplify.js')

// V3-40:漫游记录卡的真实地图数据(原生 map 的 include-points / polyline / circles)。
// 只用这次自己记下的轨迹与途经点;不足两个有效点返回 null,由卡片退回示意图,不编造位置。
const MAX_POINTS = 300
const LINE = '#8C88FF' /* ds-ok P-7 轨迹亮紫,与示意图同色 */
const INK = '#15171C' /* ds-ok P-7 深色地图卡底 */
const WHITE = '#FFFFFF' /* ds-ok P-7 起终点白 */
const TONES = ['#8C88FF', '#B7BCC8', '#8C91A0', '#FFFFFF'] /* ds-ok P-7 店铺四色 */

function valid(p) {
  return p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))
    && Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lng)) <= 180
}
function toPoint(p) { return { latitude: Number(p.lat), longitude: Number(p.lng) } }
function thin(points) {
  if (points.length <= MAX_POINTS) return points
  const step = (points.length - 1) / (MAX_POINTS - 1)
  const out = []
  for (let i = 0; i < MAX_POINTS; i++) out.push(points[Math.round(i * step)])
  return out
}
function spanMeters(points) {
  let a = 90; let b = -90; let c = 180; let d = -180
  points.forEach((p) => { a = Math.min(a, p.latitude); b = Math.max(b, p.latitude); c = Math.min(c, p.longitude); d = Math.max(d, p.longitude) })
  const kx = Math.cos(((a + b) / 2) * Math.PI / 180)
  return Math.max((b - a) * 111320, (d - c) * 111320 * kx)
}
const MIN_SPAN_METERS = 900
const MIN_PAD_DEG = 0.0042
const MIN_FOG_SPAN_METERS = 3600
const MIN_FOG_PAD_DEG = 0.016

// 先按范围给一个能框住全程的缩放级(卡片地图约 300px 宽,四周留白),include-points 渲染后再精确框住
// 走查2:限制最大缩放为 15（短轨迹/原地起止不再放大成 zoom 18 绿底+巨型圆点），始终保留街道视野
function fitScale(span, lat) {
  const effective = Math.max(MIN_SPAN_METERS, Number(span) || 0)
  const mpp = effective * 1.6 / 300
  const z = Math.floor(Math.log2(156543 * Math.cos(lat * Math.PI / 180) / mpp))
  return Math.max(3, Math.min(15, z))
}
function buildFogPolygon(centerLat, centerLng, latSpan, lngSpan) {
  const dLat = Math.max(0.09, latSpan * 3.5)
  const dLng = Math.max(0.11, lngSpan * 3.5)
  return [{
    points: [
      { latitude: Math.min(89, centerLat + dLat), longitude: Math.max(-179, centerLng - dLng) },
      { latitude: Math.min(89, centerLat + dLat), longitude: Math.min(179, centerLng + dLng) },
      { latitude: Math.max(-89, centerLat - dLat), longitude: Math.min(179, centerLng + dLng) },
      { latitude: Math.max(-89, centerLat - dLat), longitude: Math.max(-179, centerLng - dLng) },
    ],
    fillColor: '#0B0E1A8F', /* ds-ok: 原生地图未探索迷雾半透明遮罩 */
    strokeColor: '#00000000',
    strokeWidth: 0,
  }]
}
function routeGeo(track, pois) {
  const pts = thin((Array.isArray(track) ? track : []).filter(valid).map(toPoint))
  if (pts.length < 2) return null
  const stops = (Array.isArray(pois) ? pois : []).filter(valid).map(toPoint)
  const all = pts.concat(stops)
  const span = spanMeters(all)
  const effectiveSpan = Math.max(MIN_SPAN_METERS, span)
  // 圆点按有效视野半径比例给值并设上限，避免短轨迹出现巨型重叠圆点
  const r = Math.max(10, Math.min(26, Math.round(effectiveSpan * 0.014)))
  const start = pts[0]; const end = pts[pts.length - 1]
  // 沿轨迹抽样点亮光晕，直观看清「已点亮区域」
  const litStep = Math.max(1, Math.ceil(pts.length / 18))
  const litCircles = []
  for (let i = 0; i < pts.length; i += litStep) {
    litCircles.push(Object.assign({
      radius: Math.max(65, Math.min(140, Math.round(effectiveSpan * 0.07))),
      fillColor: '#8C88FF38', /* ds-ok: 已点亮区域柔光 */
      color: '#A5A2FF88',
      strokeWidth: 1,
    }, pts[i]))
  }
  const circles = litCircles
    .concat(stops.map((p, i) => Object.assign({ radius: r, fillColor: TONES[i % 4], color: INK, strokeWidth: 2 }, p)))
    .concat([
      Object.assign({ radius: r, fillColor: INK, color: WHITE, strokeWidth: 3 }, start),
      Object.assign({ radius: r, fillColor: WHITE, color: INK, strokeWidth: 2 }, end),
    ])
  let a = 90; let b = -90; let c = 180; let d = -180
  all.forEach((p) => { a = Math.min(a, p.latitude); b = Math.max(b, p.latitude); c = Math.min(c, p.longitude); d = Math.max(d, p.longitude) })
  const padLat = Math.max(MIN_PAD_DEG, (b - a) * 0.22)
  const padLng = Math.max(MIN_PAD_DEG, (d - c) * 0.22)
  const centerLat = (a + b) / 2
  const centerLng = (c + d) / 2
  return {
    center: { latitude: centerLat, longitude: centerLng },
    scale: fitScale(span, centerLat),
    include: all.concat([
      { latitude: Math.max(-90, a - padLat), longitude: Math.max(-180, c - padLng) },
      { latitude: Math.min(90, b + padLat), longitude: Math.min(180, d + padLng) },
    ]),
    polyline: [{ points: pts, color: LINE, width: 5, borderColor: INK, borderWidth: 1 }],
    circles,
    polygons: buildFogPolygon(centerLat, centerLng, b - a, d - c),
  }
}

// 走查2:漫游大地图（聚合多条漫游记录，大视野城市地图 + 明确区分「仍有迷雾」与「已点亮区域」）
function buildFogMapGeo(sessions) {
  const rows = Array.isArray(sessions) ? sessions : []
  const allPoints = []
  const polyline = []
  const litCircles = []
  rows.forEach((s) => {
    const pts = thin((Array.isArray(s && s.track) ? s.track : []).filter(valid).map(toPoint))
    const stops = (Array.isArray(s && s.pois) ? s.pois : []).filter(valid).map(toPoint)
    if (pts.length >= 2) {
      polyline.push({ points: pts, color: LINE, width: 4, borderColor: INK, borderWidth: 1 })
    }
    const step = Math.max(1, Math.ceil(pts.length / 12))
    for (let i = 0; i < pts.length; i += step) {
      litCircles.push(Object.assign({
        radius: 160,
        fillColor: '#8C88FF44', /* ds-ok: 已点亮区域柔光 */
        color: '#B8B5FFAA',
        strokeWidth: 2,
      }, pts[i]))
    }
    stops.forEach((p) => {
      litCircles.push(Object.assign({
        radius: 110,
        fillColor: '#7CF0A038', /* ds-ok: 探索地点点亮圈 */
        color: '#7CF0A0AA',
        strokeWidth: 2,
      }, p))
    })
    pts.forEach((p) => allPoints.push(p))
    stops.forEach((p) => allPoints.push(p))
  })
  if (!allPoints.length) return null
  let a = 90; let b = -90; let c = 180; let d = -180
  allPoints.forEach((p) => { a = Math.min(a, p.latitude); b = Math.max(b, p.latitude); c = Math.min(c, p.longitude); d = Math.max(d, p.longitude) })
  const span = Math.max(MIN_FOG_SPAN_METERS, spanMeters(allPoints))
  const centerLat = (a + b) / 2
  const centerLng = (c + d) / 2
  const padLat = Math.max(MIN_FOG_PAD_DEG, (b - a) * 0.25)
  const padLng = Math.max(MIN_FOG_PAD_DEG, (d - c) * 0.25)
  const mpp = span * 1.6 / 340
  const rawZ = Math.floor(Math.log2(156543 * Math.cos(centerLat * Math.PI / 180) / mpp))
  const scale = Math.max(10, Math.min(13, rawZ))
  return {
    center: { latitude: centerLat, longitude: centerLng },
    scale,
    include: [
      { latitude: Math.max(-90, a - padLat), longitude: Math.max(-180, c - padLng) },
      { latitude: Math.min(90, b + padLat), longitude: Math.min(180, d + padLng) },
    ],
    polyline,
    circles: litCircles.slice(0, 60),
    polygons: buildFogPolygon(centerLat, centerLng, b - a, d - c),
  }
}

const WIDTH = 670
const HEIGHT = 520
const PADDING = 60

function buildRouteGeometry(session) {
  const track = limitTrack(session && session.track)
  if (track.length < 2) return { segs: [], poiDots: [] }

  const kx = Math.cos(track[0].lat * Math.PI / 180)
  const project = (point) => ({ x: point.lng * kx, y: -point.lat })
  const trackPoints = track.map(project)
  const poiPoints = normalizeTrack(session && session.pois).map(project)
  const all = trackPoints.concat(poiPoints)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  all.forEach((point) => {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  })
  const scale = Math.min(
    (WIDTH - PADDING * 2) / Math.max(1e-9, maxX - minX),
    (HEIGHT - PADDING * 2) / Math.max(1e-9, maxY - minY),
  )
  const offsetX = (WIDTH - (maxX - minX) * scale) / 2 - minX * scale
  const offsetY = (HEIGHT - (maxY - minY) * scale) / 2 - minY * scale
  const x = (point) => point.x * scale + offsetX
  const y = (point) => point.y * scale + offsetY
  const segs = []
  for (let index = 1; index < trackPoints.length; index += 1) {
    const fromX = x(trackPoints[index - 1])
    const fromY = y(trackPoints[index - 1])
    const toX = x(trackPoints[index])
    const toY = y(trackPoints[index])
    const length = Math.hypot(toX - fromX, toY - fromY)
    if (length < 2) continue
    segs.push({
      i: index,
      x: Math.round(fromX),
      y: Math.round(fromY),
      len: Math.round(length) + 2,
      deg: Math.round(Math.atan2(toY - fromY, toX - fromX) * 180 / Math.PI),
    })
  }
  const poiDots = poiPoints.map((point, index) => ({
    i: index,
    x: Math.round(x(point)),
    y: Math.round(y(point)),
    tone: index % 4,
  }))
  return { segs, poiDots }
}


module.exports = { routeGeo, buildFogMapGeo, fitScale, MAX_POINTS, buildRouteGeometry }
