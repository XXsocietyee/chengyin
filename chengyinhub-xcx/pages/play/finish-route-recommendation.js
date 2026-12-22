const moneyFormat = require('../../utils/money-format.js')
const { priceFrom } = require('../../utils/topic-price.js')

function isEnabled(features) {
  return !!features && features.finishNearbyRoute === true
}

// U08-02:只推荐还能买的 —— 服务端给了结束时间且已过就跳过(未给则按列表公开闸)
function parseServerTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)) return NaN
  return new Date(value.replace(' ', 'T') + (value.length === 16 ? ':00' : '') + '+08:00').getTime()
}

function stillOpen(item, now) {
  const end = parseServerTime(item && item.endDate)
  return !Number.isFinite(end) || end > now
}

// 同城的下一条付费路线:城市取本路线在同一份列表里的 cityCode,认不出城市就不推荐,不拿外地路线凑。
function pickCandidate(rows, currentTopicId, completedIds, now) {
  const at = Number.isFinite(now) ? now : Date.now()
  const list = (rows || []).filter((item) => item && item.id != null)
  const current = list.find((item) => String(item.id) === String(currentTopicId))
  if (!current || !current.cityCode) return null
  const candidate = list.find((item) => item !== current && String(item.cityCode) === String(current.cityCode)
    && !(completedIds && completedIds[String(item.id)])
    && priceFrom(item) > 0 && stillOpen(item, at))
  if (!candidate) return null
  return {
    id: candidate.id,
    title: candidate.name || '下一条路线',
    cover: String(candidate.imgUrl || '').split(/[,;]/)[0],
    meta: candidate.addressName || '',
    priceText: '¥' + moneyFormat.decimalText(priceFrom(candidate)) + ' 起'
  }
}

// 曝光与点击同一身份:impressionId 把一次点击连到那一次曝光;来源局与来源主题让推荐效果追到原局。
// 点击只是打开详情,不是报名成功 —— 报名事实仍由详情页原报名链产生。
function impressionSource(source, now) {
  const s = source || {}
  const pick = (v) => (v == null || v === '' ? null : String(v))
  const at = Number.isFinite(now) ? now : Date.now()
  return {
    impressionId: 'frr-' + at.toString(36) + '-' + Math.floor(Math.random() * 1e8).toString(36),
    sourceActivityId: pick(s.activityId), sourceTopicId: pick(s.topicId), sourceRunId: pick(s.runId)
  }
}

function trackProperties(card, mode) {
  const src = (card && card.source) || {}
  return { mode, placement: 'play_finish', impressionId: src.impressionId || null,
    sourceActivityId: src.sourceActivityId || null, sourceTopicId: src.sourceTopicId || null, sourceRunId: src.sourceRunId || null }
}

function openCandidate(card, dependencies) {
  if (!card || card.id == null || !dependencies) return false
  dependencies.track('finish_route_recommendation_click', {
    bizType: 'topic', bizId: card.id,
    properties: trackProperties(card, dependencies.mode)
  })
  dependencies.openTopic(card.id)
  return true
}

module.exports = { isEnabled, pickCandidate, openCandidate, impressionSource, trackProperties }
