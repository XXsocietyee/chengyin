'use strict'
/* 护照（subpackagePass/run-passport）给没开掷骰的城市路线、自由探索、以前走完的场次用。开了掷骰的在 dice-run.js；圣诞颂歌没有护照。
   这里只管归不归护照，打开和退路在 pages/playkit/utils/any-pass.js，打开以后在护照的分包里（lib/any-page.js）。
   openFinish 先问 _passFinish：true 就是护照接手了，完成面板不出。刚走完的等结局讲完再问，以前走完的一进来就问。
   first 刚走完：飞进来、盖章、合上，回票夹。seen 从票夹「查看记录」再进来：直接是翻开盖好章的那一页，合上回票夹。open 走到一半点顶上的「2/7」：合上回故事原来的位置。 */
const finishResult = require('./finish-result.js')
const book = require('./dice-book.js')

const off = (d) => d.carol || d.isPreview || d.isMock || !d.topicId || typeof require.async !== 'function'   // 基础库不认分包异步的也没有

const methods = (req) => ({
  /** 走完了没有、归不归护照。true = 接手了 */
  _passFinish() {
    const d = this.data
    if (off(d) || this._passSkip === this._finishKey() || (d.dice || {}).on || !(d.allDone || d.topicCompleted)) return false
    if (!this._passJob) { this._endRunSession(); this._passGo(this._passWalking ? 'first' : 'seen') }
    return true
  },
  /** 顶上的「2/7」：走到一半也能看 */
  onPassPill() {
    const d = this.data
    if ((d.dice || {}).on) this.onDiceBook()
    else if (!off(d) && !this._passJob) this._passGo(d.allDone || d.topicCompleted ? 'seen' : 'open')
  },
  _passGo(kind) {
    this._passJob = {}
    Promise.resolve().then(() => require.async('../../playkit/utils/any-pass.js')).then((m) => { if (!this._playDisposed) Object.assign(this, m.methods({ req, book, finishResult }))._passOpen(kind) }).catch(() => { this._passJob = null; if (kind !== 'open') this._passOld() })
  },
  /** 原来的完成面板。它自己要先讲结局，中间会再叫 openFinish，所以这次进来都照它走，下次进来再试护照 */
  _passOld() { if (this._passClose) this._passClose(); this._passSkip = this._finishKey(); this.openFinish() },
  /** 护照发来的 done、act、back、feel：都交给分包里那份 */
  onPass(e) { const job = this._passJob; if (job && job.kit) job.kit[e.type](this, job, e.detail) },
})

module.exports = { methods }   // data.pass 用到才有：圣诞颂歌和还没走完的，页面数据一处不多
