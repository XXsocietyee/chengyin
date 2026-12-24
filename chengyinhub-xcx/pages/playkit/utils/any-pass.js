'use strict'
/* 护照的打开和下不来时的退路，挂到故事页上（故事页那份 pages/play/utils/any-pass.js 只有「归不归护照」）。打开以后的在护照那个分包里（run-passport/lib/any-page.js）。
   护照分包点了才下，下着的时候盖加载层；下不来问要不要再试，不试就出原来的完成面板。 */
const loading = require('../../../utils/loading.js')
const cyModal = require('../../../utils/modal.js')
const toast = require('../../../utils/toast.js')

const TRIES = 3   // 打不开最多连着几次

const methods = (deps) => ({
  /** kind：first 刚走完，seen 看过的再进来，open 走到一半 */
  _passOpen(kind) {
    if (this._playDisposed) return
    if (kind === 'open' && !this.data.doneCount) { this._passJob = null; toast('走过一站就有护照'); return }
    const key = this._finishKey(), job = this._passJob = { kind, key, live: () => this._passJob === job && !this._playDisposed && key === this._finishKey() }
    const live = () => { loading.hide(); if (job.live()) return true; if (this._passJob === job) this._passJob = null; return false }
    loading.show('护照')
    Promise.resolve().then(() => require.async('../../../subpackagePass/run-passport/lib/any-page.js')).then((kit) => { job.kit = kit; return kit.read(this, job, deps) })
      .then((show) => { if (live()) show() }).catch(() => { if (live()) this._passFail() })
  },
  /** 护照打不开：再试，或者看原来的完成面板。连着 TRIES 次都不行就不再问，直接出完成面板 */
  _passFail() {
    const { kind } = this._passJob, content = '护照还没拿到', out = () => { if (kind !== 'open') this._passOld() }
    this._passClose()
    this._passMiss = (this._passMiss || 0) + 1
    if (this._passMiss >= TRIES) { this._passMiss = 0; toast(content); out(); return }
    cyModal.show({ title: '没连上', content, confirmText: '再试一次', cancelText: kind === 'open' ? '不看了' : '看记录', success: (r) => { if (this._playDisposed || this._passJob) return; if (r.confirm) this._passOpen(kind); else out() } })
  },
  _passClose() {
    const job = this._passJob
    this._passJob = null
    if (job && job.free) job.free()
    if (job && this.data.pass && !this._playDisposed) this.setData({ pass: null })
  },
  /** 原来的完成面板。同故事页那份，先把护照收了 */
  _passOld() { this._passClose(); this._passSkip = this._finishKey(); this.openFinish() },
})

/** 挂到故事页上，打开 */
const open = (page, kind, deps) => Object.assign(page, methods(deps))._passOpen(kind)

module.exports = { open }
