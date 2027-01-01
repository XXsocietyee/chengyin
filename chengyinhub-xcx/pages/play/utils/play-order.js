'use strict'
// 进一局的先后只有这一处管。开了掷骰：开局骰子、分点 → 第一章的开场（路线地图 → 章节门 → 章名和第一段）→ 正文，没有出发页（业主 12-24）。
// 没开掷骰：出发页 → 第一章的开场 → 正文。从票夹演着进来的，dice 前面多一步 enter：盖布从第一格就铺着（_enterStart），走到 enter 才许落地。
// data.order 是现在走到哪一步。一步完了调 _orderDone(那一步)，这里才放下一步，别处不许自己往下走。
// 走到 read 以前故事页一帧都不露（index.wxml 的 is-wait），openChapterFull 在 gate 以前直接返回。
// 盖在上面的那一层（出发页、路线地图）等下一步的画面起来了才撤（_orderUp），中间不空一下。没开掷骰的：出发页先淡干净再往下走（index.js startStoryIntro）。
// 圣诞颂歌不走这张表：order 一直是空的，和以前一样。
const { untilLeft, afterRead } = require('./play-boot.js')
const storyResume = require('./story-resume.js')
const RM = require('./reading-motion.js')
const playLook = require('./play-look.js')
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js')
const { ticketWalletUrl } = require('./ticket-wallet-url.js')

// go(page)：开始这一步。true = 接住了，走完自己说；false = 这一步没有，直接下一步
const STEPS = {
  enter: { next: 'dice', go: (p) => !!p._enterOn },
  brief: { next: 'dice' },
  dice: { next: 'fly', go: (p) => p._diceOpen() },
  fly: { next: 'gate', go: (p) => p._orderFly() },
  gate: { next: 'read', go: (p) => { p._briefOut(() => p.data.dice?.on && !p.data.carol ? storyResume.duringChapter(() => p.openChapterFull()) : p.openChapterFull()); return true } },
}
/* 结局讲完、点了「收下护照」以后的先后，也只有这一处管：路线图 → 护照 → 票夹。只有开了掷骰的走；没开的、圣诞颂歌不进来。
   看过一次护照的也不走这张表：从票夹点「查看记录」再进来，直接是翻开、盖好章的那一页（run-stage 的 flow.js），「分享」「再走一条线」「这一趟的记录」在它底下，按返回回到故事最后。
   【路线图】走完停在看全程那一格，总控说 _afterDone('map')；它盖在上面等护照画出来才收拢，中间不空。
   【演完了】是 _afterDone('passport')，护照停在票夹那一格时总控说的 */
const AFTER = {
  map: { next: 'passport', go: (p) => { const { play } = (p.data.dice.page || {}).passport || {}; if (!play || !play.nodes.some((n) => n.done && Number(n.latitude) && Number(n.longitude))) return false; p._diceTell('map'); return true } },   // 走过的站没有一站带经纬度：没有图可走，直接护照
  passport: { next: 'wallet', go: (p) => { p._diceTell('passport'); return true } },
  wallet: { go: (p) => { p._diceGoWallet(); return true } },
}
const EARLY = ['enter', 'brief', 'dice', 'fly']
const COVER_TRIES = 60   // 封面一直没盖满（没下到），约 3.6 秒后地图也得撤
const LEAD = { chEnter: 'hold', chLead: true, chShift: 0 }   // 章名站在最后的位置，别的先藏着
const SPOT_MS = 40, SPOT_WAIT = 600, SPOT_BARE = 1000, SPOT_COVER = 4000   // 章名的位置：隔多久再量、一次等多久；总共多久：没有封面时、封面盖着时

