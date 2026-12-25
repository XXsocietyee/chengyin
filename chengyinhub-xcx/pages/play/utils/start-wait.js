'use strict'
// 开了掷骰的主题点「开始任务」：先把开局发出去，故事、站点卡、弹窗原样留着，按钮里等（utils/act.js）；回来了才打开玩法。
// 开局是幂等的（服务端续用已有一局），所以没送到可以自己再发一次；回来的那份由 advanced-game 的 start() 接着用。
const act = require('../../../utils/act.js')
const toast = require('../../../utils/toast.js')
const qm = require('../../../utils/qm.js')   // 不从 getApp() 上取：真机把挂上去的函数包一层，tap、back 就没了
const key = (id) => 'task' + id
// 手机上（Skyline）开局一回来就把「正在开题」、玩法接手、换成题、收掉按钮的等待一口气写完，整个小程序会闪退。隔开写，从回来那一刻算起，毫秒
const CUT = { go: 12, kit: 36, going: 112 }

const methods = {
  /** 真机对照：diceOff 写 split 只拆三笔，late 只晚收 going，cut 两样都做；空着照原样 */
  _cutOpen() {
    const g = (getApp() || {}).globalData || {}, s = String(g.diceOff || '').split(','), on = (k) => s.indexOf(k) >= 0 || s.indexOf('cut') >= 0, h = g.offHit = g.offHit || {}
    this._cutAt = Date.now(); this._cutOn = { kit: on('split'), going: on('late') }
    if (on('split')) h.split = (h.split || 0) + 1; if (on('late')) h.late = (h.late || 0) + 1
    return !!this.data.sky && on('split')
  },
  /** 只给真机对照：diceOff 写 nogo（按钮晚收）、nohelp（提示面板晚写），start 回来 1.5 秒以后才写。true = 已经排好，这一次别写 */
  _lateWrite(k, f) {
    const g = (getApp() || {}).globalData || {}, left = (this._backAt || 0) + 1500 - Date.now()
    if (!this.data.sky || left <= 0 || String(g.diceOff || '').split(',').indexOf(k) < 0) return false
    const h = g.offHit = g.offHit || {}; h[k] = (h[k] || 0) + 1
    setTimeout(() => { if (!this._playDisposed) f() }, left)
    return true
  },
  /** 这一样还要等多少毫秒才能写 */
  _cutLeft(k) { return this.data.sky && this._cutAt && (this._cutOn || {})[k] ? Math.max(0, this._cutAt + CUT[k] - Date.now()) : 0 },
  /** go 打开玩法。true = 归这里管，等回来了再 go。story：go 里还会再走一遍 startGame，那一遍直接放行。auto：读到自己开的，不震 */
  _startWait(node, go, story, auto) {
    const g = this._advancedGameComponent(), id = String(node.nodeId)
    if (story) this._startGo = ''
    if (this._startGo === id) { this._startGo = ''; return false }
    if (!this.data.dice.on || this.data.isPreview || !node.hasAdvanced || this._advancedReadyNodeId === node.nodeId || !g || !g.open) return false
    if (this._startCmd === id) { act.run(this, key(id), {}); return true }   // 「开始任务」那条命令还没回来：晃一下
    const at = () => { const d = this.data; return JSON.stringify([this._playLoadEpoch, (d.chapter || {}).id, d.sheet.show && d.sheet.node.nodeId, d.kitStart.show && d.kitStart.nodeId, d.advancedPlay.show]) }
    const was = at()
    this._startId = id
    qm.tap()   // 只给真机对照：diceOff 写 mute
    act.run(this, key(id), { mute: !!auto, again: true, send: () => g.open(node), done: (r0) => { const then = (r) => {
      const g0 = (getApp() || {}).globalData || {}; if (g0.trailMark) g0.trailMark('back'); this._backAt = Date.now()
      if (this._playDisposed || this._startId !== id || at() !== was) return   // 关掉了、走开了、点了别的站
      if (r && r.refused) { toast(r.refused); return }
      if (this.data.kitStart.show) this.closeKitStart()
      if (story) this._startGo = id
      const show = () => this._diceSet({ opening: true })   // 题到以前玩法自己的面板不出
      const cut = /(^|,)(cut|split|late)(,|$)/.test(String(((getApp() || {}).globalData || {}).diceOff || ''))
      if (!cut && this._slow && this._slow(show, () => { if (!this._playDisposed) go() })) return
      show()
      if (!this._cutOpen()) { go(); return }
      setTimeout(() => { if (!this._playDisposed) go() }, CUT.go)
    }; qm.back(() => then(r0)) } })
    return true
  },
  /** 开始前还要先交一条命令的（通用局）：那一条也在按钮里等 */
  _startCmdWait(node, job) {
    const id = String(node.nodeId)
    if (!this.data.dice.on) return job
    this._startCmd = id
    act.run(this, key(id), { send: () => job.then((ok) => (ok === true ? {} : { netFail: true })) })
    const end = (ok) => { this._startCmd = ''; act.drop(this, key(id), ''); return ok }
    return job.then((ok) => { if (ok === true) end(); else this._startCmd = ''; return ok }, (e) => { this._startCmd = ''; throw e })
  },
  _startOpened() { if (this.data.dice && this.data.dice.opening) this._diceSet({ opening: false }) },
  _startBusy(id) { const a = (this._acts || {})[key(id)]; return !!a && !a.over },
}

module.exports = { methods }
