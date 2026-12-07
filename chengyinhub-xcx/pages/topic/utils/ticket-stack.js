'use strict'
/**
 * xfer-20261207 FLOW:原型首页「票夹」(web/src/world/home.js,业主第三轮:像 Apple Wallet,每个主题一张票叠成一摞)。
 * 选中的那张展开(封面、名字、路线读数、齿孔票根和「选择」),其余收成露出封面与名字的票条;
 * 点票条 = 它展开、原来那张收回。只有按钮,不滑(业主规则)。只动 transform。
 * 主包已满,票夹放在 pages/topic 分包(和主题详情同包),首页「编辑精选」标题行只加一个入口。
 */
const STRIP = 100    // rpx,收起的票条露出高度
const GAP = 12       // rpx
const FULL = 860     // rpx,展开那张的高度

function typeName(item) {
  const t = Number(item && item.productType)
  return t === 1 ? '城市定向' : (t === 2 ? '自由探索' : '')
}

/** /api/topic/list 的一行 → 一张票(字段只取接口有的,没有就不出)。 */
function toTicket(item, i) {
  const x = item || {}
  const stats = []
  const mins = Number(x.totalTime || x.duration)
  if (mins > 0) stats.push({ v: String(Math.round(mins > 600 ? mins / 60 : mins)), k: '分钟' })
  const km = Number(x.totalMileage || x.mileage)
  if (km > 0) stats.push({ v: String(Math.round(km * 10) / 10), k: '公里' })
  const stops = Number(x.nodeCount || x.pointCount)
  if (stops > 0) stats.push({ v: String(stops), k: '站' })
  const rating = Number(x.averageRating)
  if (Number(x.ratingTotal) > 0 && rating > 0) stats.push({ v: rating.toFixed(1), k: '评分' })
  const enroll = Number(x.signupCount || x.enrollCount || x.joinCount)
  return {
    id: x.id,
    no: 'No.' + String(i + 1).padStart(3, '0'),
    name: x.name || '',
    cover: String(x.cover || x.imgUrl || '').split(/[,;]/)[0],
    city: String(x.city || x.cityName || x.addressName || '').replace(/市$/, ''),
    kind: typeName(x),
    sub: x.subtitle || x.introduction || x.description || '',
    stats,
    live: enroll > 0 ? enroll + ' 人已报名' : '',
  }
}

/** 每张票的 Y(rpx)与层级:展开那张占 FULL,其余各占一条。 */
function layout(count, open) {
  const out = []
  let y = 0
  for (let i = 0; i < count; i++) {
    const on = i === open
    out.push({ y, z: on ? 20 : 10 + i, on })
    y += (on ? FULL : STRIP) + GAP
  }
  return { rows: out, height: y }
}

module.exports = { toTicket, layout, STRIP, GAP, FULL }
