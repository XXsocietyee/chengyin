'use strict'
/* 护照（subpackagePass/run-passport）给没开掷骰的城市路线、自由探索、以前走完的场次用；开了掷骰、还没走完的也从这里看。开了掷骰走完的在 dice-run.js；圣诞颂歌没有护照。
   openFinish 先问 _passFinish：true 就是护照接手了，完成面板不出。刚走完的等结局讲完再问，以前走完的一进来就问。
   first 刚走完：飞进来、盖章、合上，回票夹。seen 从票夹「查看记录」再进来：直接是翻开盖好章的那一页，合上回票夹。open 走到一半点顶上的「2/7」：合上回故事原来的位置。
   这里只有开关和下不来时的退路，打开以后的都在护照那个分包里（lib/any-page.js）：点了才下，下着的时候盖加载层；下不来问要不要再试，不试就出原来的完成面板。 */
const finishResult = require('./finish-result.js')
const book = require('./dice-book.js')
const loading = require('../../../utils/loading.js')
const cyModal = require('../../../utils/modal.js')
const toast = require('../../../utils/toast.js')

const TRIES = 3   // 打不开最多连着几次
const off = (d) => d.carol || d.isPreview || d.isMock || !d.topicId || typeof require.async !== 'function'   // 基础库不认分包异步的也没有

const methods = (req) => ({
  /** 走完了没有、归不归护照。true = 接手了 */
  _passFinish() {
    const d = this.data
    if (off(d) || this._passSkip === this._finishKey() || (d.dice || {}).on || !(d.allDone || d.topicCompleted)) return false
    if (!this._passJob) { this._endRunSession(); this._passOpen(this._passWalking ? 'first' : 'seen') }
    return true
  },
  /** 顶上的「2/7」：走到一半也能看 */
  onPassPill() {
    const d = this.data, dice = d.dice || {}
    if (off(d) || this._passJob || (dice.on && dice.scene !== 'story')) return
    if (!d.doneCount) { toast('走过一站就有护照'); return }
    this._passOpen((d.allDone || d.topicCompleted) && !dice.on ? 'seen' : 'open')
  },
  _passOpen(kind) {
    const key = this._finishKey(), job = this._passJob = { kind, key, live: () => this._passJob === job && !this._playDisposed && key === this._finishKey() }
    const live = () => { loading.hide(); if (job.live()) return true; if (this._passJob === job) this._passJob = null }
    loading.show('护照')
    Promise.resolve().then(() => require.async('../../../subpackagePass/run-passport/lib/any-page.js')).then((kit) => { job.kit = kit; return kit.read(this, job, { req, book, finishResult }) })
      .then((show) => { if (live()) show() }).catch(() => { if (live()) this._passFail() })
  },
  /** 护照打不开：再试，或者看原来的完成面板。连着 TRIES 次都不行就不再问，直接出完成面板 */
  _passFail() {
    const { kind } = this._passJob, content = '护照还没拿到', out = () => kind === 'open' || this._passOld()
    this._passClose()
    this._passMiss = (this._passMiss || 0) + 1
    if (this._passMiss >= TRIES) { this._passMiss = 0; toast(content); out(); return }
    cyModal.show({ title: '没连上', content, confirmText: '再试一次', cancelText: kind === 'open' ? '不看了' : '看记录', success: (r) => { if (this._playDisposed || this._passJob) return; if (r.confirm) this._passOpen(kind); else out() } })
  },
  /** 原来的完成面板。它自己要先讲结局，中间会再叫 openFinish，所以这次进来都照它走，下次进来再试护照 */
  _passOld() { this._passClose(); this._passSkip = this._finishKey(); this.openFinish() },
  _passClose() {
    const job = this._passJob
    this._passJob = null
    if (job && job.free) job.free()
    if (job && this.data.pass && !this._playDisposed) this.setData({ pass: null })
  },
  /** 完成面板是从护照的「回到路线」开的：关掉回到护照。true = 接住了 */
  _passAgain() {
    if (!this._passBack || this._passBack !== this._finishKey()) return false
    this._passBack = this._passSkip = ''
    this._hideFinish(() => this._passOpen('seen'))
    return true
  },
  /** 护照发来的 done、act、back、feel：都交给分包里那份 */
  onPass(e) { const job = this._passJob; if (job && job.kit) job.kit[e.type](this, job, e.detail) },
})

module.exports = { methods }   // data.pass 用到才有：圣诞颂歌和还没走完的，页面数据一处不多
