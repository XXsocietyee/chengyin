'use strict'
/**
 * xfer-20261207 HOME:原型首页「票夹」1:1(web/src/world/home.js + home.css,业主第三轮:像 Apple Wallet,每个主题一张票叠成一摞)。
 * 选中的那张展开(封面、名字、路线读数、齿孔票根和「选择」),其余收成露出封面与名字的票条;
 * 点票条 = 它展开、原来那张收回。只有按钮,不滑(业主规则)。只动 transform / opacity。
 * 尺寸 = 原型 px × 750/390:票高 468px → 900rpx,票条 50px(多于 5 张 44px)→ 96 / 85rpx,间距 6px → 12rpx。
 * 主包已满,票夹放在 pages/topic 分包(和主题详情同包),首页「编辑精选」标题行只加一个入口。
 */
const STRIP = 96        // rpx,收起的票条露出高度(原型 50px)
const STRIP_MANY = 85   // rpx,多于 5 张时(原型 44px)
const GAP = 12          // rpx(原型 6px)
const FULL = 900        // rpx,票高(原型 468px)
const HEAD = 96         // rpx,票条封面高(原型 .tkh__head 50px)
const HEAD_ON = 377     // rpx,展开那张封面高(原型 196px)
const WIDTH = 688       // rpx,票宽(390px 屏 − 左右各 16px)

// 外观名(原型 core.js:28 LOOK_NAME;票面右上「城市 · 外观」与读数第 4 格)。圣诞 = 星尘 + 配色 XMAS(业主决定 4)。
// 只认 look_json 的 style / palette 两个枚举,不看主题 id。pages/play/utils/theme-look.js 在别的分包,这里只留这张名字表。
const LOOK_NAME = { STARDUST: '星尘', PAPER: '纸本', SURVIVAL: '末世', CYBER: '城市' }
function lookName(lookJson) {
  let look = lookJson
  if (typeof look === 'string') { try { look = look ? JSON.parse(look) : null } catch (e) { look = null } }
  const style = String((look && look.style) || 'STARDUST').toUpperCase()
  if (style === 'STARDUST' && String((look && look.palette) || '').toUpperCase() === 'XMAS') return '圣诞'
  return LOOK_NAME[style] || LOOK_NAME.STARDUST
}

/**
 * 主题详情(/api/topic/info-to-user)到了以后把票补成原型的样子(home.js:21-23):
 * 右上 = 城市 · 外观名;读数 = 分钟 / 公里 / 章 / 外观。新后端的列表行自带 lookJson + chapterCount(toTicket 直接用);
 * 后端还没发版时列表行没有 chapterCount,页面才退回每张票(最多 5 张)各读一次详情再调这里。
 */
function withInfo(ticket, info) {
  if (!ticket || !info) return ticket
  const look = lookName(info.lookJson)
  const chapters = Number(info.totalChapterCount) || (Array.isArray(info.chaptersList) ? info.chaptersList.length : 0)
  const stats = ticket.stats.filter((s) => s.k === '分钟' || s.k === '公里')
  if (chapters > 0) stats.push({ v: String(chapters), k: '章' })
  stats.push({ v: look, k: '外观' })
  return Object.assign({}, ticket, { kind: look, stats })
}

/** /api/topic/list 的一行 → 一张票(字段只取接口有的,没有就不出;不编造「今天 N 人走过」)。 */
function toTicket(item, i) {
  const x = item || {}
  const stats = []
  const mins = Number(x.totalTime || x.duration)
  if (mins > 0) stats.push({ v: String(Math.round(mins > 600 ? mins / 60 : mins)), k: '分钟' })
  const km = Number(x.totalMileage || x.mileage)
  if (km > 0) stats.push({ v: String(Math.round(km * 100) / 100), k: '公里' })
  const stops = Number(x.locationCount || x.nodeCount || x.pointCount)
  if (stops > 0) stats.push({ v: String(stops), k: '站' })
  const rating = Number(x.averageRating)
  if (Number(x.ratingTotal) > 0 && rating > 0) stats.push({ v: rating.toFixed(1), k: '评分' })
  const seen = Number(x.signupCount || x.enrollCount || x.joinCount)
  const views = Number(x.viewCount)
  const city = String(x.city || x.cityName || x.addressName || '').replace(/市$/, '')
  // 列表行自带票面读数(后端 selectTicketFaceByIds):chapterCount 有值 = 新后端,直接出原型票面,不再逐票读详情
  const faced = x.chapterCount != null
  const base = {
    id: x.id,
    no: 'No.' + String(i + 1).padStart(3, '0'),
    name: x.name || '',
    cover: String(x.cover || x.imgUrl || '').split(/[,;]/)[0],
    city,
    kind: '',   // 原型这里是外观名,由 withInfo 补;详情没到之前只出城市,不放「城市定向 / 自由探索」(原型没有这个词)
    sub: x.subtitle || x.introduction || x.description || '',
    stats: stats.slice(0, 4),
    live: seen > 0 ? seen + ' 人已报名' : (views > 0 ? views + ' 人看过' : ''),
    route: '一条步行路线' + (city ? ' · ' + city : ''),
    faced,
  }
  return faced ? withInfo(base, { lookJson: x.lookJson, totalChapterCount: x.chapterCount }) : base
}

/** 每张票的 Y(rpx)与层级:展开那张占 FULL,其余各占一条(原型 layout())。height = 最后一张的底。 */
function layout(count, open) {
  const strip = count > 5 ? STRIP_MANY : STRIP
  const out = []
  let y = 0
  for (let i = 0; i < count; i++) {
    const on = i === open
    out.push({ y, z: on ? 20 : 10 + i, on })
    y += (on ? FULL : strip) + GAP
  }
  return { rows: out, height: count ? out[count - 1].y + FULL : 0 }
}

/**
 * 封面裁切(原型 object-fit:cover; object-position:50% 40%):封面层固定为展开高,图按宽铺满,
 * 顶部偏移 = (图高 − 框高) × 0.4;收起时框高 96rpx,多上移 (377 − 96) × 0.4 ≈ 112rpx(在 WXSS 里用 transform 做)。
 * 图比展开框还扁时退回 aspectFill 铺满展开框。
 */
function coverFit(w, h) {
  const H = w > 0 && h > 0 ? Math.round(WIDTH * h / w) : 0
  if (H < HEAD_ON) return { h: HEAD_ON, top: 0 }
  return { h: H, top: -Math.round((H - HEAD_ON) * 0.4) }
}

module.exports = { toTicket, withInfo, lookName, layout, coverFit, STRIP, STRIP_MANY, GAP, FULL, HEAD, HEAD_ON }
