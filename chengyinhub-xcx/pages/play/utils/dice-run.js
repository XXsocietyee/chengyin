'use strict'
// 掷骰这一局接进故事页的全部页面代码。只有 /api/play/nodes 带了 diceRun.enabled 才动：不取分包、不发请求、不放节点。
// 先后和位置在分包 playrun/story/host.js，流程在 run-stage，这里只搬话。
const PF = require('./page-fall.js')
const { skyOn } = require('./story-sky.js')
const { current } = require('../../../utils/pet-choice.js')
const finishShown = require('./finish-shown.js')
const cover = require('./dice-cover.js')
const cyModal = require('../../../utils/modal.js')
const diceBar = require('./dice-bar.js'), dicePet = require('./dice-pet.js'), leave = require('./play-look.js').methods().openLeaveConfirm, flow = require('./flow-walk.js').methods()
// 总控（带画布）放在哪种页面，只改这一处。page = 故事页自己；webview = 另开一页，等 base 的写法
const STAGE = 'page'
const WAIT = 4000   // 这么久还没读到，先让玩家读正文
const OFF = { on: false }
const PALS = ['red', 'yellow', 'blue', 'white']
const after = (name, then) => function (e) { flow[name].call(this, e); if (this._dicePet) this._dicePet[then]() }
let live = null     // 正开着的那一页，给 req 用

const lookOf = (cls) => (/\blook--(stardust|paper|survival|cyber)\b/.exec(cls || '') || [0, 'stardust'])[1]
const palOf = (cls) => { const p = (/\blook-palette--([a-z]+)\b/.exec(cls || '') || [])[1]; return PALS.includes(p) ? p : 'default' }

/** 现有接口改过这一局（到站、答题、提示）：重读一次。没开掷骰时什么都不做 */
function ping() { if (live) live._diceStopped() }

