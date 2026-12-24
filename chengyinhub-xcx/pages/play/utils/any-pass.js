'use strict'
/* 护照（subpackagePass/run-passport）给没开掷骰的城市路线、自由探索、以前走完的场次用；开了掷骰、还没走完的也从这里看。开了掷骰走完的在 dice-run.js；圣诞颂歌没有护照。
   openFinish 先问 _passFinish：true 就是护照接手了，完成面板不出。刚走完的等结局讲完再问，以前走完的一进来就问。
   first 刚走完：飞进来、盖章、合上，回票夹。seen 从票夹「查看记录」再进来：直接是翻开盖好章的那一页，合上回票夹。open 走到一半点顶上的「2/7」：合上回故事原来的位置。
   分包点了才下，下着的时候盖加载层；下不来问要不要再试，不试就出原来的完成面板。画面和数据都在那个分包里（lib/any.js），这里只管开关。 */
const finishResult = require('./finish-result.js')
const book = require('./dice-book.js')
const loading = require('../../../utils/loading.js')
const cyModal = require('../../../utils/modal.js')
const toast = require('../../../utils/toast.js')
const { haptic } = require('../../../utils/motion.js')
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js')

const READ_WAIT = 2500        // 战报、背包最多等这么久，没到就不带它
const MOUNT_WAIT = 8000       // 护照这么久还没挂上，算打不开
const AGAIN = [1000, 2000, 4000]   // 票夹的分包没取到，隔这么久自己再取
const TRIES = 3               // 打不开最多连着几次
const OFF = { on: false }
const HEAVY = { stamp: 'heavy', slam: 'medium', snap: 'medium', take: 'medium' }

