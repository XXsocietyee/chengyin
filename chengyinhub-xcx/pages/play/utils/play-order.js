'use strict'
// 进一局的先后只有这一处管。开了掷骰：开局骰子、分点 → 第一章的开场（路线地图 → 章节门 → 章名和第一段）→ 正文，没有出发页（业主 12-24）。
// 没开掷骰：出发页 → 第一章的开场 → 正文。从票夹演着进来的，dice 前面多一步 enter：盖布从第一格就铺着（_enterStart），走到 enter 才许落地。
// data.order 是现在走到哪一步。一步完了调 _orderDone(那一步)，这里才放下一步，别处不许自己往下走。
// 走到 read 以前故事页一帧都不露（index.wxml 的 is-wait），openChapterFull 在 gate 以前直接返回。
// 盖在上面的那一层（出发页、路线地图）等下一步的画面起来了才撤（_orderUp），中间不空一下。没开掷骰的：出发页先淡干净再往下走（index.js startStoryIntro）。
// 圣诞颂歌不走这张表：order 一直是空的，和以前一样。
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
  gate: { next: 'read', go: (p) => { p._briefOut(() => p.openChapterFull()); return true } },
}
/* 结局讲完、点了「收下护照」以后的先后，也只有这一处管：路线图 → 护照 → 票夹。只有开了掷骰的走；没开的、圣诞颂歌不进来。
   看过一次护照的也不走这张表：从票夹点「查看记录」再进来，直接是翻开、盖好章的那一页（run-stage 的 flow.js），「分享」「再走一条线」「这一趟的记录」在它底下，按返回回到故事最后。
   【入口】是路线图收掉以后的 _afterDone('map')。结局后的路线图还没有，map 那一行空着，点完直接就是护照；它做好了在那一行加 go，收掉时说 _afterDone('map')，别处不动。
   【演完了】是 _afterDone('passport')，护照停在票夹那一格时总控说的 */
const AFTER = {
  map: { next: 'passport' },
  passport: { next: 'wallet', go: (p) => { p._diceTell('passport'); return true } },
  wallet: { go: (p) => { p._diceGoWallet(); return true } },
}
const EARLY = ['enter', 'brief', 'dice', 'fly']
const COVER_TRIES = 60   // 封面一直没盖满（没下到），约 3.6 秒后地图也得撤
const MAP_WAIT = 2000, MAP_ASK = 100   // 路线图的清单还没到：最多等这么久，多久问一次

