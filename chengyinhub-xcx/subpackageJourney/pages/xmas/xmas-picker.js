// 圣诞寻树 · 城市 → 路线选择的纯逻辑(页面只 setData,这里可单测)。设计参照原型 xmasgame.js xmasCity / xmMap:
// 整城视图 = 每条路线一种颜色的粗描边折线 + 起点字母 + 树的小点;点路线 / 字母 / 树 → 只亮这一条,树按顺序编号,
// 镜头收到这条路线,下边距按底部面板实际高度算(面板盖住的那截不算可见区)。不漂移、不自动转镜头。
const DATA = require('../../data/xmas-tree-hunt.js')
const BOOK = require('./xmas-book.js')
const mapStyle = require('../../../utils/map-style.js')
const CATALOG_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/catalog.json'
const CATALOG_TTL_MS = 5 * 60 * 1000
let _remoteAt = 0, _remoteBusy = false
const _remoteWaiters = []

/** 把 OSS 下发的动态城市 / 路线 / 图鉴覆盖到运行时数据(按城 id 局部合并,未下发的城沿用本地兜底)。
 *  支持两种形态:{ cities: [...], book: { img, cities: { sh: { bt, t } } } }。 */
function applyCatalog(remote) {
  if (!remote || typeof remote !== 'object') return false
  let changed = false
  if (Array.isArray(remote.cities) && remote.cities.length) {
    const byId = {}
    remote.cities.forEach((c) => { if (c && c.id && Array.isArray(c.trees) && Array.isArray(c.routes)) byId[c.id] = c })
    const next = DATA.cities.map((c) => (byId[c.id] ? Object.assign({}, c, byId[c.id]) : c))
    Object.keys(byId).forEach((id) => { if (!next.some((c) => c.id === id)) next.push(byId[id]) })
    DATA.cities = next
    changed = true
  }
  if (remote.book && typeof remote.book === 'object') {
    if (typeof remote.book.img === 'string' && remote.book.img) BOOK.img = remote.book.img
    if (remote.book.cities && typeof remote.book.cities === 'object') {
      BOOK.cities = Object.assign({}, BOOK.cities, remote.book.cities)
    }
    changed = true
  }
  return changed
}

/** 异步拉取 OSS 动态清单(5 分钟缓存;离线或未传文件时静默使用包内兜底,无需重传小程序即可更换任意城市地点)。 */
function loadRemoteCatalog(cb, wxApi) {
  const done = typeof cb === 'function' ? cb : () => {}
  if (_remoteAt && Date.now() - _remoteAt < CATALOG_TTL_MS) { done(false); return }
  const api = wxApi || (typeof wx !== 'undefined' ? wx : null)
  if (!api || typeof api.request !== 'function') { done(false); return }
  _remoteWaiters.push(done)
  if (_remoteBusy) return
  _remoteBusy = true
  const finish = (ok) => {
    _remoteBusy = false
    const list = _remoteWaiters.splice(0)
    list.forEach((fn) => { try { fn(ok) } catch (_) {} })
  }
  try {
    api.request({
      url: CATALOG_URL,
      dataType: 'json',
      timeout: 5000,
      success: (res) => {
        if (res && res.statusCode === 200 && res.data && applyCatalog(res.data)) {
          _remoteAt = Date.now()
          finish(true)
          return
        }
        finish(false)
      },
      fail: () => finish(false),
    })
  } catch (e) { finish(false) }
}

/* 2026-12-14 业主「路线颜色太亮」:原型 XROUTE_COL(#7CC8FF / #FF8FB1 / #B9A2FF / #7FE3C4,饱和度 100%,外加整圈光晕)
   换成贴深蓝底图与圣诞色(奶油 / 金 / 冬青红)的低饱和档:霜蓝、莓果玫瑰、薰衣草、松针绿、暖金、雾白。按路线序号取,
   面板卡左边条、字母圆、地图折线、起点字母同一色;数据里的 r.colour(生成器写的原型色)不再上屏。 */