const methods = (req) => ({
  /** 走完了没有、归不归护照。true = 接手了 */
  _passFinish() {
    const d = this.data
    if (this._passSkip === this._finishKey() || d.carol || d.isPreview || d.isMock || !d.topicId || (d.dice || {}).on || !(d.allDone || d.topicCompleted)) return false
    if (typeof require.async !== 'function') return false   // 基础库不认分包异步
    if (!this._passJob) { this._endRunSession(); this._passOpen(this._passWalking ? 'first' : 'seen') }
    return true
  },
  /** 顶上的「2/7」：走到一半也能看 */
  onPassPill() {
    const d = this.data, dice = d.dice || {}
    if (d.carol || d.isPreview || d.isMock || !d.topicId || this._passJob || typeof require.async !== 'function' || (dice.on && dice.scene !== 'story')) return
    if (!(d.nodes || []).some((n) => n && n.done)) { toast('走过一站就有护照'); return }
    this._passOpen((d.allDone || d.topicCompleted) && !dice.on ? 'seen' : 'open')
  },
  /** kind：first 刚走完，seen 看过的再进来，open 走到一半 */
  _passOpen(kind) {
    const key = this._finishKey(), job = this._passJob = { kind, key }
    const live = () => this._passJob === job && !this._playDisposed && key === this._finishKey()
    const drop = () => { if (this._passJob === job) this._passJob = null }
    loading.show('护照')
    const up = Promise.all([Promise.resolve().then(() => require.async('../../../subpackagePass/run-passport/lib/any.js')), this._passSoon(this.loadFinishResult({})), this._passBag(), kind === 'open' ? null : this._passEnding()])
    up.then(([kit, report, , end]) => {
      loading.hide()
      if (!live()) { drop(); return }
      const half = kind === 'open', seen = kind !== 'first', trip = kit.tripOf(this.data, this._passFacts(end, report, half))
      if (!trip) { if (half) this._passClose(); else this._passOld(); return }
      job.kit = kit
      const data = { trips: [trip], seen, column: true, road: { ok: half } }
      if (seen) data.actions = half ? [] : [{ type: 'share', text: '分享' }, { type: 'route', text: '回到路线' }]
      if (!half) {
        job.wallet = kit.createWallet({ page: this, send: (url, method, q) => req(url, method, q, undefined, true), put: (ticket) => { data.ticket = ticket; if (this._passJob === job && (this.data.pass || OFF).on) this.setData({ 'pass.data.ticket': ticket }) } })
        job.wallet.ready()
        this._passRoad(job, 0)
      }
      if (!half) this._finishShownKey = key
      this.setData({ pass: Object.assign({ on: true, data }, kit.passLook(this._look)) }, () => {
        if (!half) { this._fbRunFinish(); this._passCard(job, trip) }
        job.mount = setTimeout(() => { const c = live() && this.selectComponent('#passBook'); if (!live()) return; if (c && c.marks) this._passMiss = 0; else this._passFail() }, MOUNT_WAIT)
      })
    }).catch(() => { loading.hide(); if (live()) this._passFail(); else drop() })
  },
  /** 背包还没读到就读一次；读到了直接用手上的 */
  _passBag() { return (this.data.themeBag || {}).sessionId ? null : this._passSoon(this.refreshThemeBackpack()) },
  _passSoon(p) { return Promise.race([Promise.resolve(p).catch(() => null), new Promise((f) => setTimeout(() => f(null), READ_WAIT))]) },
  /** 结局那句和结局徽章。刚走完的讲结局时读过了；从票夹直接进来的读一次 */
  _passEnding() {
    if (this._lifeEndingMeta) return { ...this._lifeEndingMeta, badge: this._endingBadge }
    return this._passSoon(this._diceEndAsk().then((r) => { this._diceEndSoon = null; return r && Number(r.code) === 200 ? r.data : null }))
  },
  /** 数、得到的：和掷骰那本同一份（dice-book.js）。用时先认战报的 */
  _passFacts(end, report, half) {
    const timing = finishResult.reportTiming(report), run = (this.data.dice || {}).on ? (this._runPanels || {}).run : null
    if (!half && timing && timing.elapsedSeconds > 0) { this._reportElapsed = timing.elapsedSeconds; this._reportElapsedKey = this._finishKey() }
    if (end) this._endingBadge = end.badge || null
    return { half, report, run, id: (this._routeState || {}).sessionId, ending: (end || {}).summary || (end || {}).title || '', sum: book.sumOf(this, run), got: book.gotOf(this, ((report || {}).rewards || {}).nodes) }
  },
  /** 路线卡要现画，晚几秒补进护照；画不成那一页就不出 */
  _passCard(job, trip) {
    book.cardOf(this, trip.sum || {}, trip.ending).then((url) => { if (url && this._passJob === job && (this.data.pass || OFF).on) this.setData({ 'pass.data.trips': [Object.assign({}, trip, { card: { url, title: trip.route } })] }) })
  },
  /** 护照打不开：再试，或者看原来的完成面板。连着 TRIES 次都不行就不再问，直接出完成面板 */
  _passFail() {
    const { kind } = this._passJob
    this._passClose()
    this._passMiss = (this._passMiss || 0) + 1
    if (this._passMiss >= TRIES) { this._passMiss = 0; if (kind === 'open') toast('护照还没拿到'); else this._passOld(); return }
    cyModal.show({ title: '没连上', content: '护照还没拿到', confirmText: '再试一次', cancelText: kind === 'open' ? '不看了' : '看记录', success: (r) => { if (this._playDisposed || this._passJob) return; if (r.confirm) this._passOpen(kind); else if (kind !== 'open') this._passOld() } })
  },
  /** 原来的完成面板。它自己要先讲结局，中间会再叫 openFinish，所以这次进来都照它走，下次进来再试护照 */
  _passOld() { this._passClose(); this._passSkip = this._finishKey(); this.openFinish() },
  _passClose() {
    const job = this._passJob
    this._passJob = null
    if (!job) return
    clearTimeout(job.mount); clearTimeout(job.retry)
    if (job.wallet) job.wallet.free()
    if ((this.data.pass || OFF).on && !this._playDisposed) this.setData({ pass: OFF })
  },
  /** 回票夹要的分包先下着，没下完护照停在合好的封面上 */
  _passRoad(job, n) {
    const tell = (road) => { if (this._passJob === job && !this._playDisposed) this.setData({ 'pass.data.road': road }); job.road = road }
    require.async('../../../subpackageMember/utils/pay-fail-text.js').then(() => tell({ ok: true }), () => {
      if (this._passJob !== job || this._playDisposed) return
      if (n < AGAIN.length) job.retry = setTimeout(() => this._passRoad(job, n + 1), AGAIN[n]); else tell({ ok: false, again: true })
    })
  },
  /** 合上了：走到一半的回故事；走完的把票交给票夹，换页，护照盖到页面真的换走 */
  onPassDone() {
    const job = this._passJob
    if (!job || job.home) return
    if (job.kind === 'open') { this._passClose(); return }
    job.home = true
    this._passWalking = false
    this._markFinSeen()
    releaseNativeBackGuards(() => job.kit.back(this.data, job.wallet.hand(this._boundPlayOwner())).catch(() => { job.home = false; if (this._passJob === job) this.setData({ 'pass.data.road': { ok: true, again: true } }) }))
  },
  onPassAct(e) {
    const { type, path } = e.detail, job = this._passJob
    if (type === 'back' || type === 'close') this.onPassDone()   // 书自己合好了才说；close 是走到一半的那本
    else if (type === 'route') this._passRoute()
    else if (type === 'save') { if (path) this._saveToAlbum(path, () => !this._playDisposed) }
    else if (type === 'share') { if (wx.showShareImageMenu) wx.showShareImageMenu({ path, fail: () => {} }); else wx.previewImage({ urls: [path] }) }
    else if (type === 'share-failed') toast('没画好，再试一次')
    else if (type === 'wallet-again' && job) { this.setData({ 'pass.data.road': { ok: !!(job.road || {}).ok } }); if ((job.road || {}).ok) this.onPassDone(); else this._passRoad(job, 0) }
  },
  /** 手机自己的返回：看过的、走到一半的和左上角那颗一样，合上再走；正演着的收起来，回故事最后 */
  onPassBack() {
    const job = this._passJob, book = job && this.selectComponent('#passBook')
    if (!job || job.home) return
    if (job.kind !== 'first') { if (book && book.data.leaving) return; if (book && book.onAct) book.onAct({ currentTarget: { dataset: { type: 'back' } } }); else this.onPassDone(); return }
    this._passLeave()
  },
  /** 「回到路线」：打开原来那块完成面板，关掉回到护照（closeFinish 先问 _passAgain）。自由探索的地点就在底下，收起来就是，面板从卡包上那条横幅开 */
  _passRoute() {
    this._markFinSeen()
    if (Number(this.data.mode) === 2) { this._passSkip = this._finishKey(); this._passLeave(); return }
    this._passBack = this._finishKey()
    this._passOld()
  },
  _passAgain() {
    if (!this._passBack || this._passBack !== this._finishKey()) return false
    this._passBack = this._passSkip = ''
    this._hideFinish(() => this._passOpen('seen'))
    return true
  },
  /** 收起来，留在这条路线：城市路线回故事里回看，自由探索就在底下 */
  _passLeave() {
    this._passWalking = false
    this._markFinSeen()
    this._passClose()
    if (Number(this.data.mode) !== 2) this.closeFinish()
  },
  onPassFeel(e) { haptic({ type: HEAVY[e.detail.name] || 'light', reducedMotion: this.data.reducedMotion }) },
})

module.exports = { methods }   // data.pass 用到才有：圣诞颂歌和还没走完的，页面数据一处不多
