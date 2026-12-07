// 圣诞寻树 · 城市 → 路线选择的纯逻辑(页面只 setData,这里可单测)。设计参照原型 xmasgame.js xmasCity / xmMap:
// 整城视图 = 每条路线一种颜色的粗描边折线 + 起点字母 + 树的小点;点路线 / 字母 / 树 → 只亮这一条,树按顺序编号,
// 镜头收到这条路线,下边距按底部面板实际高度算(面板盖住的那截不算可见区)。不漂移、不自动转镜头。
const DATA = require('../../data/xmas-tree-hunt.js')
const mapStyle = require('../../../utils/map-style.js')

const MARKER_DIR = '/subpackageJourney/images/xmas-markers/'
const NAVY = '#0B1230' /* ds-ok: 原生地图 polyline 不支持 CSS token,取原型路线描边色 */
const CREAM = '#F7F1E3' /* ds-ok: 同上,原型路线外描边 */
const DIM_ALPHA = '4D' // 没选中的路线压到 30%
const RESUME_KEY = 'cy_xmas_last_run'
const CARDS_KEY = 'cy_xmas_cards_v1'

function cities() { return DATA.cities }
function city(id) { return DATA.cities.find((c) => c.id === id) || null }
function hm(m) { return m >= 90 ? (Math.round(m / 30) / 2) + ' 小时' : m + ' 分钟' }
const letter = (i) => String.fromCharCode(65 + i)

/** 城市列表卡:封面、名字、树与路线数、本机点亮过几棵(读 play 端写的图鉴)。 */
function cityCards(collected) {
  const got = collected || {}
  return DATA.cities.map((c) => {
    const lit = c.trees.filter((t) => got[t.id]).length
    return { id: c.id, name: c.name, cover: c.cover, meta: c.trees.length + ' 棵树 · ' + c.routes.length + ' 条路线', lit: lit ? '已点亮 ' + lit : '' }
  })
}

/** 底部面板的路线卡(整城视图)。 */
function routeCards(c) {
  return c.routes.map((r, i) => ({
    i, id: r.id, letter: letter(i), colour: r.colour, name: r.name,
    meta: '走路 ' + r.km + ' 公里 · 约 ' + hm(r.mins) + ' · ' + r.stops.length + ' 棵树' + (r.paid.length ? ' · 含 ' + r.paid.length + ' 处收费' : ''),
    fit: r.fit,
  }))
}

/** 选中路线的详情(面板第二屏):事实、按顺序的树、两个按钮由页面画。 */
function routeDetail(c, i) {
  const r = c.routes[i]
  if (!r) return null
  const facts = ['故事约 ' + hm(r.story) + '，比走路长，可以坐下来听；中途可以先退出，改天接着走']
  if (r.rest) facts.push(r.rest + ' 处可以歇脚、上洗手间、暖和一下')
  if (c.best) facts.push('建议：' + c.best)
  if (r.paid.length) facts.push('收费：' + r.paid.join('；'))
  if (r.old) facts.push(r.old + ' 处是往年信息，以现场为准')
  if (r.cold) facts.push(r.cold)
  return {
    i, id: r.id, topicId: r.topicId, letter: letter(i), colour: r.colour, name: r.name,
    meta: '走路 ' + r.km + ' 公里 · 约 ' + hm(r.mins) + ' · ' + r.stops.length + ' 棵树 · ' + r.photos + ' 处拍照得徽章',
    from: '从 ' + r.from + ' 出发' + (r.how ? ' · ' + r.how : ''),
    facts,
    stops: r.stops.map((ti, k) => { const t = c.trees[ti]; return { k: k + 1, name: t.n, sub: t.addr + (t.paid ? ' · 需购票' : '') } }),
  }
}

const pt = (lng, lat) => ({ longitude: lng, latitude: lat })

/** 折线:每条路线自己的颜色,奶油色粗描边;选中一条时其余压暗、变细。 */
function polylines(c, sel) {
  return c.routes.map((r, i) => {
    const on = sel < 0 || sel === i
    return {
      points: r.line.map(([lng, lat]) => pt(lng, lat)),
      color: on ? r.colour : r.colour + DIM_ALPHA,
      width: on ? (sel === i ? 7 : 5) : 3,
      borderColor: on ? CREAM : NAVY,
      borderWidth: on ? 2 : 1,
      level: 'abovebuildings',
    }
  })
}

/** 标记:id 编码 = 路线起点 1000+i,树 2000+树序号。整城:起点字母 + 小点;选中:这条路线的树按顺序编号,别的树变灰点。 */
function markers(c, sel) {
  const out = []
  const owner = c.trees.map((_, ti) => c.routes.findIndex((r) => r.stops.indexOf(ti) >= 0))
  c.trees.forEach((t, ti) => {
    const order = sel >= 0 ? c.routes[sel].stops.indexOf(ti) : -1
    const ci = owner[ti] < 0 ? 0 : owner[ti] % 4
    const icon = order >= 0 ? 'n-' + (sel % 4) + '-' + Math.min(order + 1, 8) + '.png' : sel >= 0 ? 'd-dim.png' : 'd-' + ci + '.png'
    const size = order >= 0 ? 28 : 14
    out.push({ id: 2000 + ti, longitude: t.lng, latitude: t.lat, width: size, height: size, anchor: { x: 0.5, y: 0.5 },
      iconPath: MARKER_DIR + icon, zIndex: order >= 0 ? 30 + order : 5,
      ariaLabel: (order >= 0 ? '第 ' + (order + 1) + ' 棵，' : '') + t.n })
  })
  if (sel < 0) {
    c.routes.forEach((r, i) => {
      const first = c.trees[r.stops[0]]
      out.push({ id: 1000 + i, longitude: first.lng, latitude: first.lat, width: 32, height: 32, anchor: { x: 0.5, y: 0.5 },
        iconPath: MARKER_DIR + 's-' + (i % 4) + '.png', zIndex: 50, ariaLabel: '路线 ' + letter(i) + '：' + r.name })
    })
  }
  return out
}

