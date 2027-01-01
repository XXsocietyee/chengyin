'use strict'
// S337 单项真机对照。仅本页，云层与闪电不跟雨丝停。
function rain(page) {
  let delay, resume, turn = 0, pending = false
  function cancel() {
    turn++
    clearTimeout(delay)
    clearTimeout(resume)
    pending = false
    if (page.data.rainHeld && !page._playDisposed) page.setData({ rainHeld: false })
  }
  function before(name, ms, go) {
    if (pending) return
    const d = page.data, scene = d.dice.scene
    if (!['rain','pour'].includes(d.wfxKind) || d.wfxOff || d.reducedMotion) {
      console.info('[S337] no-rain', name)
      return go()
    }
    const id = ++turn
    pending = true
    clearTimeout(resume)
    page.setData({ rainHeld: true }, () => {
      if (id !== turn) return
      console.info('[S337] hold', name, d.wfxKind, Date.now())
      delay = setTimeout(() => {
        pending = false
        if (id !== turn || page._playDisposed || page._themeHidden || scene !== d.dice.scene) return cancel()
        console.info('[S337] start', name, Date.now())
        resume = setTimeout(() => {
          console.info('[S337] resume', name, Date.now())
          cancel()
        }, ms + 400)
        go()
      }, 100)
    })
    return true
  }
  return { before, cancel }
}

function choose() {
  const d = this.data
  if (this.renderer !== 'webview' || !d.dice?.on || d.dice.look !== 'survival' || d.carol ||
      !['develop','trial'].includes(wx.getAccountInfoSync?.()?.miniProgram?.envVersion)) return
  const itemList = ['0 原样', '甲 转场停雨', '乙 正文常驻', '丙 面板实底']
  wx.showActionSheet({ itemList, success: ({ tapIndex: n }) => {
    if (this._playDisposed) return
    this._rain?.cancel()
    this._rain = n === 1 ? rain(this) : null
    this.setData({ s337: n })
    console.info('[S337] mode', n, d.wfxKind, d.wfxDots?.length || 0)
    wx.showToast({title: itemList[n], icon:'none',duration:900})
  } })
}
module.exports = { choose }
