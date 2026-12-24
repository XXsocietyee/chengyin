'use strict'
// 开了掷骰的主题读故事时多出来的那几件：支线那句飞回正文。分包到了就混进故事页（dice-run.js _diceGot），没开掷骰的不取、不混。
const SIDE_TOP = 156      // 做完回来，这一块停在离顶多少（网页 kit/core.js done）
const PAD = 12            // 成品图里第一行字上面空着的（q-story/index.js over）

module.exports = {
  /** 左上角、左边缘侧滑、安卓返回键都到 openLeaveConfirm，先问这里。支线的题开着：收题，正文还停在点开时那一行；选到第几步服务器记着，再点接着做。true = 接住了，不问离开 */
  _sideBack() {
    const d = this.data.dice
    if (!d.on || d.scene !== 'quiz' || !d.side && !(d.past && d.past.side) || (this._quizNow && this._quizNow.stop)) return false
    this._diceTell('question-close')
    return true
  },
  /** 支线那句写好了，题还盖着：把故事停到那一块，量出那句在哪，外壳照着飞。量不到就不给，外壳用自己的老位置 */
  _sideHome(said, cb, again) {
    const c = this.selectComponent('#diceSide'), W = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth
    if (!c || !c.where) return
    c.where().then((r) => {
      if (this._playDisposed) return
      if (!r) { if (!(again > 4)) setTimeout(() => this._sideHome(said, cb, (again || 0) + 1), 120); return }   // 服务器那份还没铺进来
      const give = (dy) => cb({ x: r.x - (W < 350 ? 20 : 28), y: r.y - dy - PAD, w: W })
      const far = r.top - Math.max(SIDE_TOP, ((this.data.chrome || {}).contentTop || 0) + 24)
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !box.node || !box.node.scrollTo || Math.abs(far) < 2 || again === 9) { give(0); return }
        box.node.scrollTo({ top: Math.max(0, Math.round(box.scrollTop + far)), animated: false })
        setTimeout(() => this._sideHome(said, cb, 9), 60)   // 到底了滚不够，或者这台手机这时不肯滚：按实际停下的地方再量一次
      })
    })
  },
}
