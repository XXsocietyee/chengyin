'use strict'
/* 迷雾 Mist v2 · 玩法引擎(纯函数,不碰 wx / setData)。
 *
 * 逐值照业主批准的 HTML 原型 design/prototypes/mist/src/mist.js(2026-12-05):
 *   窄雾带 BAND_M=20 / 步长 STEP_M=6 / 贴街 WALK_R=15 / 捡拾 PICK_M=26 /
 *   雾里的光 GLOW_M=170、最多 MAX_GLOWS=5 / 圈 LOOP_MIN=2800 m²、LOOP_BACK=26 点、回到 14 m 内 /
 *   一条街走过九成算走完 / 片区四档 10·35·60·90(60 = 点亮)。
 * 原型里地图坐标就是「米」;这里先把经纬度投影成以 origin 为原点的本地米坐标(x 向东、y 向南,与画布同向),
 * 判定全部在米坐标里做,输出给页面时再换回经纬度。
 *
 * 平台差异(写进 PR 的判断):小程序没有街道几何。街道从页面已有的地点数据里取 ——
 * 地址里的路名把同一条街上的地点归成一组,沿这些点拟一条直线当作街,每 12 m 取一个样点(原型同)。
 * 样点不足 9 个(≈108 m)的街丢掉,与原型 `ids.length < 9` 同一条线。
 */

const i18n = require('../../utils/i18n')
require('../i18n/roamMist')
const tt = (k, p) => i18n.t('roamMist', k, p)
const K = 111320

const BAND_M = 20
const STEP_M = 6
const WALK_R = 15
const PICK_M = 26
const GLOW_M = 170
const MAX_GLOWS = 5
const LOOP_MIN = 2800
const LOOP_BACK = 26
const LOOP_CLOSE_M = 14
const DEAD_M = 14
const STILL_MS = 20000
const SAMPLE_M = 12
const MIN_SAMPLES = 9
const GC = 40
const STREET_DONE = 0.9
const COMBO_MS = 5000
const PROMPT_MS = 4200
const GUIDE_MAX = 6
const PATH_MAX = 12000
const LOOP_POLY_MAX = 96
/* 圈的存档预算按顶点数算(≈150 个满点的圈,整数米约 150 KB)。超了不按先后丢老圈(那会让圈里散掉的雾回来) */
const LOOP_PTS_MAX = 14400
const LOOP_MIN_PTS = 12
/* GDD §10:骑车以上的速度,雾照散,但不捡东西、向导不说话 */
const FAST_MPS = 7
/* 重放存档时贴街放宽 1 m:存档是整数米(±0.7 m),老路线抽稀过;不放宽,重开页面全城的街会比走的时候少零点几 */
const REPLAY_SLACK_M = 1
const FINDS_PER_DISTRICT = 16
const FIND_GAP_M = 70

const TIERS = [[10, '初见'], [35, '熟客'], [60, '点亮'], [90, '通透']]
const CATC = { 餐厅: '#FF9F0A', 咖啡: '#AC8E68', 烘焙: '#FF8FA3', 酒吧: '#BF5AF2', 书店: '#0A84FF', 小店: '#64D2FF', 地标: '#5E5CE6', 公园: '#30D158', 里弄: '#FF453A' } /* ds-ok 原型 CATC 逐值 */
const KIND = {
  店猫: ['#FF9F0A', '趴在收银台上，看了你一眼，又睡了。', '它认得常来的人。你还不算。'],
  门牌: ['#0A84FF', '蓝底白字，边角的漆掉了一块。', '这个号码在这条街上住了几十年。'],
  梧桐叶: ['#30D158', '巴掌大，叶柄还是绿的。', '这条街的树是一九二几年种下的。'],
  井盖: ['#8E8E93', '花纹被鞋底磨得发亮。', '上面的字是繁体的。'],
  邮筒: ['#2E9E5B', '投信口还开着，下午四点取信。', '很久没人往里投东西了。'],
  老窗: ['#AC8E68', '木框，铁插销，窗台上一盆葱。', '傍晚这扇窗会亮灯。'],
  单车: ['#64D2FF', '靠在墙上，车铃是坏的。', '车筐里有一袋没拿走的橘子。'],
} /* ds-ok 原型 KIND 逐值 */
const SIGN_C = '#5E5CE6' /* ds-ok 原型 SIGN_C */
const GOLD = '#FFD60A' /* ds-ok 原型 GOLD */
const RIDDLE_C = '#F5F5F7' /* ds-ok 原型谜邮票色 */

const SIGN_LINE = '从头走到尾了。这条路现在是你认得的路。'
const PROVINCES = ['河北', '山西', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
  '广东', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海', '台湾', '内蒙古', '广西', '西藏', '宁夏', '新疆']

/* ---------- 小工具 */
const lerp = (a, b, t) => a + (b - a) * t
const hyp = (x, y) => Math.sqrt(x * x + y * y)
const tagOf = (i) => (i18n.lang() === 'en' ? ['1', '2', '3'] : ['一', '二', '三'])[i]
/* 显示用文案:KIND / TIERS 的中文仍是规则与存档里的键,这里只换显示文字 */
const KIND_KEY = { 店猫: 'cat', 门牌: 'plate', 梧桐叶: 'leaf', 井盖: 'cover', 邮筒: 'post', 老窗: 'window', 单车: 'bike', 路牌: 'sign' }
const kindName = (kind) => (KIND_KEY[kind] ? tt('kn_' + KIND_KEY[kind]) : kind)
const kindLine = (kind, j) => (KIND_KEY[kind] ? tt('kl_' + KIND_KEY[kind] + '_' + j) : KIND[kind][j + 1])
const tierName = (t) => tt('tier' + t)
const riddleCopy = (i) => Object.assign({}, RIDDLE_COPY[i], { text: tt('rt_' + RIDDLE_COPY[i].k), hint: tt('rh_' + RIDDLE_COPY[i].k) })

function seeded(seed) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}
function hashStr(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

const GEO32 = '0123456789bcdefghjkmnpqrstuvwxyz'
function geohash(lat, lng, len) {
  let la0 = -90, la1 = 90, lo0 = -180, lo1 = 180, hash = '', bit = 0, ch = 0, even = true
  while (hash.length < len) {
    if (even) { const m = (lo0 + lo1) / 2; if (lng >= m) { ch = (ch << 1) | 1; lo0 = m } else { ch <<= 1; lo1 = m } }
    else { const m = (la0 + la1) / 2; if (lat >= m) { ch = (ch << 1) | 1; la0 = m } else { ch <<= 1; la1 = m } }
    even = !even
    if (++bit === 5) { hash += GEO32[ch]; bit = 0; ch = 0 }
  }
  return hash
}

function inPoly(p, poly) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
function polyArea(poly) {
  let a = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j].x * poly[i].y - poly[i].x * poly[j].y
  return Math.abs(a) / 2
}
const tierOf = (p) => { let t = -1; TIERS.forEach((row, i) => { if (p >= row[0]) t = i }); return t }