// 只让本次 nodes 和 state 指向同一局、同一站的续玩直读。仍由总控消费这份 state。
function resumeRead(p) {
  const ask = p._diceSoon, r = p._routeState
  if (!ask?.job || !r?.sessionId || p._diceRecord || p._kitTurn || p._orderFlies()) return
  const version = ask.route = r.sessionId + ':' + r.version
  ask.job.then(reply => {
    const d = p.data, run = reply?.data, road = run?.road, node = d.nextNode
    if (p._playDisposed || p._playLeft || p._diceSoon !== ask || p._dice || p._plain || !p._isPlayAccountCurrent() ||
        !d.dice.on || d.carol || d.allDone || d.order !== 'dice' && !(d.order === 'enter' && d.enterIn?.short)) return
    // 短交接在 nodes 落到页面前就发了 state，必须以返回的局号、章节和站再核一遍。
    if ((!p._enterFrom && p._diceSeen !== version) || p._routeState !== r || r.sessionId + ':' + r.version !== version ||
        Number(reply?.code) !== 200 || !run?.enabled || run.phase !== 'PLAY' || !run.stat ||
        !Array.isArray(run.zero) || run.zero.length || String(run.sessionId) !== String(r.sessionId) ||
        !node || node.done || node.locked || !road || road.over || String(road.nodeId) !== String(node.nodeId) ||
        String(road.chapterId) !== String(d.chapter?.id)) return
    if (d.order === 'enter') p._orderDone('enter')
    if (d.order !== 'dice' || !p._diceWant) return
    // 仍在 boot 时只读。总控报出场景后才接收点按。超时沿用可重试的按钮版。
    clearTimeout(p._diceLate)
    p._diceLate = setTimeout(() => {
      if (!p._playLeft && !p._playDisposed && d.dice.on && d.dice.scene === 'boot' && !p._plain) p._diceFail(true)
    }, Math.max(0, p._diceBy - Date.now()))
    p._diceSet({ veil: false })
    p._orderDone('dice')
  })
}