const methods = {
  _orderFrom(step) {
    for (let at = step; STEPS[at]; at = STEPS[at].next) {
      this.setData({ order: at })
      if (STEPS[at].go(this)) return
    }
    this.setData({ order: 'read' })
  },
  _afterFrom(step) { for (let at = step; AFTER[at] && !this._playDisposed; at = AFTER[at].next) if (AFTER[at].go && AFTER[at].go(this)) return },
  _afterDone(step) { this._afterFrom(AFTER[step].next) },
  /** 开了掷骰的进一局：不出出发页，直接到骰子。起名、人物表配了的照出 */
  _orderBegin() {
    if (['gate', 'read'].includes(this.data.order)) { this.openChapterFull(); return }
    if (this.data.order) return   // 已经在走了：重读一次不从头来
    this.setData({ kitGrace: true, storyIntro: this._introSkip() })   // 骰子用不着玩法那个分包，不等它
    const go = () => { if (!this.data.order) this._orderFrom(this._enterOn ? 'enter' : 'dice') }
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
    this.setData({ enterIn: { on: true, cv: !was.short, short: !!was.short, pic: was.pic, tint: was.tint || '', fade: 1 } })
    require.async('../../../subpackagePass/enter/game.js').then((g) => {
      const note = g.take()
      if (this._playDisposed) return
      if (!note) { drop(); return }
      this._enter = g.create(this, { note, done: () => { this._enterOn = false; this._orderDone('enter') }, away: () => {
        if (note.short) { wx.redirectTo({ url: ticketWalletUrl(this.data.topicId) }); return }   // 没演过，回票夹也不倒放
        g.give(Object.assign({}, note, { home: true })); app.enter = { pic: note.pic, tint: note.tint, since: Date.now() }
        wx.redirectTo({ url: ticketWalletUrl(this.data.topicId) + (this.data.topicId ? '&' : '?') + 'enterBack=1' })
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
  /** 第一章的封面盖满了没有，问到为止。盖满了：撤掉底下的地图，垫好字先出来那一屏的压暗，量好故事页的章名递给它 */
  _orderCover(tries) {
    if (this._playDisposed || this.data.order !== 'gate' || !this.data.chapterGate.show) return
    const c = typeof this.selectComponent === 'function' && this.selectComponent('#chapterFlip')
    if (!(c && c._full) && tries < COVER_TRIES) { this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => this._orderCover(tries + 1), 60)); return }
    this.setData({ 'routeFly.show': false })
    if (!this._chEnterPending) return
    this.setData({ chEnter: 'hold', chLead: true, chShift: 0 }, () => this.createSelectorQuery().select('.chh__t').boundingClientRect((r) => {
      if (r && r.width) this.setData({ 'chapterGate.to': { left: r.left, top: r.top, width: r.width, height: r.height } })
    }).exec())
  },
  /** 第一章的封面走完了：撤封面和露出故事页的字是同一下，中间不盖外观转场。false = 别的章，照旧 */
  _orderLand() {
    if (this.data.order !== 'gate' || !this.data.chapterGate.first) return false
    this._lead = !!this._chEnterPending
    this.setData(Object.assign({ order: 'read', 'chapterGate.show': false, 'routeFly.show': false }, this._lead ? { chEnter: 'hold', chLead: true, chShift: 0 } : {}))
    return (this._lookQuiet = true)
  },
  /** 第一章从章节门接过来：章名和第一段站在最后的位置，一格不动；页头、按钮、后面的段落后到，只淡入。false = 别的章，照旧 */
  _orderEnter() {
    if (!this._lead) return false
    this._lead = false
    const keep = (this.data.chapterParas || []).find((p) => p && p.routeAfter), look = this.data.lookSheet ? 'paper' : (this._look || {}).style === 'CYBER' ? 'cyber' : ''
    const end = () => { if (this.data.chEnter) this.setData({ chEnter: '' }) }
    clearTimeout(this._chEnterSafe)
    this._chEnterSafe = setTimeout(() => { if (!this._playDisposed) end() }, 3200)
    this.setData({ chEnter: 'hold', chLead: true, chShift: 0 }, () => {
      this._orderDone('gate')
      this._enterLater(32, () => this.setData({ chEnter: 'arm' }, () => this._enterLater(168, () => this.setData({ chEnter: 'on' }, () =>
        this._enterLater(playLook.cinHoldMs(look, keep && keep.text ? keep.text.length : 0), () => this.setData({ chEnter: 'go' }, () => this._enterLater(1300, end)))))))
    })
    return true
  },
  /** 第一章的开场看完了没有：过了章节门就记在本机，走过站的由服务器证明（换手机也认） */
  _orderOpened() { return !!(storyResume.read(this._runSessionScope()).gates || []).length || (this.data.nodes || []).some((n) => n.done) },
  /** 第一章的开场先看一遍路线地图。没看完就退出的，再进从头放 */
  _orderFly() {
    if (!this.data.isPreview && this._orderOpened()) return false
    if (this._flyComing()) {   // 清单还在路上：等一等，不少这一屏
      const by = Date.now() + MAP_WAIT, ask = () => {
        if (this._playDisposed || this.data.order !== 'fly') return
        if (this._flyComing() && Date.now() < by) { this._fxTimers = (this._fxTimers || []).concat(setTimeout(ask, MAP_ASK)); return }
        this._flyTold = true
        if (!this._orderFly()) this._orderDone('fly')
      }
      ask()
      return true
    }
    if (!this._flyReady()) return false
    const done = () => this._orderDone('fly')
    if (this._flyStart(done)) this._briefOut()   // 地图压在出发页上面：先挂上再撤底下的，不先空一下
    else this._briefOut(done)
    return true
  },
}

module.exports = { STEPS, AFTER, methods, data: { order: '' } }   // chLead、enterIn 用到才有：没开掷骰的主题，页面数据一处不多
