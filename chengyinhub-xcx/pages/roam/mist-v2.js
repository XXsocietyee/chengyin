'use strict'
/* 迷雾 Mist v2 · 漫游页接线(灰度开关 features.roamMistV2,默认关)。
 * 只扩展本页已有的件:#fogscreen 雾画布、底部读数卡、顶部提示栈(roamPrompt 那一档)、漫游护照、结算屏。
 * 规则与数值在 utils/mist-v2.js,画雾在 utils/mist-v2-fog.js;这里只把事件翻成画面与触感。
 *
 * 反馈翻译(业主 2026-12-05):原型的火花 / 彩纸 / 抖屏 / 新 keyframes 一律不做,
 * 换成「物体本身的弹簧位移 + 一次轻触感」;街上那道光、圈里往里涌的光、雾的漂移和光的呼吸是地图绘制,保留。
 * 只动 transform / opacity;减少动态效果时不播位移、不震。 */

const mist = require('../../utils/mist-v2.js')
const store = require('../../utils/mist-v2-store.js')
const motion = require('../../utils/motion.js')
const { readReducedMotion } = require('../../utils/motion-preference.js')
const { geohash7, distM } = require('../../utils/roam-geo.js')

const HUD_MS = 400
const SAVE_MS = 15000
const SLAM_MS = 1700
const FLY_UP_MS = 260
const FLY_MS = 820
const BUMP_MS = 120
const CAMERA_HOLD_MS = 2600
const FX_FRAME_MS = 200
const SCALE_WALK = 17

const ICON_FOR = { cat: null, place: ['店', '#F5F5F7'], loop: ['圈', '#F5F5F7'] } /* ds-ok 原型提示图标白 */

function reduced() { try { return readReducedMotion() === true } catch (e) { return false } }
function buzz() { motion.haptic({ type: 'light', reducedMotion: reduced() }) }

const MIST_DATA = {
  mistOn: false,
  mist: { street: null, lead: '', riddles: '0/3', city: '0.0', pocket: 0, loops: 0 },
  mistBump: '',
  mistFly: { on: false, go: false, uri: '', style: '' },
  mistSlam: { on: false, out: false, uri: '', title: '', sub: '' },
  mistReveal: null,
  mistRevealIn: false,
  mistSheet: null,
  mistSheetIn: false,
  mistHome: null,
  mistHelpIcon: mist.lineIconUri('help', '#FFFFFF'), /* ds-ok 原型 sf('help') 白 */
  mistHelpIconInk: mist.lineIconUri('help', '#000000'), /* ds-ok 原型 .mriddle 白药丸上的黑色 help */
  mistBulbIcon: mist.lineIconUri('bulb', '#FFFFFF'), /* ds-ok 原型 sf('bulb'),单色 */
  mistCatIcon: mist.catUri(),
}