function methods(req, tools) {
  const m = {
  /** /nodes 回来了。第一次：记下开关、去取分包；以后每次：走过站了，重读 */
  _diceBoot(d) {
    const on = !!(d.diceRun && d.diceRun.enabled) && !this.data.isPreview && !this.data.isMock
    if (!on) { if (this.data.dice.on) this._diceOff(); return }
    if (this.data.dice.on) { this._diceStopped(); return }
    const w = wx.getWindowInfo(), H = w.windowHeight, z = PF.lens(H)
    this.setData({ dice: { on: true, ready: false, where: STAGE, look: lookOf(this.data.lookClass), pal: palOf(this.data.lookClass), pet: current(), lock: true, veil: true, fall: '', h: H, hz: z.hz, f: z.f,
      mid: null, side: null, end: null, echo: null, more: '', scene: 'boot', back: '', page: { ending: { name: d.topicName || '' }, card: { title: d.topicName || '', photo: d.topicCover || '' } } } })
    live = this
    this._diceP = require.async('../../playrun/entry.js').then((kit) => {
      if (this._playDisposed || !this.data.dice.on) return
      this._diceKit = kit
      this._dice = kit.createHost({ set: (p) => this._diceSet(p), page: this._dicePage() })
      this._diceFallSky()
      const put = (p) => { if (this.data.dice.on && !this._playDisposed) this._diceSet(p) }
      this._diceTop = diceBar.create(this, put)
      this._dicePet = dicePet.create(this, put, Promise.all([require.async('../../playrun/components/run-pet/pets.js'), require.async('../../playrun/components/run-pet-mode/lines.js'), require.async('../../playrun/components/run-pet-mode/ink.js'), require.async('../../playrun/skins/assets-manifest.js')]))
      if (this._diceEarly) this._dice.late(true)
      this.setData({ 'dice.ready': true }, () => this._diceStart(0))
    }, () => { this._diceOff(); tools.toast('网络不好，骰子没拿到，重新进来再试') })
  },
  /** 分包到了、玩家也点过「开始」了，才开局 */
  _diceStart(tries) {
    if (this._playDisposed || !this.data.dice.ready || !this._diceWant || this._diceStage) return
    const c = this.selectComponent('#diceStage')
    if (!c || !c.start) { if (tries < 40) setTimeout(() => this._diceStart(tries + 1), 100); else this._diceOff(); return }
    this._diceStage = c
    c.start({ send: (url, method, data) => req(url, method, data, undefined, true),   // 没连上、登录过期、没交出去，core/contract.js 的 verdict 都认
      topicId: this.data.topicId, activityId: this.data.activityId || undefined, sessionId: (this._routeState || {}).sessionId || undefined })
  },
  _diceSet(patch) {
    const diff = {}
    Object.keys(patch).forEach((k) => { if (JSON.stringify(this.data.dice[k]) !== JSON.stringify(patch[k])) diff['dice.' + k] = patch[k] })
    if (diff['dice.fall'] !== undefined) this._diceTip(patch.fall)
    if (Object.keys(diff).length) this.setData(diff)
  },
  _dicePage() {
    return {
      tell: (name, payload) => { if (this._diceStage) this._diceStage.tell(name, payload) },
      lay: () => { clearTimeout(this._diceLate); this._diceFresh = true; this.openChapterFull() },
      paras: () => this.data.chapterParas || [],
      prior: () => (this.data.chapterPrior || []).reduce((a, c) => a.concat(c.items || []), []),
      chapterId: () => (this.data.chapter || {}).id,
      who: () => { const user = this._boundPlayOwner(); return user && user === this._playMember() ? { user, topic: this.data.topicId } : null },
      tale: () => this._diceTale(),
      finish: () => this._diceFinish(),
      tilt: () => this._tiltStart(),
      off: () => this._diceOff(),
      share: (path) => { if (wx.showShareImageMenu) wx.showShareImageMenu({ path, fail: () => {} }); else wx.previewImage({ urls: [path] }) },
      again: () => Promise.resolve(this.replayThemeSession()).then((ok) => { if (!ok) tools.toast(this.data.themeRecordsError || '这一局暂时不能再玩') }),
      hint: () => this.openHelpPanel(),
      login: () => this.doRelogin(),
      update: () => { const m = wx.getUpdateManager(); m.onUpdateReady(() => m.applyUpdate()) },
      leave: () => this.goBackDetail(),
      toast: tools.toast,
    }
  },
  /** 开局那一掷以前不铺正文。true = 这次先别铺 */
  _diceHoldStory() {
    if (!this.data.dice.on || !this._diceP || this._diceEarly || (this._dice && this._dice.ready())) return false
    if (this.data.storyIntro.show) return true   // 还在出发页：切到后台再回来会重读一次，别在它底下开局
    if (!this.data.chapterFull) this.setData({ chapterFull: true, chapterParas: [] })
    if (!this._diceWant) { this._diceWant = true; this._diceLate = setTimeout(() => this._diceSlow(), WAIT); this._diceStart(0) }
    return true
  },
  /** 分包或服务器太慢：先让玩家读正文，骰子到了再开局 */
  _diceSlow() {
    if (!this.data.dice.on) return
    if (this._dice) { this._dice.late(); return }
    this._diceEarly = this._diceFresh = true
    this.setData({ 'dice.veil': false, 'dice.lock': false })
    this.openChapterFull()
  },
  /** 开场那一掷以后的第一次铺，按新开的一章算 */
  _diceOpenFresh() { const f = !!this._diceFresh; this._diceFresh = false; return f },
  _diceLaid() { if (this._dice) { this._dice.paint(); this._dicePicLink() } },
  _diceStopped() {
    if (!this._diceStage) return
    clearTimeout(this._diceT)
    this._diceT = setTimeout(() => { if (this._diceStage) this._diceStage.tell('stopped') }, 120)
  },
  /** 通关先等结尾那一掷和纪念卡 */
  _diceHoldFinish() { return !!this.data.dice && this.data.dice.on && !this._diceEnded && (!this._dice || this._dice.holds()) },
  _diceTail() { return this.data.dice.on && !!this._dice && (this.data.chapter || {}).ending && this._dice.tail() },
  /** 原来的结局章照讲；没有就直接到最后一屏 */
  _diceTale() {
    const end = () => { if (this._diceStage) this._diceStage.tell('ending-bottom') }
    // 没拿到不能当成没有：作者写的结局只在这里讲一次
    const lost = () => {
      if (this._playDisposed || !this.data.dice.on) return
      cyModal.show({ title: '没连上', content: '结局还没拿到', confirmText: '再试一次', cancelText: '先跳过', success: (r) => { if (this._playDisposed || !this.data.dice.on) return; if (r.confirm) this._diceTale(); else end() } })
    }
    req('/api/play/journey/ending', 'GET', { topicId: this.data.topicId, activityId: this.data.activityId || 0 }, undefined, true).then((r) => {
      if (!this.data.dice.on) return
      if (Number(r.code) !== 200) { lost(); return }
      const d = r.data, ch = d && (d.chapter || (d.story && d.story.chapter))
      if (!ch || !Array.isArray(ch.blocks) || !ch.blocks.length) { end(); return }
      this._playEndingChapter(Object.assign({}, ch, { chapterId: ch.id }), end)
    }, lost)
  },
  _diceFinish() {
    this._diceEnded = true
    this._lifeEndingShown = true
    this._lifeEndingShownScope = JSON.stringify([this._boundPlayOwner(), this._sessionKey(), String((this._routeState || {}).sessionId || '')])
    this.openFinish()
  },
  _diceOff() {
    const held = this.data.chapterFull && !this._diceEarly && !(this._dice && this._dice.ready())
    this._diceFree()
    this.setData({ dice: OFF })
    // 走完的人重进：进页时因为骰子跳过了自动打开通关，照原来的条件补上
    if (this.data.allDone && !this._diceEnded && finishShown.shouldAutoOpenFinish(this._finishShownKey, this._finishKey())) {
      if (this.data.storyIntro.show) this.setData({ 'storyIntro.show': false })   // 别让出发页垫在底下
      this.setData(held ? { screen: '', chapterFull: false } : { screen: '' })
      this.openFinish()
      return
    }
    if (held) { this._diceFresh = true; this.openChapterFull() }
  },
  _diceFree() {
    if (this._diceT) clearTimeout(this._diceT)
    if (this._diceLate) clearTimeout(this._diceLate)
    this._diceT = this._diceLate = null
    if (this._diceStage) this._diceStage.stop()
    if (this._dicePet) { this._dicePet.free(); this._diceTop.free(); this._dicePet = this._diceTop = null }
    this._diceStage = this._dice = this._diceP = null; this._diceWant = this._diceEarly = false
    if (live === this) live = null
  },
  // 倒下、立起：WebView 由 page-fall.wxs 画，Skyline 走共享变量
  _diceFallSky() {
    if (!skyOn(this)) return
    const { shared } = wx.worklet, { h, hz, f, look } = this.data.dice
    this._diceG = { p: shared(0), H: shared(h), hz: shared(hz), f: shared(f) }
    this.applyAnimatedStyle('.chfull__stage', PF.fallUpdater(this._diceG, look))
  },
  _diceTip(v) {
    const g = this._diceG
    if (!g) return
    const { timing, Easing } = wx.worklet, down = String(v).startsWith('down')
    if (!v || this.data.reducedMotion) { g.p.value = down ? 1 : 0; return }
    if (!down) g.p.value = 1
    g.p.value = timing(down ? 1 : 0, { duration: down ? PF.DOWN : PF.UP, easing: Easing.linear })
  },
  onPageFall() {},
  onDiceRun(e) { if (this._dice) this._dice.run(e.detail.run); if (this._dicePet) this._dicePet.run(e.detail.run) },
  onDiceView(e) { if (this._dice) this._dice.view(e.detail); if (this._dicePet) { this._diceTop.view(e.detail.scene, e.detail.step); this._dicePet.view(e.detail) } },
  onDicePage(e) { if (this._dice) this._dice.page(e.detail.type, e.detail.payload); if (this._dicePet) this._dicePet.page(e.detail.type, e.detail.payload) },
  /** 手指（touchstart / touchend）和顶栏上的几颗：open 进宠物模式、close 回故事、bag 背包 */
  onDicePet(e) { if (this._dicePet) this._dicePet[e.currentTarget.dataset.do || e.type](e) },
  // 滚了、走了：原来的照做，再告诉它
  _flowScroll: after('_flowScroll', 'scroll'), _onFlowLocation: after('_onFlowLocation', 'locate'), onWalkVoice: after('onWalkVoice', 'pill'),
  /** 返回：宠物模式开着就先回故事，再按一次才问要不要离开 */
  openLeaveConfirm() { if (this._dicePet && this._dicePet.back()) return; return leave.apply(this, arguments) },
  onDiceAct(e) { if (this._dice) this._dice.act(e.detail.type, e.detail.payload) },
  onDiceFeel(e) { if (this._diceKit) this._diceKit.haptic.play(e.detail.name) },
}
  return m
}

const all = (req, tools) => Object.assign(cover.methods((url, method, data) => req(url, method, data, undefined, true)), methods(req, tools))

module.exports = { STAGE, ping, methods: all, data: { dice: OFF } }
