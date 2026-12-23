'use strict'
/* run-ball · 归零的恢复球。规则和接口：docs/delivery/dice-run/dice-iface.md 第 6、7、11、12 节。
   属性 show look pal run reduced data pet petName geo stub；事件 done / act{type,payload} / feel{name} / cue{who,do,args}。
   act 只有 heal{what,seq} 和 refresh{}：撞满是演出，run 里看到恢复了才 done。组件自己不发请求。
   方法 fail()：页面知道请求没成时叫一声；不叫也行，8 秒后自己转成「再点一下」。 */
const F = require('./engine/fields.js')
const { layout } = require('./engine/layout.js')
const { createGame } = require('./engine/game.js')
const { createPainter } = require('./engine/draw.js')
const { tiltOf, createShake } = require('./engine/sense.js')
const { skin } = require('./stub/skin.js')   // TODO 合并时换成 playrun/skins/
// 加速度计全小程序共用一份计数，放手才不会把故事里的硬币、骰子一起关掉
const { holdAccelerometer } = require('../../../../utils/play-shake.js')

const LABEL = { hp: '把心撞满', sta: '把体力撞满', all: '把心和体力撞满' }

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: Object, value: null },
    reduced: { type: Boolean, value: false },
    data: { type: Object, value: null },       // {marks:{bad, ok}}：这一路答错几次、一次答对的比例，画在球上
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    geo: { type: Object, value: null },        // {pet:{x,t,b,w,h}}，宠物真正站在哪（组件里的 css 像素）；不给就按原型的位置
    stub: { type: Boolean, value: false },
  },
  data: { on: false, vis: false, shake: '', aria: '', box: { top: 0, height: 0, k: 1 }, pose: { pet: '', act: '', say: false, text: '' }, paint: '' },
  observers: {
    show(v) { if (v) this._open(); else this._close() },
    run(r) {
      if (this._game && r && r.enabled === false) { this._finish(); return }   // 急停：什么都不留
      if (this._game) this._game.receipt(r); else if (this.data.show && this._ready) this._open()
    },
  },
  lifetimes: {
    attached() { this._ready = true; if (this.data.show) this._open() },
    detached() { this._ready = false; this._close() },
  },
  pageLifetimes: {
    hide() { this._away = true; this._pause() },
    show() { this._away = false; this._resume() },
  },
  methods: {
    fail() { if (this._game) this._game.fail() },

    _open() {
      if (!this._ready || this._job) return
      const job = F.job(this.data.run); if (!job) return
      const my = (this._job = { job })
      const sk = this.data.stub ? skin(this.data.look, this.data.pal) : null   // 替身只借主题的字色和底色
      this.setData({ paint: sk ? 'background:' + sk.ink + ';color:' + sk.bg : '', on: true, vis: false, shake: '', aria: this._label(job, job.parts.reduce((a, p) => a + p.n * job.hits, 0)) }, () => { if (this._job === my) this._mount(my, 0) })
    },
    _label(job, left) { return LABEL[job.what] + '，还差' + left + '下' },

    /** 先量场地，定好画布多高，再拿画布 */
    _mount(my, n) {
      this.createSelectorQuery().select('#field').boundingClientRect().exec((res) => {
        if (this._job !== my) return
        const r = res && res[0]
        if (!r || !r.width || !r.height) { if (n < 5) this._later(my, () => this._mount(my, n + 1)); else this._start(my, null, { left: 0, top: 0, width: 390, height: 844 }); return }
        let dpr = 2; try { dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2 } catch (e) { dpr = 2 }
        const lay = layout(r.width, r.height, dpr, my.job, this.data.geo && this.data.geo.pet)
        my.lay = lay
        this.setData({ box: { top: lay.canvas.top, height: lay.canvas.height, k: lay.k } }, () => {
          if (this._job !== my) return
          this.createSelectorQuery().select('#ball').fields({ node: true, size: true }).exec((q) => { if (this._job === my) this._start(my, q && q[0] && q[0].node, r) })
        })
      })
    },
    _later(my, fn) { this._t = setTimeout(() => { this._t = null; if (this._job === my) fn() }, 50) },

    _start(my, cv, rect) {
      const { job } = my, d = this.data, lay = my.lay || layout(rect.width, rect.height, 2, job, null)
      this._rect = rect
      const g = (this._game = createGame({ job, lay, reduced: d.reduced, seed: Date.now() % 1e9, emit: (k, v) => this._emit(k, v) }))
      let ctx = null; try { ctx = cv && cv.getContext('2d') } catch (e) { ctx = null }
      if (ctx) {
        cv.width = lay.canvas.pw; cv.height = lay.canvas.ph
        const makeCanvas = typeof wx.createOffscreenCanvas === 'function' ? (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null
        this._paint = createPainter({ ctx, lay, skin: skin(d.look, d.pal), marks: d.data && d.data.marks, makeCanvas })
      }
      const own = ctx && typeof cv.requestAnimationFrame === 'function'
      this._raf = own ? (fn) => cv.requestAnimationFrame(fn) : (fn) => setTimeout(() => fn(Date.now()), 33)
      this._caf = own ? (id) => cv.cancelAnimationFrame(id) : clearTimeout
      this._emit('cue', { who: 'page', do: 'quiet', args: [true] })   // 字先退下去
      this.setData({ vis: true })
      g.receipt(d.run)
      if (!ctx) g.giveUp()   // 画布起不来，不让人卡在这儿
      this._resume()
    },

    _emit(kind, v) {
      if (kind === 'feel') this.triggerEvent('feel', { name: v })
      else if (kind === 'act') this.triggerEvent('act', v)
      else if (kind === 'cue') { this.triggerEvent('cue', v); if (this.data.stub && v.who === 'pet') this._stub(v) }
      else if (kind === 'hit') { if (!this.data.reduced) this.setData({ shake: this.data.shake === 'a' ? 'b' : 'a' }) }
      else if (kind === 'count') this.setData({ aria: this._label(this._job.job, v) })
      else if (kind === 'bye') this.setData({ vis: false })
      else if (kind === 'done') this._finish()
    },
    _stub(v) {
      if (v.do === 'act') this.setData({ 'pose.pet': this.data.petName || this.data.pet, 'pose.act': v.args[0] })
      else if (v.do === 'say') this.setData({ 'pose.say': true, 'pose.text': v.args[0] })
      else if (v.do === 'hush') this.setData({ 'pose.say': false })
    },

    _frame(t) {
      this._id = null
      const g = this._game; if (!g || this._away) return
      const ms = this._last == null ? 16 : t - this._last; this._last = t
      g.tick(ms)
      if (this._game !== g) return   // 这一格里演完了
      if (this._paint) this._paint(g.view())
      this._id = this._raf(this._tick)
    },
    _resume() {
      if (!this._game || this._away || this._id != null) return
      if (!this._tick) this._tick = (t) => this._frame(t)
      this._last = null; this._listen()
      this._id = this._raf(this._tick)
    },
    _pause() {
      if (this._id != null && this._caf) this._caf(this._id)
      this._id = null; this._deaf()
      if (this._game) this._game.cancel()
    },

    /* 感应。先 start 再挂监听：安卓上先挂会按默认频率自己开起来，随后的 start 回 fail，整段读不到（真机 1219 z24） */
    _listen() {
      if (this._ears) return
      const ears = (this._ears = {}), g = this._game, feed = createShake()
      ears.release = holdAccelerometer(wx, (a) => {
        if (this._ears !== ears) return
        const v = feed(a, Date.now()); if (!v) return
        g.shake(v); if (!ears.tilted) g.tilt(v.tilt)   // 没有陀螺仪，就用重力的方向当倾斜
      })
      if (this.data.reduced || !['startDeviceMotionListening', 'stopDeviceMotionListening', 'onDeviceMotionChange', 'offDeviceMotionChange'].every((k) => typeof wx[k] === 'function')) return
      ears.tilt = (r) => { if (this._ears !== ears) return; const v = tiltOf(r); if (v) { ears.tilted = true; g.tilt(v) } }
      try { wx.startDeviceMotionListening({ interval: 'game', fail: () => {} }); wx.onDeviceMotionChange(ears.tilt) } catch (e) { /* 没有就用手 */ }
    },
    _deaf() {
      const ears = this._ears; if (!ears) return
      this._ears = null
      if (ears.release) ears.release()
      if (ears.tilt) {
        try { wx.offDeviceMotionChange(ears.tilt) } catch (e) { /* 已经没了 */ }
        try { wx.stopDeviceMotionListening({ fail: () => {} }) } catch (e) { /* 已经停了 */ }
      }
      if (this._game) this._game.tilt(null)
    },

    /** 演完：先收掉画面再说 done */
    _finish() { this._close(); this.triggerEvent('done') },
    _close() {
      const was = !!this._game
      if (this._t) { clearTimeout(this._t); this._t = null }
      this._pause(); this._game = this._paint = this._job = null
      if (was) this._emit('cue', { who: 'page', do: 'quiet', args: [false] })
      if (this.data.on && this._ready) this.setData({ on: false, vis: false })
    },

    /** 手指位置 → 设计像素。单指 */
    _pt(e) { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]); if (!t || !this._job || !this._job.lay) return null; const k = this._job.lay.k, r = this._rect; return [(t.clientX - r.left) / k, (t.clientY - r.top) / k] },
    onDown(e) { const p = this._pt(e); if (p && this._game && (!e.touches || e.touches.length < 2)) this._game.down(p[0], p[1], Date.now()) },
    onMove(e) { const p = this._pt(e); if (p && this._game) this._game.move(p[0], p[1], Date.now()) },
    onUp(e) { if (this._game && !(e.touches && e.touches.length)) this._game.up() },
    onCancel() { if (this._game) this._game.cancel() },
  },
})
