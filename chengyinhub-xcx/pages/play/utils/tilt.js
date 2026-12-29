'use strict'
/**
 * AUDIT-PLAY 2.3 / 5.2(业主 2026-12-09 同意陀螺仪):手机怎么拿,阅读面就怎么倾(原型 fx.js:3-5 TILT/GR、73-77 heroTilt、44 漂浮物侧向重力)。
 *   wx.onDeviceMotionChange 的 gamma / beta 折成 -1..1(gamma/25、(beta-50)/25,原型同式),变了且距上次至少 TILT_MS
 *   才 setData 一个 "x,y" 目标;视图层 story-lines.wxs 每帧往它插 0.06(原型 GR),倾章节图、挪各层背景、给漂浮物侧向重力。
 *   减弱动态 / 没有外观 / 切后台 / 离开故事流时不听。
 */
const { untilLeft } = require('./play-boot.js')
const TILT_MS = 250
const PF = require('./perf-flags.js')
const clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v)

/** 一次读数 → 目标倾角(原型 fx.js:5 TILT:gamma/25、(beta-50)/25,夹在 -1..1)。
 *  平滑在消费方每帧做(原型 tickGrav:GR 每帧往 TILT 插 0.06):视图层 story-lines.wxs、画布 proto-world.draw。 */
function target(res) {
  return { x: clamp((Number(res && res.gamma) || 0) / 25), y: clamp(((Number(res && res.beta) || 50) - 50) / 25) }
}
const fmt = (g) => g.x.toFixed(1) + ',' + g.y.toFixed(1)

const methods = {
  _tiltStart() {
    if (this._playLeft || this._playDisposed) return   // onShow 先重开传感器，随后才复位 _themeHidden
    if (this.data.reducedMotion || !this.data.lookOn || !this.data.chapterFull || this.data.carol) return
    if (PF.has('tilt')) return
    if (this._lowBat) return   // r17-L33:低电量不开陀螺仪
    if (typeof wx === 'undefined' || typeof wx.onDeviceMotionChange !== 'function' || typeof wx.startDeviceMotionListening !== 'function') return
    // 已在听:只再开一次传感器(章节门 chapter-flip 收起时会 stopDeviceMotionListening,回到阅读面要重新开)
    if (this._tiltCb) { wx.startDeviceMotionListening({ interval: 'ui', fail: () => {} }); return }
    this._tiltRaw = { x: 0, y: 0 }
    this._tiltAt = -TILT_MS
    const cb = this._tiltCb = untilLeft(this, (res) => {
      if (this._tiltCb !== cb || this._playLeft || this._themeHidden) return
      if (this._playDisposed || this.data.reducedMotion || !this.data.chapterFull) { this._tiltStop(); return }
      if ((this.data.dice || {}).calm) return   // 背后已经歇下：手里轻轻晃不叫醒整页重铺，碰一下屏幕再跟
      this._tiltRaw = target(res)   // 星场画布(play-look _protoWorldFrame)每帧读
      const now = Date.now(), s = fmt(this._tiltRaw)
      if (now - this._tiltAt < TILT_MS || s === this.data.tilt) return
      this._tiltAt = now
      this.setData({ tilt: s })
      if (this._skyTilt) this._skyTilt(s)   // Skyline:WXS 不插值,目标交给 worklet 共享变量(story-sky.js)
    })
    wx.onDeviceMotionChange(this._tiltCb)
    wx.startDeviceMotionListening({ interval: 'ui', fail: untilLeft(this, () => { if (this._tiltCb === cb) this._tiltStop() }) })
  },
  _tiltStop() {
    if (!this._tiltCb) return
    try { if (typeof wx.offDeviceMotionChange === 'function') wx.offDeviceMotionChange(this._tiltCb) } catch (e) {}
    try { wx.stopDeviceMotionListening({ fail: () => {} }) } catch (e) {}
    this._tiltCb = null
    this._tiltRaw = null
    if (this.data.tilt && this.data.tilt !== '0.0,0.0' && !this._playDisposed) this.setData({ tilt: '' })
    if (this._skyTilt) this._skyTilt('')
  },
}

module.exports = { methods, data: { tilt: '', lookDepth: [0, 0] }, target, fmt, TILT_MS }
