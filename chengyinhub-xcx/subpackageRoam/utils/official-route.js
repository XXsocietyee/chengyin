'use strict'
// 官方路线(GET /api/preset/route/list、/route/info)的数据整形。
// 字段单位以库注释为准:totalDistance=公里,totalTime/nodeTime=分钟。
const i18n = require('../../utils/i18n')
require('../i18n/roamRoutes')
const tt = (k, p) => i18n.t('roamRoutes', k, p)

function text(value) {
  return value == null ? '' : String(value).trim()
}

function positive(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function distanceText(km) {
  const n = positive(km)
  if (!n) return ''
  return tt('km', { n: Number.isInteger(n) ? n : n.toFixed(1) })
}

// L05-149:按单位命名,本接口的 totalTime / nodeTime 是分钟(public-catalog 的是秒,见 durationSec)
function durationMin(minutes) {
  const n = Math.round(positive(minutes))
  if (!n) return ''
  if (n < 60) return tt('min', { n })
  const h = Math.floor(n / 60)
  const m = n % 60
  return m ? tt('hm', { h, m }) : tt('h', { h })
}

function normalizeRoute(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = text(raw.id)
  const name = text(raw.name)
  if (!id || !name) return null
  const meta = [text(raw.city), distanceText(raw.totalDistance), durationMin(raw.totalTime)].filter(Boolean)
  return {
    id,
    name,
    city: text(raw.city),
    previewImg: text(raw.previewImg),
    metaText: meta.join(' · '),
  }
}

function normalizeRouteList(list) {
  if (!Array.isArray(list)) return null
  return list.map(normalizeRoute).filter(Boolean)
}

function normalizeNode(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const name = text(raw.name)
  if (!name) return null
  const lat = Number(raw.latitude)
  const lng = Number(raw.longitude)
  const hasPoint = text(raw.latitude) !== '' && text(raw.longitude) !== ''
    && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  return {
    key: text(raw.id) || `n${index}`,
    order: index + 1,
    name,
    address: text(raw.address),
    imgUrl: text(raw.imgUrl),
    stayText: durationMin(raw.nodeTime),
    lat: hasPoint ? lat : null,
    lng: hasPoint ? lng : null,
  }
}

function normalizeRouteDetail(raw) {
  const base = normalizeRoute(raw)
  if (!base) return null
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : [])
    .map(normalizeNode).filter(Boolean)
    .map((node, i) => Object.assign(node, { order: i + 1 }))
  return Object.assign(base, { nodes })
}

// A-03(2026-12-01):平台在售的城市线路是 cms_topic(product_type=1 / CLASSIC),与首页主题列表同一个口
// POST /api/topic/list;只认服务端投影的「来源」槽 contentPublisherType === 'PLATFORM',俱乐部/会员发的不算官方。
function firstImage(raw) {
  const pick = (v) => text(v).split(/[,;]/).map((s) => s.trim()).filter(Boolean)[0] || ''
  return pick(raw.imgArr) || pick(raw.imgUrl)
}

function normalizePlatformCityTopics(rows) {
  if (!Array.isArray(rows)) return null
  return rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)
      && r.contentPublisherType === 'PLATFORM' && Number(r.productType) === 1)
    .map((r) => {
      const id = text(r.id)
      const name = text(r.name)
      if (!id || !name) return null
      return { id, key: 't' + id, kind: 'topic', name, city: text(r.cityName), previewImg: firstImage(r), metaText: text(r.cityName) }
    })
    .filter(Boolean)
}

module.exports = { distanceText, durationMin, normalizeRoute, normalizeRouteList, normalizeRouteDetail, normalizePlatformCityTopics }