/** 地址 / 名字里的路名。「上海市徐汇区湖南路 105 号」→「湖南路」;「武康路 100 弄」→「武康路」。 */
function streetNameOf(place) {
  let s = String((place && place.address) || '').replace(/\s+/g, '')
  /* 先剥行政区前缀;前缀里出现「路街巷弄」说明它本身就是街名开头,不剥 */
  ;[/^[^路街巷弄]{2,8}?(?:省|自治区)/, /^[^路街巷弄]{1,7}?市/, /^[^路街巷弄]{1,7}?(?:区|县)/].forEach((re) => { s = s.replace(re, '') })
  const m = s.match(/^([\u4e00-\u9fa5]{1,10}?(?:大道|大街|[东南西北中]?路|街|胡同|巷|弄))/)
  if (m) return m[1]
  const n = String((place && place.name) || '').replace(/\s+/g, '')
  return /^[\u4e00-\u9fa5]{1,10}(?:大道|大街|路|街|胡同|巷|弄)$/.test(n) ? n : ''
}
function provinceIn(name) {
  for (let i = 0; i < PROVINCES.length; i += 1) if (String(name).indexOf(PROVINCES[i]) >= 0) return PROVINCES[i]
  return ''
}

/* ---------- 贴纸:原型 stickerSVG 逐值(48 视窗、外白圈 23、色盘 20.5、线宽 2.3) */
const GLY = {
  店猫: '<circle cx="24" cy="27" r="11"/><path d="M14 20l-1-9 8 5M34 20l1-9-8 5"/><circle cx="20" cy="26" r="1.6" fill="currentColor"/><circle cx="28" cy="26" r="1.6" fill="currentColor"/><path d="M22 31q2 2 4 0"/>',
  门牌: '<rect x="9" y="14" width="30" height="20" rx="4"/><path d="M17 21v7M22 21h6l-4 7M31 21v7"/>',
  梧桐叶: '<path d="M24 40V24M24 24c-9 1-14-4-14-11 5 0 8 2 10 5 0-5 2-8 4-10 2 2 4 5 4 10 2-3 5-5 10-5 0 7-5 12-14 11z"/>',
  井盖: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="8"/><path d="M24 9v6M24 33v6M9 24h6M33 24h6"/>',
  邮筒: '<rect x="14" y="9" width="20" height="26" rx="6"/><path d="M19 17h10M24 35v6M18 41h12"/>',
  路牌: '<rect x="8" y="11" width="32" height="14" rx="3"/><path d="M24 25v16M15 18h18"/>',
  老窗: '<rect x="12" y="9" width="24" height="30" rx="3"/><path d="M24 9v30M12 24h24"/>',
  单车: '<circle cx="14" cy="30" r="7"/><circle cx="34" cy="30" r="7"/><path d="M14 30l7-13h9l4 13M21 17l5 13M19 17h4M30 17l2-4h3"/>',
  信: '<path d="M24 8l4 11 11 1-9 7 3 12-9-7-9 7 3-12-9-7 11-1z"/>',
  灯: '<path d="M18 13h12M19 13c-5 4-5 16 0 21h10c5-5 5-17 0-21M24 8v5M22 34v5h4v-5"/>',
  店: '<path d="M24 41s-12-10-12-20a12 12 0 0 1 24 0c0 10-12 20-12 20z"/><circle cx="24" cy="21" r="4.500"/>',
  谜: '<path d="M17 19a7 7 0 1 1 10 6c-2 1-3 3-3 5M24 37h.01"/>',
  圈: '<path d="M12 30c-3-9 4-18 13-18s15 8 11 16-13 9-18 6"/><path d="M14 36l-2-6 6-1"/>',
}
function ink(c) {
  const n = parseInt(String(c).slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255 > 0.62 ? '#000' : '#fff'
}
function rgb(c) { const n = parseInt(String(c).slice(1), 16); return (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function asciiBase64(text) {
  let out = ''
  for (let i = 0; i < text.length; i += 3) {
    const a = text.charCodeAt(i), b = text.charCodeAt(i + 1), c = text.charCodeAt(i + 2)
    const n = (a << 16) | ((b || 0) << 8) | (c || 0)
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < text.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < text.length ? B64[n & 63] : '=')
  }
  return out
}
const GLY_KEY = { 店猫: 'cat', 门牌: 'plate', 梧桐叶: 'leaf', 井盖: 'cover', 邮筒: 'post', 路牌: 'sign', 老窗: 'window', 单车: 'bike', 信: 'letter', 灯: 'lamp', 店: 'place', 谜: 'riddle', 圈: 'loop' }
const stickerCache = {}
/** 原型 stickerSVG → SVG data URI(只含 ASCII,<image> 直接吃)。 */
function stickerUri(kind, col) {
  const key = (GLY_KEY[kind] || 'place') + col
  if (stickerCache[key]) return stickerCache[key]
  const fg = ink(col)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="23" fill="#F5F5F7"/>' /* ds-ok 原型 stickerSVG 白边 */
    + '<circle cx="24" cy="24" r="20.500" fill="' + col + '"/><g fill="none" stroke="' + fg + '" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round" color="' + fg + '">'
    + (GLY[kind] || GLY['店']) + '</g></svg>'
  stickerCache[key] = 'data:image/svg+xml;base64,' + asciiBase64(svg)
  return stickerCache[key]
}
const LINE_ICON = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 1-1 1.700M12 17h.01"/>',
  bulb: '<path d="M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.300 1 2.100h5c0-.8.4-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
}
const lineCache = {}
/** 原型 sf() 线性图标(help / bulb)→ SVG data URI;色值由调用方给,画在深色卡上。 */
function lineIconUri(name, color) {
  const key = name + color
  if (!lineCache[key]) {
    lineCache[key] = 'data:image/svg+xml;base64,' + asciiBase64('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color
      + '" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">' + (LINE_ICON[name] || '') + '</svg>')
  }
  return lineCache[key]
}
let catCache = ''
/** 向导猫的脸(原型 CAT 逐值)。 */
function catUri() {
  if (!catCache) {
    catCache = 'data:image/svg+xml;base64,' + asciiBase64('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="#2C2C2E"/>' /* ds-ok 原型 CAT 底 */
      + '<path d="M12 30V14l8 6h8l8-6v16a12 12 0 0 1-24 0z" fill="#F5F5F7"/><circle cx="19" cy="28" r="2" fill="#1C1C1E"/><circle cx="29" cy="28" r="2" fill="#1C1C1E"/>' /* ds-ok 原型 CAT 脸 */
      + '<path d="M22 33q2 2 4 0" stroke="#1C1C1E" stroke-width="1.600" fill="none" stroke-linecap="round"/></svg>') /* ds-ok 原型 CAT 嘴 */
  }
  return catCache
}
function colOf(f) {
  if (!f) return RIDDLE_C
  if (f.t === '店') return CATC[f.cat] || '#8E8E93' /* ds-ok 原型默认灰 */
  if (f.t === '信') return '#BF5AF2' /* ds-ok 原型信色 */
  if (f.t === '灯') return GOLD
  if (f.t === '路') return SIGN_C
  if (f.t === '谜') return RIDDLE_C
  return (KIND[f.kind] || ['#8E8E93'])[0] /* ds-ok 原型默认灰 */
}
function labelOf(f) {
  return f.t === '店' ? tt('lbStamp') : f.t === '信' ? tt('lbLetter') : f.t === '灯' ? tt('lbLamp') : f.t === '路' ? tt('lbSign') : kindName(f.kind)
}

/* ---------- 早上的信:三个谜,文案逐字照原型 makeRiddles */
const RIDDLE_COPY = [
  { k: 'name', text: '有条路，名字里藏着一个省。把它从头走到尾。', hint: '就在你脚下这一片。地图上找找「湖」字。' },
  { k: 'loop', text: '绕着藏书最多的那栋楼走一整圈。', hint: '圈要闭合：绕回到你走过的路上，圈住的雾会一下子散开。' },
  { k: 'dead', text: '找一条没有出口的弄堂，走到底。', hint: '地图上细细的虚线，往往走不通。' },
]

/* 存档 v2:路线与圈存成「以 o 为原点的整数米」([x, y]),一趟与一趟之间插 null 断开。
 * v1(经纬度,每点约 22 字节)只在本 PR 的灰度里出现过,不迁移,读到就重来;
 * 经纬度存法 1.2 万个路线点 + 200 个圈就逼近微信单 key 1 MB,写失败是静默的。整数米每点约 10 字节。 */
const STATE_V = 2
function emptyState() {
  return { v: STATE_V, o: null, path: [], loops: [], streets: {}, done: {}, found: {}, spots: {}, finds: {}, got: {}, pocket: [], stamps: [], loopsN: 0,
    riddles: RIDDLE_COPY.map((r) => ({ k: r.k, done: false, hinted: false })), tierSeen: {}, mistCells: {} }
}

function normalizeState(raw) {
  const base = emptyState()
  if (!raw || typeof raw !== 'object' || raw.v !== STATE_V) return base
  const out = Object.assign(base, raw)
  ;['path', 'loops', 'pocket', 'stamps'].forEach((k) => { if (!Array.isArray(out[k])) out[k] = [] })
  ;['streets', 'done', 'found', 'spots', 'finds', 'got', 'tierSeen', 'mistCells'].forEach((k) => { if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {} })
  if (!Array.isArray(out.riddles) || out.riddles.length !== 3) out.riddles = base.riddles
  out.loopsN = Number(out.loopsN) || 0
  return out
}

/**
 * @param {Object} [opts] state(本机存档) / now(时钟,可注入)
 */
function createGame(opts) {
  const o = opts || {}
  const now = typeof o.now === 'function' ? o.now : Date.now
  const S = normalizeState(o.state)
  let SAMP = [], SGRID = {}, STREETS = {}, DTOT = {}, DW = {}, DNAME = {}, DEADENDS = [], FINDS = [], W = 0
  let rev = 0, doneDotsCache = null
  const touch = () => { rev += 1 }
  const walk = { on: false, track: [], cum: [0], tgrid: {}, loopFrom: 0, walkLoops: [], walkFinds: [], walkStreets: [], pctBefore: 0, combo: 0, comboT: 0, guideN: 0, lastPt: null, curSt: null, movedAt: 0, stillFired: false, gap: false, fast: false }

  /* 本地米坐标 */
  function origin(lat, lng) { if (!S.o) S.o = [Number(lat), Number(lng)] }
  function xy(lat, lng) {
    const ol = S.o[0], og = S.o[1]
    return { x: (lng - og) * K * Math.cos(ol * Math.PI / 180), y: (ol - lat) * K }
  }
  function ll(x, y) {
    const ol = S.o[0], og = S.o[1]
    return { lat: ol - y / K, lng: og + x / (K * Math.cos(ol * Math.PI / 180)) }
  }

  /* ---------- 街:地址归组 → 拟一条直线 → 每 12 m 一个样点 */
  function addPlaces(places) {
    let changed = false
    ;(Array.isArray(places) ? places : []).forEach((p) => {
      if (!p || p.demo) return
      const lat = Number(p.lat), lng = Number(p.lng)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      const name = streetNameOf(p)
      if (!name) return
      const key = lat.toFixed(5) + ',' + lng.toFixed(5)
      const row = S.streets[name] || (S.streets[name] = [])
      if (row.length >= 40 || row.some((q) => q[0].toFixed(5) + ',' + q[1].toFixed(5) === key)) return
      row.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))])
      changed = true
    })
    return changed
  }
  function lineOf(pts) {
    /* 离群点(地址填错的那种)先剔:离中位点 800 m 以外不要 */
    const xs = pts.map((p) => p.x).sort((a, b) => a - b), ys = pts.map((p) => p.y).sort((a, b) => a - b)
    const mx = xs[xs.length >> 1], my = ys[ys.length >> 1]
    const P = pts.filter((p) => hyp(p.x - mx, p.y - my) <= 800)
    if (P.length < 2) return null
    let cx = 0, cy = 0
    P.forEach((p) => { cx += p.x; cy += p.y })
    cx /= P.length; cy /= P.length
    let sxx = 0, syy = 0, sxy = 0
    P.forEach((p) => { const dx = p.x - cx, dy = p.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy })
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang)
    let t0 = Infinity, t1 = -Infinity
    P.forEach((p) => { const t = (p.x - cx) * ux + (p.y - cy) * uy; if (t < t0) t0 = t; if (t > t1) t1 = t })
    return { a: { x: cx + ux * t0, y: cy + uy * t0 }, b: { x: cx + ux * t1, y: cy + uy * t1 } }
  }
  function districtKey(x, y) { const p = ll(x, y); return geohash(p.lat, p.lng, 6) }

  function rebuild() {
    SAMP = []; SGRID = {}; STREETS = {}; DTOT = {}; DW = {}; DNAME = {}; DEADENDS = []; W = 0
    if (!S.o) return
    Object.keys(S.streets).forEach((name) => {
      const line = lineOf(S.streets[name].map((q) => xy(q[0], q[1])))
      if (!line) return
      const L = hyp(line.b.x - line.a.x, line.b.y - line.a.y), n = Math.max(1, Math.round(L / SAMPLE_M))
      if (n < MIN_SAMPLES) return
      const st = { name, ids: [], w: 0, done: !!S.done[name], a: line.a, b: line.b }
      for (let k = 0; k < n; k += 1) {
        const x = lerp(line.a.x, line.b.x, (k + 0.5) / n), y = lerp(line.a.y, line.b.y, (k + 0.5) / n)
        const id = SAMP.length, d = districtKey(x, y)
        SAMP.push({ x, y, st: name, d, w: false })
        const key = Math.floor(x / GC) + ',' + Math.floor(y / GC)
        ;(SGRID[key] || (SGRID[key] = [])).push(id)
        st.ids.push(id)
        DTOT[d] = (DTOT[d] || 0) + 1
      }
      STREETS[name] = st
    })
    /* 片区以最长那条街命名(原型 DIST 是写死的六个片区,真城市只能现算) */
    const best = {}
    Object.keys(STREETS).forEach((name) => {
      const cnt = {}
      STREETS[name].ids.forEach((id) => { const d = SAMP[id].d; cnt[d] = (cnt[d] || 0) + 1 })
      Object.keys(cnt).forEach((d) => { if (!best[d] || cnt[d] > best[d][1]) best[d] = [name, cnt[d]] })
    })
    Object.keys(best).forEach((d) => { DNAME[d] = best[d][0] })
    /* 走不通的街头:端点 30 m 内没有别的街(原型 DEADENDS = 只有一个邻点的路口) */
    Object.keys(STREETS).forEach((name) => {
      const st = STREETS[name]
      ;[st.a, st.b].forEach((e) => {
        let open = false
        near(e.x, e.y, 1, (s) => { if (!open && s.st !== name && hyp(s.x - e.x, s.y - e.y) <= 30) open = true })
        if (!open) DEADENDS.push({ x: e.x, y: e.y, st: name })
      })
    })
    /* 走过的路重放一遍:样点标记、走完的街静默补上。存档里老的那半路线隔点抽稀过(点距会到 12、24、48 m),
       逐段按 STEP_M 补回中间点,否则抽稀后重放会漏样点、全城的街反而往回掉;一趟与一趟之间(null)不连。 */
    let prev = null
    S.path.forEach((q) => {
      if (!q) { prev = null; return }
      const n = prev ? Math.max(1, Math.ceil(hyp(q[0] - prev[0], q[1] - prev[1]) / STEP_M)) : 1
      for (let k = 1; k <= n; k += 1) {
        const x = prev ? lerp(prev[0], q[0], k / n) : q[0], y = prev ? lerp(prev[1], q[1], k / n) : q[1]
        markWalk(x, y, REPLAY_SLACK_M).forEach((st) => keep(signOf(st)))
      }
      prev = q
    })
    doneDotsCache = null
    Object.keys(DTOT).forEach((d) => { if (S.tierSeen[d] == null) S.tierSeen[d] = tierOf(distPct(d)) })
    buildFinds()
  }
  function near(x, y, r, fn) {
    const gx = Math.floor(x / GC), gy = Math.floor(y / GC)
    for (let ix = gx - r; ix <= gx + r; ix += 1) for (let iy = gy - r; iy <= gy + r; iy += 1) {
      const L = SGRID[ix + ',' + iy]
      if (L) for (let i = 0; i < L.length; i += 1) fn(SAMP[L[i]], L[i])
    }
  }
  function markWalk(x, y, slack) {
    const done = []
    const R = WALK_R + (slack || 0)
    near(x, y, 1, (s) => {
      if (s.w || hyp(s.x - x, s.y - y) > R) return
      s.w = true; W += 1; DW[s.d] = (DW[s.d] || 0) + 1
      const st = STREETS[s.st]
      if (st) {
        st.w += 1
        if (!st.done && st.w / st.ids.length >= STREET_DONE) { st.done = true; S.done[st.name] = 1; doneDotsCache = null; done.push(st) }
      }
    })
    return done
  }
  function nearestStreet(x, y, maxM) {
    let best = null, bd = maxM || 60
    near(x, y, Math.ceil(bd / GC), (s) => { const d = hyp(s.x - x, s.y - y); if (d < bd) { bd = d; best = s.st } })
    return best
  }
  function distPct(d) { return (DW[d] || 0) / Math.max(1, DTOT[d] || 0) * 100 }
  function cityPct() { return SAMP.length ? W / SAMP.length * 100 : 0 }
  function stPct(st) { return Math.min(100, Math.round(st.w / st.ids.length / STREET_DONE * 100)) }
  function signOf(st) { return { id: 'st:' + st.name, t: '路', kind: '路牌', name: st.name, line: tt('signLine'), street: st.name } }

  /* ---------- 东西:每个片区(geohash6)一次性生成、存下,之后不再变 */
  function buildFinds() {
    const kinds = Object.keys(KIND)
    const byD = {}
    SAMP.forEach((s, i) => { (byD[s.d] || (byD[s.d] = [])).push(i) })
    Object.keys(byD).forEach((d) => {
      if (S.finds[d] || byD[d].length < MIN_SAMPLES) return
      const rnd = seeded(hashStr('mist:' + d)), ids = byD[d], made = []
      const cap = Math.min(FINDS_PER_DISTRICT, Math.ceil(ids.length / 10))
      for (let i = 0, n = 0; i < 600 && n < cap; i += 1) {
        const s = SAMP[ids[Math.floor(rnd() * ids.length)]]
        const x = s.x + (rnd() - 0.5) * 14, y = s.y + (rnd() - 0.5) * 14
        if (made.some((f) => hyp(f.x - x, f.y - y) < FIND_GAP_M)) continue
        const kind = kinds[n % kinds.length], p = ll(x, y)
        made.push({ x, y, row: { id: 'o:' + d + ':' + n, kind, street: s.st,
          name: kind === '门牌' ? tt('plateName', { st: s.st, n: 20 + Math.floor(rnd() * 380) }) : tt('findName', { st: s.st, kind: kindName(kind) }),
          line: kindLine(kind, (n >> 3) % 2), lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) } })
        n += 1
      }
      S.finds[d] = made.map((m) => m.row)
    })
    FINDS = []
    Object.keys(S.finds).forEach((d) => (S.finds[d] || []).forEach((r) => {
      const p = xy(r.lat, r.lng)
      FINDS.push({ id: r.id, t: '物', kind: r.kind, name: r.name, line: r.line, street: r.street, lat: r.lat, lng: r.lng, x: p.x, y: p.y })
    }))
  }

  /* ---------- 谜 */
  function riddles() {
    return S.riddles.map((r, i) => Object.assign({}, riddleCopy(i), r, { tag: tagOf(i), done: shown(r) }))
  }
  function setLoopTarget(places, me) {
    const r = S.riddles[1]
    if (r.done || r.at) return
    const list = (Array.isArray(places) ? places : []).filter((p) => p && !p.demo && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
    if (!list.length) return
    const lib = list.find((p) => /图书馆/.test(p.name || '')) || list.find((p) => /书店|书局|书房|书屋/.test(p.name || ''))
    let pick = lib
    if (!pick) {
      const c = me || { lat: Number(list[0].lat), lng: Number(list[0].lng) }
      pick = list.slice().sort((a, b) => hyp(a.lat - c.lat, a.lng - c.lng) - hyp(b.lat - c.lat, b.lng - c.lng))[0]
    }
    r.at = [Number(pick.lat), Number(pick.lng)]
    r.answer = pick.name || ''
  }
  function solve(i, line, delay, events) {
    const r = S.riddles[i]
    if (!r || r.done) return
    r.done = true
    /* 原型在 setTimeout 里才划掉这条:读数卡上的 n/3 与「还有 N 个谜」等印章落下时再变 */
    if (delay) r.showAt = now() + delay
    touch()
    S.stamps.push({ t: '谜', name: tt('riddleN', { tag: tagOf(i) }), day: dayKey() })
    const title = line || tt('correct')
    events.push({ k: 'riddle', i, tag: tagOf(i), text: riddleCopy(i).text, line: title, delay: delay || 0 })
    say({ ic: 'cat', title, sub: tt('crossOff'), pri: 3 }, events, delay)
  }
  function dayKey() { const d = new Date(now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() }

  /* ---------- 提示:一次一条,按优先级;向导一趟最多说 6 句(有优先级的不算) */
  function say(m, events, delay) {
    if (m.ic === 'cat') { if (walk.fast && !m.pri) return; if (walk.guideN >= GUIDE_MAX && !m.pri) return; walk.guideN += 1 }
    events.push({ k: 'say', m: Object.assign({ ms: PROMPT_MS, pri: 0 }, m), delay: delay || 0 })
  }

  /* ---------- 收集 */
  function keep(f) {
    if (!f || f.t === '灯') return
    const key = f.t + ':' + f.name
    const prev = S.got[key]
    S.got[key] = { t: f.t, kind: f.kind, name: f.name, line: f.line || '', street: f.street || '', n: ((prev && prev.n) || 0) + 1 }
    touch()
  }

  /* ---------- 走 */
  function startWalk(lat, lng) {
    origin(lat, lng)
    const p = xy(lat, lng)
    Object.assign(walk, { on: true, track: [], cum: [0], tgrid: {}, loopFrom: 0, loopCool: 0, walkLoops: [], walkFinds: [], walkStreets: [], pctBefore: cityPct(), combo: 0, comboT: 0, guideN: 0, lastPt: p, curSt: null, movedAt: now(), stillFired: false, gap: false, fast: false })
    trackPush(p.x, p.y)
    if (S.path.length && S.path[S.path.length - 1] !== null) S.path.push(null) /* 新的一趟:和上一趟断开 */
    touch()
    const ev = []
    say({ ic: 'cat', title: tt('startTitle'), sub: tt('startSub'), ms: 5000 }, ev)
    return ev
  }
  function pushPath(x, y) {
    S.path.push([Math.round(x), Math.round(y)])
    if (S.path.length > PATH_MAX) {
      /* 老的一半隔点抽稀;一趟的头尾与断点(null)留着。雾按折线画、重放按 STEP_M 补点,抽稀不会把雾带切断 */
      const half = S.path.length >> 1, P = S.path
      S.path = P.slice(0, half).filter((q, i) => !q || i % 2 === 0 || !P[i - 1] || !P[i + 1]).concat(P.slice(half))
    }
  }
  /* 本趟轨迹:网格索引 + 叉积前缀和。原型每走一步都从头扫一遍轨迹、对每个候选点切片算面积(走得越久越慢,
     长走一步要几十到几百毫秒);这里候选点直接从 14 m 网格里取、面积 O(1),判定次序与原型逐条相同。 */
  function trackPush(x, y) {
    const T = walk.track, n = T.length
    if (n) { const q = T[n - 1]; walk.cum.push(walk.cum[n - 1] + q.x * y - x * q.y) }
    T.push({ x, y })
    const key = Math.floor(x / LOOP_CLOSE_M) + ',' + Math.floor(y / LOOP_CLOSE_M)
    ;(walk.tgrid[key] || (walk.tgrid[key] = [])).push(n)
  }
  function trackArea(i, n) {
    const T = walk.track, a = T[i], b = T[n]
    return Math.abs(walk.cum[n] - walk.cum[i] + b.x * a.y - a.x * b.y) / 2
  }
  /** 暂停后(或别的原因)位置断开:下一次定位只落点,不把中间连成一条直线(否则坐一段地铁回来,中间整条街都算走过)。 */
  function breakPath() { if (walk.on) walk.gap = true }
  /** 一次定位。返回本次产生的反馈事件(按原型的先后顺序)。 */
  function walkTo(lat, lng, ctx) {
    const events = []
    if (!walk.on) return events
    const c = ctx || {}
    origin(lat, lng)
    walk.fast = !!c.fast
    const p = xy(lat, lng)
    if (walk.gap) {
      /* 断开后的第一个点:只落点。圈也从这里重新算(原型 teleport 同样把 loopFrom 挪到当前) */
      walk.gap = false
      walk.lastPt = p
      if (S.path.length && S.path[S.path.length - 1] !== null) S.path.push(null)
      walk.loopFrom = walk.track.length
      trackPush(p.x, p.y)
      touch()
      onMove(p, events)
      return events
    }
    const L = walk.lastPt || p
    const d = hyp(p.x - L.x, p.y - L.y)
    if (d >= STEP_M) {
      const n = Math.ceil(d / STEP_M)
      for (let k = 1; k <= n; k += 1) {
        const x = lerp(L.x, p.x, k / n), y = lerp(L.y, p.y, k / n)
        trackPush(x, y)
        pushPath(x, y)
        if (typeof c.known === 'function') { const q = ll(x, y), g = geohash(q.lat, q.lng, 7); if (!c.known(g)) S.mistCells[g] = 1 }
        markWalk(x, y).forEach((st) => streetDone(st, events, { x, y }))
        checkLoop(events, c)
      }
      touch()
      walk.lastPt = p
      walk.movedAt = now(); walk.stillFired = false
      onProgress(p, events)
    }
    onMove(p, events)
    return events
  }
  function streetDone(st, events, at) {
    touch()
    const s = signOf(st)
    walk.walkStreets.push(st.name)
    S.pocket.push(s); walk.walkFinds.push(s)
    events.push({ k: 'street', name: st.name, sign: s, ids: st.ids.slice(), from: at || walk.lastPt })
    const prov = provinceIn(st.name)
    if (prov && !S.riddles[0].done) {
      S.riddles[0].answer = st.name
      solve(0, tt('provLine', { prov: st.name === '湖南路' ? '湖南' : prov }), 1900, events)
    }
  }
  function onProgress(p, events) {
    const d = districtKey(p.x, p.y)
    if (!DTOT[d]) return
    const t = tierOf(distPct(d)), seen = S.tierSeen[d] == null ? -1 : S.tierSeen[d]
    if (t <= seen) return
    S.tierSeen[d] = t
    touch()
    const name = DNAME[d] || tt('thisArea'), tname = tierName(t)
    if (t >= 1) S.stamps.push({ t: '片区', name: name + ' · ' + tname, day: dayKey() })
    events.push({ k: 'tier', d, t, name, tier: tname })
    say({ icon: 'place', title: name + ' · ' + tname, sub: t === 2 ? tt('tierLit') : t === 1 ? tt('tierStamp') : tt('tierPct', { pct: Math.round(distPct(d)) }), pri: 2 }, events)
  }
  /* 圈:路线回到自己身上、圈住真有面积的一块 → 圈里的雾散开,里面的东西露出来 */
  function checkLoop(events, c) {
    const T = walk.track, n = T.length - 1, p = T[n]
    if (n - walk.loopFrom < LOOP_BACK + 6) return
    /* 复核加的护栏:刚圈完一块,再走 LOOP_BACK 步(约 80–150 m)才看下一个圈。
       原型的去重只认「面积差三成以内且包住旧圈中心」;沿着本趟走过的路再走一遍(蛇形重走、绕两圈不同的块)时,
       每走一步都会圈出一个面积不同的大多边形 —— 实测 70 km 的重走一步一个圈、连震带拉镜头,一趟两千多个圈。
       正常绕一个街块不受影响(那时后面几步都被去重挡住)。 */
    if (n < walk.loopCool) return
    /* 与原型的倒序扫描逐条等价:从 n-LOOP_BACK 往回,14 m 内的点算一次尝试(最多 8 次);
       面积不够或与本趟已有的圈重复 → 原型 `i -= 10` 后循环再 `i--`,即下一个只看 ≤ i-11 的点 */
    const gx = Math.floor(p.x / LOOP_CLOSE_M), gy = Math.floor(p.y / LOOP_CLOSE_M), cand = []
    for (let ix = gx - 1; ix <= gx + 1; ix += 1) for (let iy = gy - 1; iy <= gy + 1; iy += 1) {
      const B = walk.tgrid[ix + ',' + iy]
      if (B) for (let k = 0; k < B.length; k += 1) { const i = B[k]; if (i >= walk.loopFrom && i <= n - LOOP_BACK) cand.push(i) }
    }
    if (!cand.length) return
    cand.sort((a, b) => b - a)
    let tries = 0, limit = n - LOOP_BACK
    for (let k = 0; k < cand.length && tries < 8; k += 1) {
      const i = cand[k]
      if (i > limit) continue
      const q = T[i]
      if (Math.abs(q.x - p.x) > LOOP_CLOSE_M || Math.abs(q.y - p.y) > LOOP_CLOSE_M || hyp(q.x - p.x, q.y - p.y) > LOOP_CLOSE_M) continue
      tries += 1
      const area = trackArea(i, n)
      if (area < LOOP_MIN) { limit = i - 11; continue } /* 沿街折返:继续往前找 */
      /* 去重:原型的「面积差三成以内、包住旧圈中心」;复核再加一条 —— 绕同一块第二圈时,多边形是两圈叠在一起,
         面积算出来是两倍,原型认不出来(绕两圈原型记 6 个圈)。面积在旧圈 0.7–2.3 倍、新多边形的中心落在旧圈里,也算同一块
         (两圈叠在一起的多边形按奇偶规则算,旧圈中心反而在「外面」,所以只看新中心) */
      let dup = false
      if (walk.walkLoops.some((Lp) => area > Lp.area * 0.7 && area < Lp.area * 2.3)) {
        const poly = T.slice(i, n + 1)
        let cx = 0, cy = 0
        poly.forEach((q) => { cx += q.x; cy += q.y })
        const me = { x: cx / poly.length, y: cy / poly.length }
        dup = walk.walkLoops.some((Lp) => (Math.abs(Lp.area - area) < Lp.area * 0.3 && inPoly({ x: Lp.cx, y: Lp.cy }, poly))
          || (area > Lp.area * 0.7 && area < Lp.area * 2.3 && inPoly(me, Lp.poly)))
      }
      if (dup) { limit = i - 11; continue }
      walk.loopCool = n + LOOP_BACK
      closeLoop(T.slice(i, n + 1), events, c)
      return
    }
  }
  function closeLoop(poly, events, c) {
    S.loopsN += 1
    touch()
    const area = polyArea(poly)
    let cx = 0, cy = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
    poly.forEach((q) => { cx += q.x; cy += q.y; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y) })
    cx /= poly.length; cy /= poly.length
    const inside = FINDS.filter((f) => !S.found[f.id] && !S.spots[f.id] && inPoly(f, poly))
    inside.forEach((f) => { S.spots[f.id] = 1 })
    const places = ((c && c.places) || []).filter((pl) => { const q = xy(pl.lat, pl.lng); return inPoly(q, poly) })
    walk.walkLoops.push({ poly, area, cx, cy })
    const stride = Math.max(1, Math.ceil(poly.length / LOOP_POLY_MAX))
    const keepPoly = poly.filter((_, i) => i % stride === 0).map((q) => [Math.round(q.x), Math.round(q.y)])
    S.loops.push({ p: keepPoly, a: Math.round(area) })
    trimLoops()
    const cll = ll(cx, cy), sw = ll(x0, y1), ne = ll(x1, y0)
    events.push({ k: 'loop', area, center: cll, sw, ne, poly: keepPoly, finds: inside.map(pub), places: places.map((pl) => pl.id), spanM: Math.max(x1 - x0, y1 - y0) })
    /* 原型 closeLoop 里 punchPoly 晚 420 ms;这里圈立刻进存档,雾下一帧就画上,涌进去的光同时在播 */
    say({ icon: 'loop', title: tt('loopTitle'), sub: inside.length ? tt('loopFinds', { count: inside.length }) : tt('loopClear'), pri: 2 }, events)
    const r = S.riddles[1]
    if (!r.done && r.at) { const q = xy(r.at[0], r.at[1]); if (inPoly(q, poly)) solve(1, tt('loopSolved'), 1700, events) }
  }
  function loopPts() { let n = 0; S.loops.forEach((L) => { n += L.p.length }); return n }
  function trimLoops() {
    if (loopPts() <= LOOP_PTS_MAX) return
    /* 一次收到预算的八成:老的那一半隔点抽稀(最少留 LOOP_MIN_PTS 个点),还不够才丢面积最小的 */
    const goal = LOOP_PTS_MAX * 0.8
    for (let pass = 0; pass < 4 && loopPts() > goal; pass += 1) {
      S.loops.slice(0, S.loops.length >> 1 || 1).forEach((L) => { if (L.p.length >= LOOP_MIN_PTS * 2) L.p = L.p.filter((_, i) => i % 2 === 0) })
    }
    while (loopPts() > goal && S.loops.length > 1) {
      let k = 0
      S.loops.forEach((L, i) => { if ((L.a || 0) < (S.loops[k].a || 0)) k = i })
      S.loops.splice(k, 1)
    }
  }
  function onMove(p, events) {
    for (let i = 0; i < FINDS.length && !walk.fast; i += 1) {
      const f = FINDS[i]
      if (S.found[f.id]) continue
      if (hyp(f.x - p.x, f.y - p.y) <= PICK_M) pick(f, events)
    }
    if (!S.riddles[2].done) {
      for (let i = 0; i < DEADENDS.length; i += 1) {
        const e = DEADENDS[i]
        if (Math.abs(e.x - p.x) < DEAD_M && hyp(e.x - p.x, e.y - p.y) < DEAD_M) { S.riddles[2].answer = ''; solve(2, tt('deadSolved'), 0, events); break }
      }
    }
    let best = null, bd = 22
    near(p.x, p.y, 1, (s) => { if (!s.st || !STREETS[s.st]) return; const d = hyp(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; best = s.st } })
    if (best !== walk.curSt) { walk.curSt = best; events.push({ k: 'street-focus', name: best }) }
  }
  function pick(f, events) {
    S.found[f.id] = 1
    touch()
    const item = pub(f)
    S.pocket.push(item); walk.walkFinds.push(item)
    const t = now()
    walk.combo = t - walk.comboT < COMBO_MS ? walk.combo + 1 : 1
    walk.comboT = t
    events.push({ k: 'pick', find: item, combo: walk.combo })
    if (walk.walkFinds.length === 1) say({ ic: 'cat', title: tt('pickTitle'), sub: tt('pickSub') }, events)
  }
  function pub(f) { return { id: f.id, t: f.t, kind: f.kind, name: f.name, line: f.line, street: f.street, lat: f.lat, lng: f.lng } }

  /** 停下 20 秒(GDD §6.3)且口袋里有东西 → 页面打开口袋;每次停下只触发一次。 */
  function stillDue() {
    if (!walk.on || walk.stillFired || !S.pocket.length) return false
    if (now() - walk.movedAt < STILL_MS) return false
    walk.stillFired = true
    return true
  }

  function openPocket() {
    if (S.pocket.length) return { ok: true, events: [] }
    const ev = []
    say({ ic: 'cat', title: tt('emptyTitle'), sub: tt('emptySub'), pri: 1 }, ev)
    return { ok: false, events: ev }
  }
  function keepPocket() { S.pocket.forEach(keep); S.pocket = []; touch() }
  function hint(i) { const r = S.riddles[i]; if (r && !r.done) { r.hinted = true; touch() } }
  /** 谜已解但印章还没落下(原型 setTimeout 里才划掉)时,显示上仍算没解。 */
  function shown(r) { return !!r.done && !(r.showAt > now()) }

  function endWalk() {
    const finds = walk.walkFinds.slice()
    keepPocket()
    const T = walk.track, me = T[T.length - 1] || { x: 0, y: 0 }, first = T[0] || me
    const st = nearestStreet(me.x, me.y) || tt('aroundHere'), from = nearestStreet(first.x, first.y) || tt('doorstep')
    const cats = finds.filter((f) => f.kind === '店猫').length, solved = S.riddles.filter((r) => r.done).length
    const bits = [walk.walkStreets.length ? tt('sStreets', { names: walk.walkStreets.slice(0, 2).join(tt('listSep')) }) : '',
      walk.walkLoops.length ? tt('sLoops', { count: walk.walkLoops.length }) : '', cats ? tt('sCats', { count: cats }) : ''].filter(Boolean)
    const story = tt('sFromTo', { from, to: st }) + (bits.length ? bits.join(tt('clauseSep')) + tt('stop') : tt('sNothing'))
      + (finds.length ? '' : tt('sEmpty')) + tt('sEnd')
    const result = { finds, streets: walk.walkStreets.slice(), loops: walk.walkLoops.length, from: walk.pctBefore, to: cityPct(), story, solved }
    walk.on = false
    return result
  }

  /* ---------- 读数 */
  function hud() {
    const st = walk.curSt && STREETS[walk.curSt]
    const left = S.riddles.filter((r) => !shown(r)).length
    return {
      street: st ? { name: st.name, pct: stPct(st), done: !!st.done } : null,
      lead: left ? tt('riddlesLeft', { count: left }) : tt('riddlesDone'),
      riddles: (3 - left) + '/3',
      city: cityPct().toFixed(1),
      pocket: S.pocket.length,
      loops: S.loopsN,
    }
  }
  function home() {
    const rows = Object.keys(DTOT).map((d) => [DNAME[d] || tt('thisArea'), distPct(d)]).sort((a, b) => b[1] - a[1]).slice(0, 3)
    const done = Object.keys(STREETS).filter((n) => STREETS[n].done).length
    return {
      pct: cityPct(),
      line: tt('homeLine', { done, loops: S.loopsN }),
      districts: rows.map((r) => { const t = tierOf(r[1]); return { name: r[0], fill: Math.min(1, r[1] / 60), tier: t >= 0 ? tierName(t) : tt('notYet') } }),
      riddles: riddles().map((r) => ({ tag: r.tag, text: r.text, done: r.done })),
      kinds: Object.keys(S.got).length,
    }
  }
  /** 雾里的光:没捡的东西 + 没见过的地点,170 m 内最近的 5 个(原型 near)。 */
  function glows(lat, lng, extra) {
    if (!S.o) return []
    const me = xy(lat, lng), out = []
    FINDS.forEach((f) => { if (!S.found[f.id] && !S.spots[f.id]) out.push([hyp(f.x - me.x, f.y - me.y), { lat: f.lat, lng: f.lng, c: colOf(f), x: f.x, y: f.y }]) })
    ;(extra || []).forEach((p) => { const q = xy(p.lat, p.lng); out.push([hyp(q.x - me.x, q.y - me.y), { lat: p.lat, lng: p.lng, c: colOf({ t: '店', cat: p.cat }), x: q.x, y: q.y }]) })
    return out.filter((a) => a[0] < GLOW_M).sort((a, b) => a[0] - b[0]).slice(0, MAX_GLOWS).map((a) => Object.assign({ close: 1 - a[0] / GLOW_M }, a[1]))
  }
  /** 圈出来、还没去捡的东西:地图上画成贴纸。 */
  function spotted() {
    return FINDS.filter((f) => S.spots[f.id] && !S.found[f.id]).map((f) => ({ x: f.x, y: f.y, c: colOf(f), ch: f.kind[0] }))
  }
  /** 走完的街的样点(米)。每次重画雾都要,只在有街走完 / 重建时重算。 */
  function doneStreetSamples() {
    if (doneDotsCache) return doneDotsCache
    const out = []
    Object.keys(STREETS).forEach((n) => { if (STREETS[n].done) STREETS[n].ids.forEach((id) => out.push([SAMP[id].x, SAMP[id].y])) })
    doneDotsCache = out
    return out
  }
  function samplesOf(ids) { return (ids || []).map((id) => SAMP[id] && { x: SAMP[id].x, y: SAMP[id].y }).filter(Boolean) }

  return {
    state: () => S,
    addPlaces(places, me) {
      const changed = addPlaces(places)
      if (!S.o) { const f = (places || []).find((p) => p && !p.demo && Number.isFinite(Number(p.lat))); if (f) origin(Number(f.lat), Number(f.lng)) }
      setLoopTarget(places, me)
      if (changed || !SAMP.length) rebuild()
      if (changed) touch()
      return changed
    },
    startWalk, walkTo, breakPath, stillDue, openPocket, keepPocket, hint, endWalk, hud, home, glows, spotted, doneStreetSamples, samplesOf,
    /** 存档有没有变过(页面据此决定要不要写盘) */
    rev: () => rev,
    /** 本地米坐标的原点 [lat, lng];雾画布按它把米换成屏幕像素 */
    origin: () => S.o,
    xyOf(lat, lng) { return S.o ? xy(lat, lng) : null },
    riddles, cityPct, pocket: () => S.pocket.slice(), walking: () => walk.on,
    counts: () => ({ samples: SAMP.length, streets: Object.keys(STREETS).length, finds: FINDS.length, deadEnds: DEADENDS.length, walked: W }),
    streetNames: () => Object.keys(STREETS),
    debugFinds: () => FINDS.map(pub),
    districtName(lat, lng) { if (!S.o) return ''; const p = xy(lat, lng); return DNAME[districtKey(p.x, p.y)] || '' },
  }
}

module.exports = {
  FAST_MPS, BAND_M, STEP_M, WALK_R, PICK_M, GLOW_M, MAX_GLOWS, LOOP_MIN, LOOP_BACK, LOOP_CLOSE_M, STILL_MS, PROMPT_MS, TIERS, KIND, SIGN_C, GOLD, RIDDLE_C, RIDDLE_COPY,
  createGame, normalizeState, emptyState, catUri, lineIconUri, streetNameOf, provinceIn, polyArea, inPoly, tierOf, geohash, stickerUri, colOf, labelOf, rgb, ink,
}