const ROUTE_TONES = ['#8FB0D3', '#D598A3', '#ADA3D1', '#8DBFA9', '#D9BE8C', '#C5CAD6'] /* ds-ok 原生地图折线 / 烘图 SVG 不读 CSS token */
const tone = (i) => ROUTE_TONES[i % ROUTE_TONES.length]
const RESUME_KEY = 'cy_xmas_last_run'
const CARDS_KEY = 'cy_xmas_cards_v1'
const COL_KEY = 'cy_xmas_col_v1'   // 图鉴:玩家页(xmas-play.js)走完一站记 城id:树短名(原型 XCOL,只在本机)
const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/'
const TREE3D = OSS + 'xmas-map/tree3d.png'   // 原型 XM_TREE3D(本地地图 lane 已上 OSS)
const NO = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

function cities() { return DATA.cities }
function city(id) { return DATA.cities.find((c) => c.id === id) || null }
function hm(m) { return m >= 90 ? (Math.round(m / 30) / 2) + ' 小时' : m + ' 分钟' }
const letter = (i) => String.fromCharCode(65 + i)

/** 本机图鉴(原型 XCOL):{ 'sh:兴业太古汇': 时间戳 }。 */
function readCol(store) {
  try { const v = (store || wx).getStorageSync(COL_KEY); return v && typeof v === 'object' ? v : {} } catch (e) { return {} }
}
const colKey = (c, t) => c.id + ':' + t.n
function gotCount(c, col) { return c.trees.filter((t) => col && col[colKey(c, t)]).length }

/** 城市列表卡(原型 xmasCities .xcs__c):封面、名字、树与路线数、本机点亮过几棵。 */
function cityCards(collected) {
  const col = collected || {}
  return DATA.cities.map((c, i) => {
    const lit = gotCount(c, col)
    return { id: c.id, i, name: c.name, cover: c.cover, meta: c.trees.length + ' 棵树 · ' + c.routes.length + ' 条路线', lit: lit ? '已点亮 ' + lit : '' }
  })
}

/** 面板头(原型 .xcity__head):粗体一句城市介绍 + 出发时段;左下「已点亮 / 总数 · 图鉴」。 */
function cityHead(c, col) {
  return { blurb: c.blurb || '', best: c.best || '', got: gotCount(c, col || {}), total: c.trees.length }
}

/** 面板路线卡(原型 .xr):字母圆、名字、走路读数、适合谁(绿)。 */
function routeCards(c) {
  return c.routes.map((r, i) => ({
    i, id: r.id, letter: letter(i), colour: tone(i), name: r.name,
    meta: '走路 ' + r.km + ' 公里 · 约 ' + hm(r.mins) + ' · 自己找 ' + r.stops.length + ' 棵树' + (r.paid.length ? ' · 含 ' + r.paid.length + ' 处收费' : ''),
    fit: r.fit,
  }))
}

/** 2026-12-14 业主:只有一条路线的城不需要地图选路线 —— 点城直接去这条路线的主题页(和「选择这条路线」同一个地址)。
 *  多条路线返回空串,照旧进城市地图。 */
function soloRouteUrl(c) {
  return c && c.routes.length === 1 && c.routes[0].topicId ? '/pages/topic/index/index?id=' + c.routes[0].topicId : ''
}

/** 选中路线的说明(原型 pick → .xd__hd / .xd__from / .xd__facts / .xd__stops)。 */
function routeDetail(c, i) {
  const r = c.routes[i]
  if (!r) return null
  const facts = [{ k: 'story', t: '故事约 ' + hm(r.story) + '，比走路长，可以坐下来听；中途可「今天先到这儿」，改天接着走' }]
  if (r.rest) facts.push({ k: 'rest', t: r.rest + ' 处可以歇脚、上洗手间、暖和一下' })
  if (c.best) facts.push({ k: 'best', t: '建议：' + c.best })
  if (r.paid.length) facts.push({ k: 'paid', t: '收费：' + r.paid.join('；'), paid: true })
  if (r.old) facts.push({ k: 'old', t: r.old + ' 处是往年信息，以现场为准' })
  if (r.cold) facts.push({ k: 'cold', t: r.cold })
  return {
    i, id: r.id, topicId: r.topicId, letter: letter(i), colour: tone(i), name: r.name,
    meta: '走路 ' + r.km + ' 公里 · 约 ' + hm(r.mins) + ' · 自己找 ' + r.stops.length + ' 棵树',
    from: '从 ' + r.from + ' 出发' + (r.how ? ' · ' + r.how : ''),
    facts,
    stops: r.stops.map((ti, k) => { const t = c.trees[ti], full = (((BOOK.cities[c.id] || { t: {} }).t || {})[t.id] || [])[0]; return { k: k + 1, name: (k === r.stops.length - 1 ? '终点 · ' : '') + (full || t.n), sub: String(t.addr || '').slice(0, 20) + (t.paid ? ' · 需购票' : '') } }),
  }
}