const methods = {
  /* ---------- 开关与存档 */
  _mistFlag() { return store.mistOn(getApp()) },
  _mistOwner() { const app = getApp(); return (app && typeof app.getUserID === 'function' && app.getUserID()) || '' },
  _mistSync() {
    const on = this._mistFlag()
    if (on !== this.data.mistOn) this.setData({ mistOn: on })
    if (on) { this._mistGame(); this._mistLoadFog() }
    return on
  },
  /** 雾的画法在漫游分包(主包体积棘轮):开着迷雾才异步载入,载入前照旧画老雾 */
  _mistLoadFog() {
    if (this._mistFogMod || this._mistFogLoading || typeof require.async !== 'function') return
    this._mistFogLoading = true
    require.async('../../subpackageRoam/utils/mist-v2-fog.js')
      .then((mod) => {
        this._mistFogMod = mod
        if (!this._unloaded && this._fogMode === 'screen') this._scheduleScreenFogRender(0)
      })
      .catch(() => { this._mistFogLoading = false })
  },
  _mistGame() {
    const owner = String(this._mistOwner() || '')
    if (!this._mist || this._mistOwnerId !== owner) {
      this._mist = mist.createGame({ state: store.read(wx, owner) })
      this._mistOwnerId = owner
      this._mistPoisRef = null
    }
    return this._mist
  },
  _mistActive() { return this.data.mistOn && !!this._mist && this._mist.walking() },
  /** 存档:没变过就不写;走路途中 15 秒一次、异步写;切后台 / 退出 / 解谜这类节点同步写。 */
  _mistSave(force) {
    if (!this._mist) return
    const rev = this._mist.rev()
    if (rev === this._mistSavedRev) return
    const t = Date.now()
    if (!force && this._mistSavedAt && t - this._mistSavedAt < SAVE_MS) return
    this._mistSavedAt = t
    this._mistSavedRev = rev
    if (force) store.write(wx, this._mistOwnerId, this._mist.state())
    else store.writeAsync(wx, this._mistOwnerId, this._mist.state())
  },
  _mistDispose() {
    ;(this._mistTimers || []).forEach((id) => clearTimeout(id))
    this._mistTimers = []
    if (this._mistFxTimer) { clearTimeout(this._mistFxTimer); this._mistFxTimer = null }
    ;(this._mistCountTimers || []).forEach((id) => clearTimeout(id))
    this._mistCountTimers = []
    if (this._mistPromptTimer) { clearTimeout(this._mistPromptTimer); this._mistPromptTimer = null }
    this._mistQ = []; this._mistPrompt = null
    this._mistSave(true)
  },
  _mistLater(fn, ms) {
    const id = setTimeout(() => { this._mistTimers = (this._mistTimers || []).filter((x) => x !== id); if (!this._unloaded) fn() }, ms)
    ;(this._mistTimers || (this._mistTimers = [])).push(id)
  },

  /* ---------- 护照首页:早上的信 + 片区读数 */
  _mistLoadHome() {
    if (!this._mistSync()) { if (this.data.mistHome) this.setData({ mistHome: null }); return }
    const g = this._mistGame()
    g.addPlaces([], null)
    const h = g.home()
    this.setData({ mistHome: {
      pct: h.pct.toFixed(1), line: h.line,
      districts: h.districts.map((d) => ({ name: d.name, tier: d.tier, fill: 'transform:scaleX(' + d.fill.toFixed(3) + ')' })),
      riddles: h.riddles, kinds: h.kinds,
    } })
  },

  /* ---------- 开走 / 走 / 结束 */
  _mistStart(p) {
    if (!this._mistSync() || !p) return
    const g = this._mistGame()
    this._mistPlaces(true)
    this._mistQ = []; this._mistPrompt = null
    this._mistFx = []
    this._mistFix = null
    this._mistHandle(g.startWalk(p.lat, p.lng))
    this._mistHud(true)
  },
  /** 地点有变(首拉 / 走远重拉)就把街重拼一次;同一份数组不重复做。 */
  _mistPlaces(force) {
    /* 本页每次改了地点状态(雾里 → 见过)都会走 _syncMarkers → 这里;雾里商家的缓存就按这个失效 */
    this._mistMarkerRev = (this._mistMarkerRev || 0) + 1
    if (!this.data.mistOn || !this._mist) return
    if (!force && this._pois === this._mistPoisRef) return
    this._mistPoisRef = this._pois
    const places = (this._pois || []).filter((p) => !p.demo).map((p) => ({ id: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng }))
    if (this._mist.addPlaces(places, this._player)) {
      this._mistHud(true)
      if (this._fogMode === 'screen') this._scheduleScreenFogRender()
    }
  },
  _mistKnownCell(g) {
    if (this._localTiles && this._localTiles[g]) return true
    if (!this._mistHistCells || this._mistHistLen !== (this._historyReveals || []).length) {
      this._mistHistCells = {}
      ;(this._historyReveals || []).forEach((h) => { this._mistHistCells[geohash7(h.lat, h.lng)] = 1 })
      this._mistHistLen = (this._historyReveals || []).length
    }
    return !!this._mistHistCells[g]
  },
  /** 还在雾里的商家(圈住时标成见过 / 雾里的光)。_pois 换了才重算,不是每个定位都筛一遍。 */
  _mistFogPlaces() {
    if (this._mistFogPlacesRef !== this._pois || this._mistFogPlacesN !== this._mistMarkerRev) {
      this._mistFogPlacesRef = this._pois
      this._mistFogPlacesN = this._mistMarkerRev
      this._mistFogPlacesList = (this._pois || []).filter((p) => p.cat === 'merchant' && p.state === 'fog').map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, cat: '' }))
    }
    return this._mistFogPlacesList
  },
  /** 一次定位里补出来的那几个点,逐个喂给引擎。 */
  _mistStep(points) {
    if (!this._mistActive() || this.data.paused) return
    /* 速度:这次定位到上次定位(两点都带 ts)。骑车以上 → 雾照散,不捡东西、向导不说话 */
    const fix = this._player, prev = this._mistFix
    let fast = false
    if (fix && prev && fix.ts > prev.ts) fast = distM(prev, fix) / ((fix.ts - prev.ts) / 1000) > mist.FAST_MPS
    if (fix && fix.ts) this._mistFix = { lat: fix.lat, lng: fix.lng, ts: fix.ts }
    const ctx = { known: (g) => this._mistKnownCell(g), places: this._mistFogPlaces(), fast }
    const ev = []
    ;(points || []).forEach((q) => { this._mist.walkTo(q.lat, q.lng, ctx).forEach((e) => ev.push(e)) })
    if (ev.length) this._mistHandle(ev)
    this._mistHud()
    this._mistSave()
    if (this._fogMode === 'screen' && this.data.fogScreenReady) this._scheduleScreenFogRender()
  },
  /** 暂停:下一次定位只落点,不把暂停期间挪过的距离连成一条直线擦开。 */
  _mistBreak() {
    if (this._mist && this._mistActive()) this._mist.breakPath()
    this._mistFix = null
  },
  /** 每个定位回调都问一次:停下 20 秒、口袋里有东西 → 一样一样打开。 */
  _mistTick() {
    if (!this._mistActive() || this.data.paused) return
    if (this.data.mistReveal || this.data.mistSheet || this.data.placeCard || this.data.camOpen) return
    if (this._mist.stillDue()) this.openMistPocket()
  },
  _mistEnd() {
    if (!this._mistActive()) return null
    const r = this._mist.endWalk()
    this._mistDispose()
    this.setData({ mistReveal: null, mistRevealIn: false, mistSheet: null, mistSheetIn: false, 'mistSlam.on': false, 'mistSlam.out': false, roamPrompt: { show: false } })
    this._mistSettleCount(r)
    return {
      streets: reduced() ? r.streets.length : 0, city: (reduced() ? r.to : r.from).toFixed(1) + '%', loops: reduced() ? r.loops : 0,
      lead: (r.solved ? '解开了 ' + r.solved + ' 个谜' : '信上的谜还没解开，留到明天') + (r.streets.length ? ' · ' + r.streets.join('、') : ''),
      solved: r.solved > 0,
      finds: r.finds.map((f) => ({ key: f.id, uri: mist.stickerUri(f.kind, mist.colOf(f)), name: f.name })),
      story: r.story,
    }
  },

  /* 结算三格数字往上滚(原型 settleRun:街 500ms 后、圈 700ms 后、全城 900ms 后) */
  _mistSettleCount(r) {
    if (reduced()) return
    /* 三条时间线并成一条:同一时刻的帧合成一次 setData(原来三个 countUp 各自 30 帧/秒,重叠时每秒 90 次 setData) */
    const lines = [['streets', 0, r.streets.length, 900, 500, 0, ''], ['loops', 0, r.loops, 900, 700, 0, ''], ['city', r.from, r.to, 1600, 900, 1, '%']]
    const at = {}
    lines.forEach((L) => motion.countUpFrames(L[1], L[2], { duration: L[3], decimals: L[5] }).forEach((f) => {
      const ms = Math.round((L[4] + f.atMs) / 33) * 33
      ;(at[ms] || (at[ms] = {}))['finish.mist.' + L[0]] = L[5] ? f.value.toFixed(L[5]) + L[6] : f.value
    }))
    this._mistCountTimers = Object.keys(at).map((ms) => setTimeout(() => {
      if (!this._unloaded && this.data.finish && this.data.finish.mist) this.setData(at[ms])
    }, Number(ms)))
  },

  /* ---------- 事件 → 画面 */
  _mistHandle(events) {
    ;(events || []).forEach((e) => {
      if (e.delay) { this._mistLater(() => this._mistOne(e), e.delay); return }
      this._mistOne(e)
    })
  },
  _mistOne(e) {
    if (e.k === 'say') { this._mistSay(e.m); return }
    if (e.k === 'street-focus') { this._mistHud(true); return }
    if (e.k === 'pick') {
      buzz()
      this._mistFlyToPocket(e.find)
      return
    }
    if (e.k === 'street') {
      buzz()
      /* 光从你站的地方沿街跑出去:按到你脚下的距离排先后(原型 sweep 以走完那一刻的位置为起点) */
      const from = e.from || { x: 0, y: 0 }
      const dots = this._mist.samplesOf(e.ids).map((d) => ({ x: d.x, y: d.y, m: Math.hypot(d.x - from.x, d.y - from.y) }))
      this._mistFxPush({ k: 'sweep', dots, t0: Date.now(), dur: 1700 })
      this._mistSlam({ uri: mist.stickerUri('路牌', mist.SIGN_C), title: e.name + ' · 走完了', sub: '路牌进了口袋' })
      this._mistBump('city')
      this._mistHud(true)
      return
    }
    if (e.k === 'loop') {
      buzz()
      const c = this._mist.xyOf(e.center.lat, e.center.lng) || { x: 0, y: 0 }
      this._mistFxPush({ k: 'flood', poly: e.poly, cx: c.x, cy: c.y, r: e.spanM / 2, t0: Date.now(), dur: 1500 })
      this._mistPullBack(e)
      if (e.places && e.places.length) {
        const ids = {}
        e.places.forEach((id) => { ids[id] = 1 })
        let hit = false
        ;(this._pois || []).forEach((p) => { if (ids[p.id] && p.state === 'fog') { p.state = 'seen'; hit = true } })
        if (hit) this._syncMarkers()
      }
      this._mistBump('loops')
      this._mistHud(true)
      return
    }
    if (e.k === 'riddle') {
      buzz()
      this._mistSlam({ uri: mist.stickerUri('谜', mist.RIDDLE_C), title: '解开了', sub: e.text })
      this._mistHud(true)
      this._mistSave(true)
      return
    }
    if (e.k === 'tier') {
      buzz()
      if (e.t >= 2) this._mistSlam({ uri: mist.stickerUri('店', mist.RIDDLE_C), title: e.name + ' · 点亮', sub: '这个片区完成了' })
      this._mistSave(true)
    }
  },

  /* ---------- 提示:进现有 prompt-slot 栈的 roamPrompt 一档,一次一条,按优先级 */
  _mistSay(m) {
    this._mistQ = (this._mistQ || []).concat([m]).sort((a, b) => (b.pri || 0) - (a.pri || 0))
    if (!this._mistPrompt || (m.pri || 0) > (this._mistPrompt.pri || 0)) this._mistNextPrompt()
  },
  _mistNextPrompt() {
    if (this._mistPromptTimer) { clearTimeout(this._mistPromptTimer); this._mistPromptTimer = null }
    const m = (this._mistQ || []).shift() || null
    this._mistPrompt = m
    if (!m) { if (this.data.roamPrompt && this.data.roamPrompt.mist) this.setData({ roamPrompt: { show: false } }); return }
    const icon = ICON_FOR[m.icon] ? mist.stickerUri(ICON_FOR[m.icon][0], ICON_FOR[m.icon][1]) : ''
    this.setData({ roamPrompt: { show: true, mist: true, icon: m.ic === 'cat' ? mist.catUri() : icon, title: m.title, line: m.sub || '' } })
    this._mistPromptTimer = setTimeout(() => { this._mistPromptTimer = null; if (!this._unloaded) this._mistNextPrompt() }, m.ms || mist.PROMPT_MS)
  },

  /* ---------- 读数卡:街名 + 进度条 / 全城的街 / 口袋 / 圈住的街块 */
  _mistHud(now) {
    if (!this._mist || !this.data.mistOn) return
    const t = Date.now()
    if (!now && this._mistHudAt && t - this._mistHudAt < HUD_MS) return
    this._mistHudAt = t
    const h = this._mist.hud()
    const view = {
      street: h.street ? { name: h.street.name, pct: h.street.pct, done: h.street.done, bar: 'transform:scaleX(' + (h.street.pct / 100).toFixed(3) + ')', label: h.street.done ? '走完' : h.street.pct + '%' } : null,
      lead: h.lead, riddles: h.riddles, city: h.city, pocket: h.pocket, loops: h.loops,
    }
    /* 只发变了的键(全城的街 % 每一步都在变,其余大多不变) */
    const prev = this.data.mist || {}, patch = {}
    let n = 0
    Object.keys(view).forEach((k) => {
      const a = view[k], b = prev[k]
      if (a === b || (a && b && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))) return
      patch['mist.' + k] = a; n += 1
    })
    if (n) this.setData(patch)
  },
  _mistBump(which) {
    if (reduced()) return
    this.setData({ mistBump: which })
    this._mistLater(() => { if (this.data.mistBump === which) this.setData({ mistBump: '' }) }, BUMP_MS)
  },

  /* ---------- 捡到:贴纸从它的位置弹起,飞进口袋,口袋数字弹一下 */
  _mistFlyToPocket(f) {
    const uri = mist.stickerUri(f.kind, mist.colOf(f))
    const done = () => { this._mistHud(true); this._mistBump('pocket') }
    if (reduced() || !this._mistLastRegion || !this._fogScreenSize) { done(); return }
    const r = this._mistLastRegion, size = this._fogScreenSize
    const sw = r.southwest, ne = r.northeast
    const x = (f.lng - sw.longitude) / (ne.longitude - sw.longitude) * size.width
    const y = (ne.latitude - f.lat) / (ne.latitude - sw.latitude) * size.height
    if (!(x > -40 && y > -40 && x < size.width + 40 && y < size.height + 40)) { done(); return }
    wx.createSelectorQuery().select('#mistPocket').boundingClientRect((rect) => {
      if (this._unloaded) return
      const tx = rect ? rect.left + rect.width / 2 : size.width / 2, ty = rect ? rect.top + 12 : size.height - 120
      const at = (px, py, s, o) => 'transform:translate(' + (px - 18).toFixed(1) + 'px,' + (py - 18).toFixed(1) + 'px) scale(' + s + ');opacity:' + o
      this.setData({ mistFly: { on: true, go: false, uri, style: at(x, y, 0.2, 0) } }, () => {
        this._mistLater(() => this.setData({ mistFly: { on: true, go: 'up', uri, style: at(x, y - 22, 1.35, 1) } }), 16)
        this._mistLater(() => this.setData({ mistFly: { on: true, go: 'fly', uri, style: at(tx, ty, 0.4, 0.9) } }), 16 + FLY_UP_MS)
        this._mistLater(() => { this.setData({ mistFly: { on: false, go: false, uri: '', style: 'opacity:0' } }); done() }, 16 + FLY_UP_MS + FLY_MS - FLY_UP_MS)
      })
    }).exec()
  },
  /* ---------- 印章:弹簧落下,停 1.7 秒,放大一点点淡出(原型 slamIn / slamOut)。
     先无过渡复位到「落下前」那一帧,下一帧再落下 —— 连着两枚印章时第二枚也是从头落,不是从半空接着动 */
  _mistSlam(o) {
    const token = this._mistSlamToken = (this._mistSlamToken || 0) + 1
    this.setData({ mistSlam: { on: false, out: false, uri: o.uri, title: o.title, sub: o.sub || '' } }, () => {
      this._mistLater(() => { if (token === this._mistSlamToken) this.setData({ 'mistSlam.on': true }) }, 16)
    })
    this._mistLater(() => { if (token === this._mistSlamToken) this.setData({ 'mistSlam.on': false, 'mistSlam.out': true }) }, 16 + SLAM_MS)
  },
  /* ---------- 圈:镜头拉远看全圈,2.6 秒后回到脚下 */
  _mistPullBack(e) {
    const half = Math.max(80, (e.spanM || 0) * 0.72 + 40)
    const scale = Math.min(SCALE_WALK, this._scaleForHalfViewM(half))
    this._hold = Date.now()
    this.setData({ center: { lat: e.center.lat, lng: e.center.lng }, mapScale: scale })
    this._mistLater(() => { this._hold = 0; this._setPlayerZoom(SCALE_WALK, !reduced()) }, CAMERA_HOLD_MS)
  },

  /* ---------- 雾画布 */
  _mistFxPush(fx) {
    if (reduced()) return
    this._mistFx = (this._mistFx || []).concat([fx])
    if (this._fogMode === 'screen') this._scheduleScreenFogRender(0)
  },
  /** 早年的足迹格(geohash7)里,哪些是迷雾 v2 自己走出来的(那些只按窄带画)。按格算一次,不是每帧对每个格子重算 geohash。 */
  _mistHistory(excl) {
    const list = this._historyReveals || []
    const n = Object.keys(excl).length
    if (this._mistHistRef !== list || this._mistHistLen2 !== list.length || this._mistHistExcl !== n) {
      this._mistHistRef = list; this._mistHistLen2 = list.length; this._mistHistExcl = n
      this._mistHistList = n ? list.filter((h) => !excl[geohash7(h.lat, h.lng)]) : list
    }
    return this._mistHistList
  },
  /** _drawScreenFog 在 mistOn 时改走这里。返回 true = 画了。 */
  _mistDrawFog(g, size, region) {
    const fog = this._mistFogMod
    if (!this.data.mistOn || !this._mist || !fog) return false
    const s = this._mist.state()
    this._mistLastRegion = region
    const history = this._mistHistory(s.mistCells || {})
    const me = this._player
    const t = Date.now()
    this._mistFx = (this._mistFx || []).filter((e) => t - e.t0 < e.dur)
    const live = fog.drawMistFog(g, size, region, {
      origin: this._mist.origin(), path: s.path, loops: s.loops.map((L) => L.p), history,
      doneDots: this._mist.doneStreetSamples(), spotted: this._mist.spotted(),
      glows: this._mistActive() && me ? this._mist.glows(me.lat, me.lng, this._mistFogPlaces()) : [],
      fx: this._mistFx, t, reduced: reduced(),
    })
    /* 效果还在播就再排一帧:只挂一个续帧计时器,走正常的重画节流(两帧至少隔 200ms);
       原来每次重画都另起一条续帧链,定位每来一次就多一条,效果期间 PNG 编码会叠到每秒十几次 */
    if (live && !this._mistFxTimer && !this._hidden) {
      this._mistFxTimer = setTimeout(() => {
        this._mistFxTimer = null
        if (!this._unloaded && this._fogMode === 'screen') this._scheduleScreenFogRender()
      }, FX_FRAME_MS)
    }
    return true
  },

  /* ---------- 口袋:一次一样,轻点翻面 */
  openMistPocket() {
    if (!this._mist) return
    const r = this._mist.openPocket()
    if (!r.ok) { this._mistHandle(r.events); return }
    this._mistShowReveal(0)
  },
  _mistShowReveal(i) {
    const list = this._mist.pocket(), f = list[i]
    if (!f) { this.closeMistReveal(); return }
    const c = mist.colOf(f)
    const foot = f.t === '灯' ? '' : (f.street || this._mist.districtName(f.lat, f.lng) || '') + ' · 收进图鉴'
    const first = !this.data.mistReveal
    this.setData({
      mistReveal: { i, n: list.length, count: (i + 1) + ' / ' + list.length, flip: false, uri: mist.stickerUri(f.kind, c), label: mist.labelOf(f),
        name: f.name, line: f.t === '灯' ? '「' + f.line + '」' : (f.line || ''), foot, next: i + 1 < list.length ? '下一样' : '都收好' },
      mistRevealIn: first ? false : true,
    }, () => { if (first) this._mistLater(() => this.setData({ mistRevealIn: true }), 16) })
  },
  flipMistReveal() {
    if (!this.data.mistReveal) return
    buzz()
    this.setData({ 'mistReveal.flip': !this.data.mistReveal.flip })
  },
  nextMistReveal() {
    const v = this.data.mistReveal
    if (!v) return
    if (v.i + 1 < v.n) { this._mistShowReveal(v.i + 1); return }
    this._mist.keepPocket()
    this._mistSave(true)
    this.closeMistReveal()
    this._mistHud(true)
  },
  closeMistReveal() {
    if (!this.data.mistReveal) return
    this.setData({ mistRevealIn: false })
    this._mistLater(() => this.setData({ mistReveal: null }), reduced() ? 0 : 240)
  },

  /* ---------- 今天的信(半屏):三个谜,各一个提示 */
  openMistRiddles() {
    if (!this._mist) return
    this.setData({ mistSheet: this._mistRiddleRows(), mistSheetIn: false }, () => this._mistLater(() => this.setData({ mistSheetIn: true }), 16))
  },
  _mistRiddleRows() {
    return { rows: this._mist.riddles().map((r, i) => ({ i, tag: r.tag, text: r.text, done: r.done, hinted: r.hinted, hint: r.hint,
      solvedLine: '解开了 · ' + (r.answer || '走到底的弄堂') })) }
  },
  onMistHint(e) {
    const i = Number(e.currentTarget.dataset.i)
    if (!this._mist || !(i >= 0)) return
    this._mist.hint(i)
    buzz()
    this._mistSave(true)
    this.setData({ mistSheet: this._mistRiddleRows() })
  },
  closeMistRiddles() {
    this.setData({ mistSheetIn: false })
    this._mistLater(() => this.setData({ mistSheet: null }), reduced() ? 0 : 240)
  },
}

module.exports = { MIST_DATA, methods: () => methods }