/** 点到的标记属于哪条路线:起点直接是那条;树 = 当前选中路线里有它就留在当前,否则第一条经过它的路线。 */
function routeOfMarker(c, markerId, sel) {
  const id = Number(markerId)
  if (id >= 1000 && id < 2000) return c.routes[id - 1000] ? id - 1000 : -1
  const ti = id - 2000
  if (!c.trees[ti]) return -1
  if (sel >= 0 && c.routes[sel].stops.indexOf(ti) >= 0) return sel
  return c.routes.findIndex((r) => r.stops.indexOf(ti) >= 0)
}

/** 点在地图空白处:离点最近的路线(米),在 maxM 之内才算点中;原型是 12 px 容差,这里按当前比例尺换成米。 */
function routeNear(c, lng, lat, maxM) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540
  let best = -1, bestD = Infinity
  c.routes.forEach((r, i) => {
    for (let k = 1; k < r.line.length; k++) {
      const ax = (r.line[k - 1][0] - lng) * kx, ay = (r.line[k - 1][1] - lat) * ky, bx = (r.line[k][0] - lng) * kx, by = (r.line[k][1] - lat) * ky
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy
      const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0
      const d = Math.hypot(ax + t * dx, ay + t * dy)
      if (d < bestD) { bestD = d; best = i }
    }
  })
  return bestD <= maxM ? best : -1
}

/** 腾讯地图 scale(3–20)下 12 px 约等于多少米(1 px ≈ 156543 m / 2^scale × cos(lat),再取 2 倍余量给手指)。 */
function tapToleranceM(scale, lat) {
  const s = Number(scale) || 14
  return Math.max(15, 12 * 2 * 156543.03 * Math.cos(lat * Math.PI / 180) / Math.pow(2, s))
}

/** 取景点:整城 = 所有路线的线;选中 = 这一条的线。 */
function fitPoints(c, sel) {
  const rs = sel >= 0 ? [c.routes[sel]] : c.routes
  const out = []
  rs.forEach((r) => r.line.forEach(([lng, lat], k) => { out.push(pt(lng, lat)) }))
  return out
}

/** includePoints 的 padding(px,[上,右,下,左]):底部面板盖住的高度 + 留白;顶上让出导航栏。 */
function fitPadding(sheetPx, topPx) {
  const bottom = Math.max(24, Math.round(Number(sheetPx) || 0) + 24)
  return [Math.max(24, Math.round(Number(topPx) || 0) + 16), 36, bottom, 36]
}

/** 底图:按外观推(星尘 → black)读 utils/map-style.js;仓库里没有 key 时 subkey 空 + layer-style 0 = 微信官方默认底图,
 *  上传前 scripts/release-map-style.js 注入真 key 与序号(不在页面里写死)。 */
function mapBinding(style) {
  const s = style || mapStyle.MAP_STYLE
  const kind = mapStyle.kindForLook({ style: 'STARDUST', palette: 'XMAS' })
  if (!mapStyle.configured(s)) return { subkey: '', layerStyle: 0 }
  return mapStyle.mapStyleFor(kind, s)
}

/** 地图初始中心:所有树的外框中心(includePoints 铺图前的占位)。 */
function center(c) {
  const lng = c.trees.map((t) => t.lng), lat = c.trees.map((t) => t.lat)
  return { longitude: (Math.min(...lng) + Math.max(...lng)) / 2, latitude: (Math.min(...lat) + Math.max(...lat)) / 2 }
}

/** 续玩:玩家页(xmas-play.js)记下的上一局;城市列表顶上给「继续」。 */
function readResume(store) {
  try {
    const v = (store || wx).getStorageSync(RESUME_KEY)
    if (!v || typeof v !== 'object' || !v.topicId) return null
    for (const c of DATA.cities) {
      const r = c.routes.find((x) => String(x.topicId) === String(v.topicId))
      if (r) return { topicId: String(v.topicId), regId: v.regId ? String(v.regId) : '', city: c.name, route: r.name, where: v.chapter || '', done: !!v.done }
    }
  } catch (e) { /* 读不到就当没有 */ }
  return null
}

/** 本机存过的圣诞卡数量(玩家页写,城市列表只显示数)。 */
function cardCount(store) {
  try { const a = (store || wx).getStorageSync(CARDS_KEY); return Array.isArray(a) ? a.length : 0 } catch (e) { return 0 }
}

module.exports = { mapBinding, cities, city, cityCards, routeCards, routeDetail, polylines, markers, routeOfMarker, routeNear, tapToleranceM, fitPoints, fitPadding, center, readResume, cardCount, hm, RESUME_KEY, CARDS_KEY, credit: DATA.credit, cover: DATA.cover }
