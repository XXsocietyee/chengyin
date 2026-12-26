'use strict'
// 开了掷骰的主题点「开始任务」：先把开局发出去，故事、站点卡、弹窗原样留着，按钮里等（utils/act.js）；回来了才打开玩法。
// 开局是幂等的（服务端续用已有一局），所以没送到可以自己再发一次；回来的那份由 advanced-game 的 start() 接着用。
const act = require('../../../utils/act.js')
const toast = require('../../../utils/toast.js')
const { waits } = require('./tap.js')   // 没开掷骰的：只在站点卡上按的那一下等，不震
const held = (page, id) => !!(page.data.dice && page.data.dice.on) || page._sheetPress === id && waits(page)   // 程序自己开的不等
const key = (id) => 'task' + id

const methods = {
  /** go 打开玩法。true = 归这里管，等回来了再 go。story：go 里还会再走一遍 startGame，那一遍直接放行。auto：读到自己开的，不震 */
  _startWait(node, go, story, auto) {
    const g = this._advancedGameComponent(), id = String(node.nodeId)
    if (story) this._startGo = ''
    if (this._startGo === id) { this._startGo = ''; return false }
    if (!held(this, id) || this.data.isPreview || !node.hasAdvanced || this._advancedReadyNodeId === node.nodeId || !g || !g.open) return false
    if (this._startCmd === id) { act.run(this, key(id), {}); return true }   // 「开始任务」那条命令还没回来：晃一下
    const at = () => { const d = this.data; return JSON.stringify([this._playLoadEpoch, (d.chapter || {}).id, d.sheet.show && d.sheet.node.nodeId, d.kitStart.show && d.kitStart.nodeId, d.advancedPlay.show]) }
    const was = at()
    this._startId = id
    act.run(this, key(id), { mute: !!auto || !this.data.dice.on, again: true, send: () => g.open(node), done: (r) => {
      if (this._playDisposed || this._startId !== id || at() !== was) return   // 关掉了、走开了、点了别的站
      if (r && r.refused) { toast(r.refused); return }
      if (this.data.kitStart.show) this.closeKitStart()
      if (story) this._startGo = id
      if (this.data.dice.on) this._diceSet({ opening: true })   // 题到以前玩法自己的面板不出
      go()
    } })
    return true
  },
  /** 开始前还要先交一条命令的（通用局）：那一条也在按钮里等 */
  _startCmdWait(node, job) {
    const id = String(node.nodeId)
    if (!held(this, id)) return job
    this._startCmd = id
    act.run(this, key(id), { mute: !this.data.dice.on, send: () => job.then((ok) => (ok === true ? {} : { netFail: true })) })
    const end = (ok) => { this._startCmd = ''; act.drop(this, key(id), ''); return ok }
    return job.then((ok) => { if (ok === true) end(); else this._startCmd = ''; return ok }, (e) => { this._startCmd = ''; throw e })
  },
  _startOpened() { if (this.data.dice && this.data.dice.opening) this._diceSet({ opening: false }) },
  _startBusy(id) { const a = (this._acts || {})[key(id)]; return !!a && !a.over },
}

module.exports = { methods }
