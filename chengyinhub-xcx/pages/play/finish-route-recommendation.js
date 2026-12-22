const moneyFormat = require('../../utils/money-format.js')
const { toTimestamp } = require('../../utils/datetime.js')

// 默认开;后台建 feature.flag.finishNextRoute=false 才关
function isEnabled(features) {
  return !(features && features.finishNextRoute === false)
}

// r17 L12:下一条路线由服务端战报 nextRoute 给(同城、在售、没买过、没走过;第二条折后价也由服务端算),端上只渲染。
// r17 L12 复核(lead,D9):iPhone 上只有服务端说「iPhone 付得了这个折后价」(iosPayable)才展示优惠;否则只写原价(下单也按原价)
function isIos(platform) {
  if (platform === undefined) { try { platform = (wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()).platform } catch (e) { platform = '' } }
  return String(platform || '').toLowerCase() === 'ios'
}

function fromServer(next, now, platform) {
  if (!next || next.topicId == null || !(Number(next.price) > 0)) return null
  const o = next.offer
  const left = o ? toTimestamp(o.expiresAt) - (now || Date.now()) : 0
  const offer = o && o.percentOff > 0 && Number(o.price) > 0 && left > 0 && !(isIos(platform) && o.iosPayable !== true)
  return {
    kind: 'topic',
    id: next.topicId,
    title: next.title || '下一条路线',
    cover: next.cover || '',
    meta: next.meta || '',
    priceText: '¥' + moneyFormat.decimalText(offer ? o.price : next.price),
    listText: offer ? '¥' + moneyFormat.decimalText(next.price) : '',
    offerText: offer ? '第二条 ' + (100 - o.percentOff) / 10 + ' 折 · 还剩 ' + Math.ceil(left / 3600000) + ' 小时' : ''
  }
}

/** 通行证:在售、本人未持有、月卡(没有就年卡)可付才给。 */
function passOffer(overview) {
  if (!overview || overview.enabled !== true || (overview.holding && overview.holding.active === true)) return null
  const plans = (Array.isArray(overview.plans) ? overview.plans : []).filter((p) => p && p.xpayReady !== false && p.title && p.priceFen > 0 && p.validDays > 0)
  const plan = plans.find((p) => p.planCode === 'MONTH') || plans.find((p) => p.planCode === 'YEAR')
  return plan ? { kind: 'pass', id: plan.planCode, title: '通行证' + plan.title, meta: plan.validDays + ' 天', priceText: moneyFormat.yuan(plan.priceFen / 100) } : null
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
    bizType: card.kind, bizId: card.id,
    properties: trackProperties(card, dependencies.mode)
  })
  dependencies.navigate(card.kind === 'pass' ? '/subpackageMember/market/membership/index' : '/pages/topic/index/index?id=' + card.id)
  return true
}

module.exports = { isEnabled, fromServer, passOffer, openCandidate, impressionSource, trackProperties }
