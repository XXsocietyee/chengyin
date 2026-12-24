'use strict'
// 进一局的先后只有这一处管：出发页 → 开局骰子、分点 → 第一章的开场（路线地图 → 章节门 → 章名和第一段）→ 正文。
// 进游戏的飞行（finale 在做）接在 brief 后面，加一行就行。
// data.order 是现在走到哪一步。一步完了调 _orderDone(那一步)，这里才放下一步，别处不许自己往下走。
// 走到 read 以前故事页一帧都不露（index.wxml 的 is-wait），openChapterFull 在 gate 以前直接返回。
// 盖在上面的那一层（出发页、路线地图）等下一步的画面起来了才撤（_orderUp），中间不空一下。
// 圣诞颂歌不走这张表：order 一直是空的，和以前一样。
const storyResume = require('./story-resume.js')
const RM = require('./reading-motion.js')
const playLook = require('./play-look.js')

// go(page)：开始这一步。true = 接住了，走完自己说；false = 这一步没有，直接下一步
const STEPS = {
  brief: { next: 'dice' },
  dice: { next: 'fly', go: (p) => p._diceOpen() },
  fly: { next: 'gate', go: (p) => p._orderFly() },
  gate: { next: 'read', go: (p) => { p._briefOut(() => p.openChapterFull()); return true } },
}
const EARLY = ['brief', 'dice', 'fly']
const COVER_MAX = 3500   // 封面一直没说盖满（没下到），地图也得撤
const RISE = 200   // 骰子从说「开局」到画出来要这么久，出发页多盖一会儿，中间不露空底

const methods = {
  _orderFrom(step) {
    for (let at = step; STEPS[at]; at = STEPS[at].next) {
      this.setData({ order: at })
      if (STEPS[at].go(this)) return
    }
    this.setData({ order: 'read' })
  },
  _orderDone(step) { if (this.data.order === step && !this._playDisposed) this._orderFrom(STEPS[step].next) },
  /** 还没轮到正文。true = 这次先别铺 */
  _orderWait() {
    if (EARLY.includes(this.data.order)) return true
    if (this.data.order || !this.data.dice.on) return false
    this._orderFrom('dice')   // 没经过出发页就要铺正文：开了掷骰的照样先过骰子
    return true
  },
  /** 这一步的画面在屏上了：把上一步盖着的撤掉 */
  _orderUp() {
    const f = this.data.routeFly, g = this.data.chapterGate
    const drop = () => { if (!this._playDisposed && this.data.routeFly.show) this.setData({ 'routeFly.show': false }) }
    if (f.show && !(f.card || {}).leg) {
      if (g.show && g.first) this._fxTimers = (this._fxTimers || []).concat(setTimeout(drop, COVER_MAX))   // 封面盖满了自己说（_orderGate）
      else drop()
    }
    if (this.data.order !== 'dice' || this.data.dice.plain || this.data.reducedMotion) { this._briefOut(); return }
    this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => { if (!this._playDisposed) this._briefOut() }, RISE))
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
  /** 第一章的封面：cover = 盖满了，撤掉底下的地图，垫好字先出来那一屏的压暗，量故事页的章名给它；leave = 要走了还没拿到，再量一次 */
  _orderGate(step) {
    const enter = this._chEnterPending ? { chEnter: 'hold', chLead: true, chShift: 0 } : {}
    if (step === 'cover') this.setData({ 'routeFly.show': false })
    const to = (r) => this.setData({ 'chapterGate.to': r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : {} })
    if (!this._chEnterPending) { to(null); return }
    this.setData(enter, () => this.createSelectorQuery().select('.chh__t').boundingClientRect(to).exec())
  },
  /** 第一章的封面走完了：撤封面和露出故事页的字是同一下。null = 别的章，照旧 */
  _orderLand() {
    if (this.data.order !== 'gate' || !this.data.chapterGate.first) return null
    this._lead = !!this._chEnterPending
    return Object.assign({ order: 'read', 'routeFly.show': false }, this._lead ? { chEnter: 'hold', chLead: true, chShift: 0 } : {})
  },
  /** 第一章从章节门接过来：章名和第一段站在最后的位置，一格不动；页头、按钮、后面的段落后到，只淡入。false = 别的章，照旧 */
  _orderEnter() {
    if (!this._lead) return false
    this._lead = false
    const keep = (this.data.chapterParas || []).find((p) => p && p.routeAfter), look = this.data.lookSheet ? 'paper' : this.data.lookCity ? 'cyber' : ''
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
    if (!this._flyReady() || (!this.data.isPreview && this._orderOpened())) return false
    const done = () => this._orderDone('fly')
    if (this._flyStart(done)) this._briefOut()   // 地图压在出发页上面：先挂上再撤底下的，不先空一下
    else this._briefOut(done)
    return true
  },
}

module.exports = { STEPS, methods, data: { order: '', chLead: false } }
