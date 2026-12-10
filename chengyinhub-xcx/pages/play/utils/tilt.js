'use strict'
/**
 * AUDIT-PLAY 2.3 / 5.2(业主 2026-12-09 同意陀螺仪):手机怎么拿,阅读面就怎么倾(原型 fx.js:3-5 TILT/GR、73-77 heroTilt、44 漂浮物侧向重力)。
 *   wx.onDeviceMotionChange 的 gamma / beta 折成 -1..1(gamma/25、(beta-50)/25,原型同式),逻辑层先低通,
 *   变化够大且距上次至少 TILT_MS 才 setData 一个 "x,y" 字符串;视图层 story-lines.wxs 拿它倾章节图、给漂浮物侧向重力。
 *   减弱动态 / 没有外观 / 切后台 / 离开故事流时不听。
 */
const TILT_MS = 100
const clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v)

/** 一次读数 → 新的平滑值;原型每帧 lerp .06,这里按约 60ms 一次读数折成 .3 */
function smooth(prev, res) {
  const x = clamp((Number(res && res.gamma) || 0) / 25), y = clamp(((Number(res && res.beta) || 50) - 50) / 25)
  return { x: prev.x + (x - prev.x) * 0.3, y: prev.y + (y - prev.y) * 0.3 }
}
const fmt = (g) => g.x.toFixed(2) + ',' + g.y.toFixed(2)

const methods = {
  _tiltStart() {
    if (this.data.reducedMotion || !this.data.lookOn || !this.data.chapterFull) return
    if (typeof wx === 'undefined' || typeof wx.onDeviceMotionChange !== 'function' || typeof wx.startDeviceMotionListening !== 'function') return
    // 已在听:只再开一次传感器(章节门 chapter-flip 收起时会 stopDeviceMotionListening,回到阅读面要重新开)
    if (this._tiltCb) { wx.startDeviceMotionListening({ interval: 'ui', fail: () => {} }); return }
    this._tiltG = { x: 0, y: 0 }
    this._tiltAt = -TILT_MS
    this._tiltCb = (res) => {
      if (this._playDisposed || this.data.reducedMotion || !this.data.chapterFull) { this._tiltStop(); return }
      this._tiltG = smooth(this._tiltG, res)
      const now = Date.now(), s = fmt(this._tiltG)
      if (now - this._tiltAt < TILT_MS || s === this.data.tilt) return
      this._tiltAt = now
      this.setData({ tilt: s })
    }
    wx.onDeviceMotionChange(this._tiltCb)
    wx.startDeviceMotionListening({ interval: 'ui', fail: () => this._tiltStop() })
  },
  _tiltStop() {
    if (!this._tiltCb) return
    try { if (typeof wx.offDeviceMotionChange === 'function') wx.offDeviceMotionChange(this._tiltCb) } catch (e) {}
    try { wx.stopDeviceMotionListening({ fail: () => {} }) } catch (e) {}
    this._tiltCb = null
    if (this.data.tilt && this.data.tilt !== '0.00,0.00' && !this._playDisposed) this.setData({ tilt: '' })
  },
}

module.exports = { methods, data: { tilt: '' }, smooth, fmt, TILT_MS }