/** 图鉴(原型 xmBook):整城每棵树,拍过的亮;没拍的灰。 */
function book(c, col) {
  const b = (BOOK.cities[c.id] || { t: {} }).t, got = col || {}
  const cells = c.trees.map((t) => {
    const x = b[t.id] || [t.n, '', t.paid ? 1 : 0, 0], on = !!got[colKey(c, t)]
    return { id: t.id, name: x[0] || t.n, src: x[1] ? BOOK.img + x[1] + '.jpg' : '', got: on, state: on ? '已点亮' : (x[2] ? '需购票' : x[3] ? '小店' : '未点亮') }
  })
  return { title: c.name + ' · 圣诞树图鉴', sub: cells.filter((x) => x.got).length + ' / ' + c.trees.length + ' 棵已点亮', cells }
}

/* 坐标:路线数据内地是 GCJ-02(腾讯口径),地图层烘的是原型自己的 OSM 底图(WGS-84)→ 交给地图层前换回 WGS-84;港澳本就是 WGS-84。 */
const WGS_CITIES = { hk: 1, mo: 1 }
function gcjDelta(lng, lat) {
  const a = 6378245.0, ee = 0.00669342162296594323, x = lng - 105, y = lat - 35
  let dLat = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  dLat += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3 + (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3 + (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3
  let dLng = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  dLng += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3 + (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3 + (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3
  const r = lat / 180 * Math.PI, m = 1 - ee * Math.sin(r) * Math.sin(r), sm = Math.sqrt(m)
  return [dLng * 180 / (a / sm * Math.cos(r) * Math.PI), dLat * 180 / ((a * (1 - ee)) / (m * sm) * Math.PI)]
}
/** GCJ-02 → WGS-84(迭代反解,误差 < 1 m) */
function gcj2wgs(lng, lat) {
  let w = [lng, lat]
  for (let i = 0; i < 3; i++) { const d = gcjDelta(w[0], w[1]); w = [lng - d[0], lat - d[1]] }
  return [+w[0].toFixed(6), +w[1].toFixed(6)]
}
const toMap = (c, lng, lat) => (WGS_CITIES[c.id] ? [lng, lat] : gcj2wgs(lng, lat))

/** 起点字母钉在路线自己的起点上(原型 r.start);老数据没有 start 时退到折线第一个点 */
function startOf(c, r) { const s = r.start || r.line[0], p = toMap(c, s[0], s[1]); return { lng: p[0], lat: p[1] } }
/** 点到一棵树时报的一行(原型 toast:树的全名 + 全角空格 + 现场一句) */
function treeToast(c, t) { const x = ((BOOK.cities[c.id] || { t: {} }).t || {})[t.id] || []; return (x[0] || t.n) + (x[4] ? '　' + x[4] : '') }

/** 地图层(本地 lane 的 xm-mapslot)要的全部绑定:选中哪条、每条路线的折线与颜色、起点字母、每棵树(经纬度、名字、
 *  第几棵 / 压暗 / 已点亮 / 收费 / 小店)、3D 树图、以及面板盖住的下边距(px)。纯数据,不画图。 */
function mapSlot(c, sel, col, sheetPx, topPx) {
  const got = col || {}, s = sel >= 0 && c.routes[sel] ? sel : -1
  const shop = (BOOK.cities[c.id] || { t: {} }).t
  return {
    city: c.id, sel: s, tree3d: TREE3D,
    routes: c.routes.map((r, i) => ({ i, id: r.id, letter: letter(i), colour: tone(i), on: s < 0 || s === i,
      line: r.line.map(([lng, lat]) => toMap(c, lng, lat)), start: startOf(c, r), stops: r.stops.map((ti) => c.trees[ti].id) })),
    starts: c.routes.map((r, i) => { const q = startOf(c, r), p = [q.lng, q.lat]; return { i, letter: letter(i), colour: tone(i), on: s === i, lng: p[0], lat: p[1] } }),
    trees: c.trees.map((t, ti) => {
      const n = s >= 0 ? c.routes[s].stops.indexOf(ti) : -1, x = shop[t.id] || [], p = toMap(c, t.lng, t.lat)
      return { id: t.id, name: t.n.slice(0, 10), lng: p[0], lat: p[1], n: n >= 0 ? n + 1 : 0, dim: s >= 0 && n < 0,
        got: !!got[colKey(c, t)], paid: !!t.paid, shop: !!x[3], route: c.routes.findIndex((r) => r.stops.indexOf(ti) >= 0) }
    }),
    padding: { top: Math.max(24, Math.round(Number(topPx) || 0) + 24), right: 40, bottom: Math.max(40, Math.round(Number(sheetPx) || 0) + 24), left: 40 },
  }
}

const pt = (lng, lat) => ({ longitude: lng, latitude: lat })

/* 2026-12-14 包体:原生 <map> 时代的 polylines / markers / routeOfMarker 与 images/xmas-markers 标记图删除(城市页 12-07 起用烘图 xmas-map,无人引用)。 */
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

/** 续玩(原型 .xcity__resume):玩家页(xmas-play.js)记下的上一局。cityId 给了就只认这座城的(原型 run.city === city.id)。
 *  1.05 carol-taps A11:member 给了就只认这个账号记下的(换号后不显示上个账号的「继续」) */
function readResume(store, cityId, member) {
  try {
    const v = (store || wx).getStorageSync(RESUME_KEY)
    if (!v || typeof v !== 'object' || !v.topicId) return null
    if (member !== undefined && String(v.m || '') !== String(member || '')) return null
    for (const c of DATA.cities) {
      if (cityId && c.id !== cityId) continue
      const r = c.routes.find((x) => String(x.topicId) === String(v.topicId))
      if (r) return { topicId: String(v.topicId), regId: v.regId ? String(v.regId) : '', city: c.name, cityId: c.id, route: r.name, where: v.chapter || '', done: !!v.done }
    }
  } catch (e) { /* 读不到就当没有 */ }
  return null
}
/** 「不再提示」:清掉本机续玩记录(原型 XRUN.set(null));服务端进度不动。 */
function clearResume(store) { try { (store || wx).removeStorageSync(RESUME_KEY) } catch (e) { /* 清不掉下次再说 */ } }
/** 第 N 节(原型 C_NO) */
const chapterNo = (ci) => '第' + (NO[ci] || String(ci + 1)) + '节'

/** 本机存过的圣诞卡数量(玩家页写,城市列表只显示数)。 */
function cardCount(store) {
  try { const a = (store || wx).getStorageSync(CARDS_KEY); return Array.isArray(a) ? a.length : 0 } catch (e) { return 0 }
}

/* 业主 12-07:只上 2026 年确认的树。hidden 城(哈尔滨 / 青岛 / 天津 / 西安)留在 assets/…/xmas/data/trees.json,
   生成器不把它们写进客户端数据:选城页不展示、城市页不打开(旧分享链接进来 → 回选城页)。等某城补够树,在 trees.json
   去掉它的 "hidden" 重新生成即可,这里的名单只是兜住旧链接。 */
const HIDDEN_PAGE = { hrb: 1 }   // 2026-12-08 xmasroutes:青岛 / 天津 / 西安有了小红书确认的 2026 路线,放开
function cityHidden(c) { return !!(c && (c.hidden || (HIDDEN_PAGE[c.id] && !DATA.cities.some((x) => x.id === c.id)))) }
function isHiddenCity(id) { const c = DATA.cities.find((x) => x.id === id); return c ? !!c.hidden : !!HIDDEN_PAGE[id] }
function listedCities(collected) { return cityCards(collected).filter((c) => !isHiddenCity(c.id)) }

module.exports = { ROUTE_TONES, soloRouteUrl, treeToast, mapBinding, cities, city, cityCards, listedCities, cityHidden, isHiddenCity, cityHead, routeCards, routeDetail, book, mapSlot, gcj2wgs, readCol, clearResume, chapterNo, COL_KEY, TREE3D, routeNear, tapToleranceM, fitPoints, fitPadding, center, readResume, cardCount, hm, RESUME_KEY, CARDS_KEY, CATALOG_URL, applyCatalog, loadRemoteCatalog, credit: DATA.credit, cover: DATA.cover }
