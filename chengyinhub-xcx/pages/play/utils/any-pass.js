'use strict'
/* 护照（subpackagePass/run-passport）给没开掷骰的城市路线、自由探索、以前走完的场次用。开了掷骰的走 dice-run.js；圣诞颂歌没有护照。
   openFinish 先问 _passFinish：true 就是护照接手了，完成面板不出。刚走完的等结局讲完再问，以前走完的一进来就问。
   刚走完：飞进来、盖章、合上，回票夹。从票夹「查看记录」再进来：直接是翻开盖好章的那一页，返回照原来「完成」那颗走。
   分包点了才下，下着的时候盖加载层；下不来问要不要再试，不试就出原来的完成面板。画面和数据都在那个分包里（lib/any.js），这里只管开关。 */
const loading = require('../../../utils/loading.js')
const cyModal = require('../../../utils/modal.js')
const toast = require('../../../utils/toast.js')
const { haptic } = require('../../../utils/motion.js')
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js')

const READ_WAIT = 2500        // 战报、背包最多等这么久，没到就不带它
const MOUNT_WAIT = 8000       // 护照这么久还没挂上，算打不开
const AGAIN = [1000, 2000, 4000]   // 票夹的分包没取到，隔这么久自己再取
const OFF = { on: false }
const HEAVY = { stamp: 'heavy', slam: 'medium', snap: 'medium', take: 'medium' }

const methods = (req) => ({
  /** 走完了没有、归不归护照。true = 接手了 */
  _passFinish() {
    const d = this.data
    if (this._passSkip || d.carol || d.isPreview || d.isMock || !d.topicId || (d.dice || {}).on || !(d.allDone || d.topicCompleted)) return false
    if (typeof require.async !== 'function') return false   // 基础库不认分包异步
    if (!this._passJob) { this._endRunSession(); this._passOpen(this._passWalking ? 'first' : 'seen') }
    return true
  },
  /** kind：first 刚走完，seen 看过的再进来 */
  _passOpen(kind) {
    const key = this._finishKey(), job = this._passJob = { kind, key }
    const live = () => this._passJob === job && !this._playDisposed && key === this._finishKey()
    const drop = () => { if (this._passJob === job) this._passJob = null }
    loading.show('护照')
    const up = Promise.all([Promise.resolve().then(() => require.async('../../../subpackagePass/run-passport/lib/any.js')), this._passSoon(this.loadFinishResult({})), this._passBag(), this._passEnding()])
    up.then(([kit, report, , ending]) => {
      loading.hide()
      if (!live()) { drop(); return }
      const trip = kit.tripOf(this.data, { id: (this._routeState || {}).sessionId, ending, report })
      if (!trip) { this._passOld(); return }
      job.kit = kit
      const seen = kind === 'seen', data = { trips: [trip], seen }
      if (seen) data.actions = [{ type: 'share', text: '分享' }]
      else {
        job.wallet = kit.createWallet({ page: this, send: (url, method, q) => req(url, method, q, undefined, true), put: (ticket) => { data.ticket = ticket; if (this._passJob === job && (this.data.pass || OFF).on) this.setData({ 'pass.data.ticket': ticket }) } })
        data.road = { ok: false }
        job.wallet.ready()
      }
      this._finishShownKey = key
      if (!seen) this._passRoad(job, 0)
      this.setData({ pass: Object.assign({ on: true, data }, kit.passLook(this._look)) }, () => {
        this._fbRunFinish()
        job.mount = setTimeout(() => { const c = live() && this.selectComponent('#passBook'); if (live() && !(c && c.marks)) this._passFail() }, MOUNT_WAIT)
      })
    }).catch(() => { loading.hide(); if (live()) this._passFail(); else drop() })
  },
  /** 背包还没读到就读一次；读到了直接用手上的 */
  _passBag() { return (this.data.themeBag || {}).sessionId ? null : this._passSoon(this.refreshThemeBackpack()) },
  _passSoon(p) { return Promise.race([Promise.resolve(p).catch(() => null), new Promise((f) => setTimeout(() => f(null), READ_WAIT))]) },
  /** 结局那句。刚走完的讲结局时读过了；从票夹直接进来的读一次 */
  _passEnding() {
    const say = (m) => (m && (m.summary || m.title)) || ''
    return this._lifeEndingMeta ? say(this._lifeEndingMeta) : this._passSoon(this._diceEndAsk().then((r) => { this._diceEndSoon = null; return r && Number(r.code) === 200 ? say(r.data) : '' }))
  },
  /** 护照打不开：再试，或者看原来的完成面板 */
  _passFail() {
    const { kind } = this._passJob
    this._passClose()
    cyModal.show({ title: '没连上', content: '护照还没拿到', confirmText: '再试一次', cancelText: '看记录', success: (r) => { if (this._playDisposed || this._passJob) return; if (r.confirm) this._passOpen(kind); else this._passOld() } })
  },
  /** 原来的完成面板。它自己要先讲结局，中间会再叫 openFinish，所以这次进来都照它走，下次进来再试护照 */
  _passOld() { this._passClose(); this._passSkip = true; this.openFinish() },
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
  /** 合上了：把票交给票夹，换页。护照盖到页面真的换走 */
  onPassDone() {
    const job = this._passJob
    if (!job || job.home) return
    if (job.kind !== 'first') { this.onPassBack(); return }
    job.home = true
    this._passWalking = false
    this._markFinSeen()
    releaseNativeBackGuards(() => job.kit.back(this.data, job.wallet.hand(this._boundPlayOwner())).catch(() => { job.home = false; if (this._passJob === job) this.setData({ 'pass.data.road': { ok: true, again: true } }) }))
  },
  onPassAct(e) {
    const { type, path } = e.detail, job = this._passJob
    if (type === 'back') this.onPassBack()
    else if (type === 'share') { if (wx.showShareImageMenu) wx.showShareImageMenu({ path, fail: () => {} }); else wx.previewImage({ urls: [path] }) }
    else if (type === 'share-failed') toast('没画好，再试一次')
    else if (type === 'wallet-again' && job) { this.setData({ 'pass.data.road': { ok: !!(job.road || {}).ok } }); if ((job.road || {}).ok) this.onPassDone(); else this._passRoad(job, 0) }
  },
  /** 返回：收起来，照完成面板「完成」那颗走（有故事的回故事里回看，没有的离开） */
  onPassBack() {
    const job = this._passJob
    if (!job || job.home) return
    this._passWalking = false
    this._markFinSeen()
    this._passClose()
    this.closeFinish()
  },
  onPassFeel(e) { haptic({ type: HEAVY[e.detail.name] || 'light', reducedMotion: this.data.reducedMotion }) },
})

module.exports = { methods }   // data.pass 用到才有：圣诞颂歌和还没走完的，页面数据一处不多