const methods = {
  _orderFrom(step) {
    for (let at = step; STEPS[at]; at = STEPS[at].next) {
      this.setData({ order: at })
      if (STEPS[at].go(this)) return
    }
    this._readFrame({ order: 'read' })
  },
  _readFrame(patch) {
    const book = this._bookAfterRead, session = this._routeState?.sessionId
    this.setData(patch, () => {
      if (this._playDisposed || this._playLeft || !this.data.dice.on || this.data.order !== 'read') return
      if (this._quizAfterRead) { this._quizAfterRead = null; this._quizFetch() }
      if (book && book === this._bookAfterRead) {
        book.painted = true
        book.session = session
        afterRead(this)
      }
    })
  },
  _afterFrom(step) { for (let at = step; AFTER[at] && !this._playDisposed; at = AFTER[at].next) if (AFTER[at].go && AFTER[at].go(this)) return },
  _afterDone(step) { this._afterFrom(AFTER[step].next) },
  /** 开了掷骰的进一局：不出出发页，直接到骰子。起名、人物表配了的照出 */
  _orderBegin() {
    const soon = this._diceSoon, r = this._routeState
    if (soon?.route && soon.route !== r?.sessionId + ':' + r?.version) this._diceSoon = null
    if (['gate', 'read'].includes(this.data.order)) { this.openChapterFull(); return }
    if (this.data.order) return   // 已经在走了：重读一次不从头来
    this.setData({ kitGrace: true, storyIntro: this._introSkip() })   // 骰子用不着玩法那个分包，不等它
    // _introSkip 也为站卡取清单。续玩不演开场飞越，只撤掉两秒后画备用地面的定时器。
    if (this._flyLate && this.data.dice.on && !this.data.carol && !this._orderFlies()) {
      clearTimeout(this._flyLate)
      this._flyLate = null
      this._mapAfterRead = this._flyFor
      this._firstClock?.mark('mapNoFly')
    }
    const go = () => {
      if (this.data.order || this._playDisposed || this._playLeft) return
      // 直达详情没有票夹交接。节点、角色都已核过，让本局读取与掷骰分包重叠，仍由 _diceSend 核对请求再用。
      if (!this._enterOn && !this._diceSoon && this._diceP && !this.data.dice.ready && !this._plain && !this._kitTurn) this._diceEarly()
      this._orderFrom(this._enterOn ? 'enter' : 'dice')
      resumeRead(this)
    }
    if (!this._castGate(go)) go()
  },
  /** 票夹留的口信（subpackagePass/enter/wallet.js）：交接那一格的图 */
  _enterNote() {
    const g = (getApp() || {}).globalData || {}, was = g.enter
    if (was && Date.now() - was.since < 12000) return was
    if (was) g.enter = null   // 放久了的不留到下一次
    return null
  },
  /** 从票夹演着进来：第一格就盖着交接那张图，接着演后半。演不成就撤掉，照平常往下走 */
  _enterStart() {
    const was = this._enterNote(), app = getApp().globalData, drop = () => { this._enterOn = false; if (this._playDisposed) return; this.setData({ enterIn: { on: false } }); this._orderDone('enter') }
    app.enter = null
    this._enterOn = this._enterFrom = true
    this.setData({ enterIn: { on: true, cv: !was.short, short: !!was.short, pic: was.pic, tint: was.back || was.tint || '', fade: 1 } })
    // 交接图还盖着时重试一次。分包无回调也要退出 enter，迟到不能取走下一次的口信。
    const load = () => require('./dice-map.js').within(require.async('../../../subpackagePass/enter/game.js'), 3500).catch(() => null)
    load().then(g => g || (!this._playDisposed && load())).then(g => {
      if (this._playDisposed) return
      const note = g?.take()
      if (!note) return drop()
      this._enter = g.create(this, { note, done: () => { this._enterOn = false; this._orderDone('enter') }, away: (ticket) => {
        const url = ticketWalletUrl(this.data.topicId)
        if (ticket.short) { wx.redirectTo({ url }); return }   // 没演过，回票夹也不倒放
        // 返场由票夹重画，口信里不再挂整屏画布和骰面。
        g.give({ ...ticket, home: true, page: null, keep: null, cache: null })
        app.enter = { pic: ticket.pic, tint: ticket.tint, since: Date.now() }
        wx.redirectTo({ url: url + (this.data.topicId ? '&' : '?') + 'enterBack=1' })
      } })
    }, drop)
  },
  onEnterTap(e) { const t = (e.touches && e.touches[0]) || {}; if (this._enter) this._enter.tap(t.clientX, t.clientY) },
  onEnterBack() { if (this._enter) this._enter.back() },
  /** 演着进来的，票夹已经关了：离开这一局就重新开一张票夹，不退到票夹的上一页 */
  _enterAway() {
    if (!this._enterFrom) return false
    releaseNativeBackGuards(() => wx.redirectTo({ url: ticketWalletUrl(this.data.topicId) }))
    return true
  },
  _orderDone(step) { if (this.data.order === step && !this._playDisposed) this._orderFrom(STEPS[step].next) },
  /** 还没轮到正文。true = 这次先别铺 */
  _orderWait() {
    if (EARLY.includes(this.data.order)) return true
    if (this.data.order || !this.data.dice.on) return false
    this._orderFrom('dice')   // 没经过出发页就要铺正文：开了掷骰的照样先过骰子
    return true
  },
  /** 这一步的画面在屏上了：把上一步盖着的撤掉。等骰子分包的时候一次都不叫：进场动画停在自己最后一幕，等这一声再撤 */
  _orderUp() {
    const f = this.data.routeFly, g = this.data.chapterGate
    if (g.show && g.first) this._orderCover(0)   // 封面盖满了才撤地图
    else if (f.show && !(f.card || {}).leg) this.setData({ 'routeFly.show': false })
    this._briefOut()
  },
  /** 出发页淡出，撤干净了再 then。底下先铺一层空底，不露地图也不露正文 */
  _briefOut(then) {
    const si = this.data.storyIntro
    if (!si.show) { if (then) then(); return }
    if (then) this._briefThen = then
    if (si.out) return
    const gone = () => {
      if (this._playDisposed) return
      const next = this._briefThen
      this._briefThen = null
      this.setData({ 'storyIntro.show': false }, () => this._syncStatusBar())
      if (next) next()
    }
    const base = this.data.order ? { chapterFull: true, chapterParas: [] } : {}
    if (this.data.reducedMotion) { this.setData(base); gone(); return }
    this.setData(Object.assign(base, { 'storyIntro.out': true }))
    this._fxTimers = (this._fxTimers || []).concat(setTimeout(gone, RM.READ_RISE_MS))
  },
  /** 开了掷骰的，每一章的封面都接到字上：章名走过去，一格不跳（圣诞颂歌不走这里） */
  _orderLeads() { return !!this.data.dice.on && !this.data.carol },
  /** 封面盖满了没有，问到为止。盖满了：故事页在封面底下铺好（is-under），量好章名落定的地方递给封面；第一章的顺手撤掉底下的地图 */
  _orderCover(tries) {
    clearTimeout(this._coverT)
    const g = this.data.chapterGate, again = (n, gap) => { this._coverT = setTimeout(() => this._orderCover(n), gap) }
    if (this._playDisposed || !this._orderLeads() || !g.show) return
    if (g.endOnly && this._endLaid) { if (this._chEnterPending) this.setData(LEAD); return }   // 收尾屏底下：只露章名，按钮和正文等入场
    if (g.held) { again(0, 300); return }   // 等队长放行，封面还没来
    const c = typeof this.selectComponent === 'function' && this.selectComponent('#chapterFlip')
    if (!(c && c._full) && tries < COVER_TRIES) { again(tries + 1, 60); return }
    if (g.endOnly) { this._endLay(); return }
    const lead = !!this._chEnterPending
    this.setData(Object.assign({ 'chapterGate.under': true }, g.first ? { 'routeFly.show': false } : {}, lead ? LEAD : {}), () => {
      if (lead) this._orderSpot((r) => { if (this.data.chapterGate.show && this._chEnterPending) this.setData({ 'chapterGate.to': r ? { left: r.left, top: r.top, width: r.width, height: r.height } : {} }) }, SPOT_COVER)
    })
  },
  /** 章名落定在哪：隔一会儿量一次，两次一样才算（前几章铺在上面时，正文还在往这一章滚）。量不到给 null；Skyline 里不在屏上的行不回话，不能干等 */
  _orderSpot(then, most, seat) {
    const turn = this._spotN = (this._spotN || 0) + 1, by = Date.now() + most
    // Skyline 重进有前章时，_landCurrent 在 320ms 改用列表行定位。屏外旧标题可能永远不回。
    let wait = most === SPOT_BARE && this.data.sky && this.data.chapterPrior?.length ? 320 : SPOT_WAIT
    const ask = (last) => {
      let told = false
      const clock = this._firstClock, start = clock && Date.now()
      const got = (r, silent) => {
        if (told || this._playDisposed || turn !== this._spotN) return
        told = true; clearTimeout(this._spotT)
        const now = r && r.height ? r : null
        if (clock) clock.mark(silent ? 'spotSilent' : now ? 'spotBox' : 'spotEmpty', Date.now() - start)
        if (now && last && Math.abs(now.top - last.top) <= 0.5 && (!seat || this.data.sky || now.height === last.height && now.floor === last.floor)) {
          clock?.mark('spotStable')
          // 先撤自动定位，锁住当前视口下沿，再让正文露出。
          if (seat && !this.data.sky && this.data.enterIn?.short && now.floor)
            this.setData({ chapterGameAnchor: '', 'dice.floor': now.floor }, () => { if (turn === this._spotN && !this._playDisposed) then(now) })
          else then(now)
        }
        else if (Date.now() >= by) { clock?.mark('spotLimit'); then(null) }
        else this._spotT = setTimeout(() => ask(now), SPOT_MS)
      }
      this._spotT = setTimeout(() => got(null, true), Math.min(wait, Math.max(0, by - Date.now())))
      wait = SPOT_WAIT
      if (seat) {
        this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, rect: true, scrollOffset: true })
          .select('#nextSeat').boundingClientRect().exec(untilLeft(this, ([box, r]) => {
            if (told || turn !== this._spotN || this.data.order !== 'gate' || this.data.dice.seat?.id !== seat) return
            if (!box?.height || !r?.height) return got(null)
            const top = r.top - box.top
            if (top >= 100 && top + r.height <= box.height + 1) return got({ ...r, floor: Math.ceil((box.scrollTop || 0) + box.height) })
            box.node?.scrollTo?.({ top: Math.max(0, box.scrollTop + top - 170), animated: false })
            got(null)
          }))
        return
      }
      this.createSelectorQuery().select('.chh .chh__t').boundingClientRect(untilLeft(this, got)).exec()
    }
    ask(null)
  },
  /** 封面没有等到章名的位置，只能淡出：底下的章名这时就露，两层字接着，中间不空 */
  onGateBare() {
    const g = this.data.chapterGate
    if (!g.show) return
    if (!g.endOnly) { this.setData({ 'chapterGate.bare': true }); return }
    this.setData({ 'chapterGate.bare': true, 'chapterGate.under': true }, () => this._endLay())
  },
  /** 上一章的收尾屏盖满以后，下一章就在底下铺好、滚到章名：点了只剩淡掉，手机慢也不空。没等到盖满就点的，淡的时候补铺。等队长放行的不铺 */
  _endLay() {
    if (this._playDisposed || this._endLaid || this._chapterReadCursor || !this._chapterEndThen || !this.data.chRide || !this._orderLeads() || this._leadHolds((this.data.chapter || {}).id)) return
    const fn = this._chapterEndThen
    this._endLaid = this._legInTx = true
    this.setData({ 'chapterGate.under': true })
    try { fn.call(this) } finally { this._legInTx = false }
    if (this._chapterEndThen === fn) this._endLaid = false
  },
  /** 封面走完了：撤封面和露出故事页的字是同一下，中间不盖外观转场。false = 没开掷骰，照旧 */
  _orderLand() {
    if (!this._orderLeads() || !this.data.chapterGate.show) return false
    clearTimeout(this._coverT)
    this._lead = !!this._chEnterPending
    this._readFrame(Object.assign({ 'chapterGate.show': false }, this.data.order === 'gate' ? { order: 'read', 'routeFly.show': false } : {}, this._lead ? LEAD : {}))
    return (this._lookQuiet = true)
  },
  /** 章名和第一段站在最后的位置，一格不动；页头、按钮、后面的段落后到，只淡入。没有封面的（重进）先等正文滚到位再露。false = 没开掷骰，照旧 */
  _orderEnter() {
    if (!this._lead && !this._orderLeads()) return false
    const led = this._lead, gen = this._chEnterGen
    this._lead = false
    const keep = (this.data.chapterParas || []).find((p) => p && p.routeAfter), look = this.data.lookSheet ? 'paper' : (this._look || {}).style === 'CYBER' ? 'cyber' : ''
    const end = () => { if (this.data.chEnter) this.setData({ chEnter: '' }) }
    const show = () => {
      if (this._playDisposed || gen !== this._chEnterGen) return
      clearTimeout(this._chEnterSafe)
      this._chEnterSafe = setTimeout(() => { if (!this._playDisposed) end() }, 3200)
      this.setData(Object.assign({ chWait: false }, LEAD), () => {
        this._orderDone('gate')
        this._enterLater(32, () => this.setData({ chEnter: 'arm' }, () => this._enterLater(168, () => this.setData({ chEnter: 'on' }, () =>
          this._enterLater(playLook.cinHoldMs(look, keep && keep.text ? keep.text.length : 0), () => this.setData({ chEnter: 'go' }, () => this._enterLater(1300, end)))))))
      })
    }
    if (led) show()
    else this.setData(Object.assign({ chWait: true }, LEAD), () => this._orderSpot(show, SPOT_BARE))
    return true
  },
  /** 第一章的开场看完了没有：过了章节门就记在本机，走过站的由服务器证明（换手机也认） */
  _orderOpened() { return (this.data.nodes || []).some((n) => n.done) || !!(storyResume.read(this._runSessionScope()).gates || []).length },
  _orderFlies() { return this.data.isPreview || !this._orderOpened() },
  /** 第一章的开场先看一遍路线地图。没看完就退出的，再进从头放 */
  _orderFly() {
    if (!this._orderFlies()) return false
    if (this.data.dice.on && !this.data.carol && !this._flyReady()) this._flyDraw()   // 清单没到、取不到：马上用代码画的底，不等、不少这一屏
    if (!this._flyReady()) return false
    const done = () => this._orderDone('fly')
    if (this._flyStart(done)) this._briefOut()   // 地图压在出发页上面：先挂上再撤底下的，不先空一下
    else this._briefOut(done)
    return true
  },
}

module.exports = { STEPS, AFTER, methods, data: { order: '' } }   // chLead、chWait、enterIn 用到才有：没开掷骰的主题，页面数据一处不多
