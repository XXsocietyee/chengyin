'use strict'
// 掷定以后，后面的正文可能换了（合同第 10 节 outcomeTags）：走现有的 loadData 重拉一次章节，骰子收起来再铺。由 dice-run.js 展开。
// 标签不下发，也没有字段说配没配。能掷的时候那份状态没有 ahead，就是第 10 节一样都没配：不重拉。重进时停在「要不要再掷」，还没见过能掷的那份，说不准，拉一次。
const { id } = require('./orient-score-view.js')
const AGAIN = 5000   // 没拉到：隔这么久以上，别的请求通了再拉

/** 两颗各自定了没有、输赢 */
const fixed = (run) => ['mid', 'end'].map((k) => (run[k] && run[k].final ? +!!run[k].ok : '')).join()

const methods = {
  /** 服务器给了新的一份。t：sid 哪一局 now 定成什么样 odds 配没配第 10 节 owe 还欠一次 from 从第几轮 loadData 起算数 at 上次什么时候拉的 */
  _taleRun(run) {
    if (!run || !run.enabled || !run.sessionId) return
    const sid = id(run.sessionId), now = fixed(run)
    let t = this._tale
    if (!t || t.sid !== sid) t = this._tale = { sid, now, odds: null, owe: false, from: 0, at: 0 }
    if (run.canRoll) t.odds = !!run.ahead
    if (now === t.now) return
    t.now = now
    if (t.odds === false) return
    t.owe = true; t.at = 0
    this._taleGet()
  },
  _taleGet() {
    const t = this._tale
    if (!t || !t.owe || this._playDisposed || Date.now() - t.at < AGAIN || (t.at && this._playLoadSettled !== this._playLoadStarted)) return
    if (!this._taleKeep) {   // 没拉到，手上的正文留着，不换成整页「加载失败」
      const keep = this._taleKeep = this._keepShownOnNetFail
      this._keepShownOnNetFail = (res) => keep.call(this, res) || !!(this._tale && this._tale.owe && !this.data.emptyTip && (this.data.nodes || []).length)
    }
    t.from = (this._playLoadEpoch || 0) + 1; t.at = Date.now()
    this.loadData(false)
  },
  /** /nodes 回来了：掷定以后才问的那一轮才算。断网看的副本不算 */
  _taleCame() { const t = this._tale; if (t && t.owe && t.from && this._playLoadEpoch >= t.from && !this._routeOfflineCopy) t.owe = false },
  /** 大骰子正飞回正文：先到的章节等它落好再铺 */
  _taleHold() {
    if (this._taleOn) return
    const on = this._taleOn = { due: false, go: this._orderBegin }
    this._orderBegin = () => { on.due = true }
  },
  _taleLet() {
    const on = this._taleOn
    if (!on) return
    this._taleOn = null; this._orderBegin = on.go
    if (on.due && !this._playDisposed) this._orderBegin()
  },
}

module.exports = { methods }
