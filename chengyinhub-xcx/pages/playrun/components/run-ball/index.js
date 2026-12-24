'use strict'
/* run-ball · 归零的恢复球。规则和接口：docs/delivery/dice-run/dice-iface.md 第 6、7、11、12 节。
   属性 show look pal run reduced data pet petName geo；事件 done / act{type,payload} / feel{name} / cue{who,do,args}。
   act 只有 heal{what,seq} 和 refresh{}：撞满是演出，run 里看到恢复了才 done。组件自己不发请求。
   方法 fail()：页面知道请求没成时叫一声；不叫也行，8 秒后自己转成「再点一下」。 */
const F = require('./engine/fields.js')
const { layout } = require('./engine/layout.js')
const { createGame, SHAKE } = require('./engine/game.js')
const { createPainter } = require('./engine/draw.js')
const { tiltOf, createShake } = require('./engine/sense.js')
const { tone } = require('./engine/tone.js')
const { canvasClock } = require('../../core/clock.js')
const { pickCanvas, freeCanvas } = require('../../core/canvas.js')
const { hpName, hpLine } = require('../../core/hp.js')
const base = require('../../core/base-behavior.js')
const { lines, SAY } = require('../run-duel/engine/bubble.js')
// 加速度计全小程序共用一份计数，放手才不会把故事里的硬币、骰子一起关掉
const { holdAccelerometer } = require('../../../../utils/play-shake.js')

const { BACK, FADE } = require('../run-duel/engine/ease.js')
const NOCV = 1500   // 这么久还没有能用的画布，就不等了
const HOW = '。摇手机，或者按住屏幕来回晃', labelsOf = (name) => ({ hp: hpLine('把{hp}撞满', name) + HOW, sta: '把体力撞满' + HOW, all: hpLine('把{hp}和体力撞满', name) + HOW })   // 读屏用，开的时候定一次；补好以后没有可做的，就不念

// data：{from:{x, y} 球从屏幕上哪儿掉下来, marks:{bad, ok} 这一路答错几次、一次答对的比例，画在球上, back: 按了返回, kept: 上次按返回时报的那一份}
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: {
    petName: { type: String, value: '' },
    geo: { type: Object, value: null },        // {pet: run-pet 的 box()}，css 像素；不给就按原型的位置
  },
  data: { on: false, vis: false, back: false, high: 0, shake: '', lean: '', labels: {}, aria: '', box: { top: 0, height: 0 }, bub: null, talk: false },
  observers: {
    show(v) { if (v) this._open(); else this._close() },
    geo(g) { if (this._game && g && g.pet) this._game.pet(g.pet) },
    data(d) { if (d && d.back) this._back(); else if (this._backed) { this._backed = false; if (this.data.show) this._open() } },
    run(r) {
      if (this._backed) return
      if (this._job && r && r.enabled === false) { this._finish(); return }   // 急停：什么都不留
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
    fail() { if (this._game && !this._backed) this._game.fail() },

    _open() {
      if (!this._ready || this._job || this._backed || (this.data.data && this.data.data.back)) return
      const job = F.job(this.data.run); if (!job) return
      const my = (this._job = { job })
      this._clock = canvasClock(null)
      this._clock.wait(NOCV).then((ok) => { if (ok && this._job === my && !this._game) this._start(my, null, my.rect || this._screen()) })   // 查场地、查画布都可能一直不回话
      this._hit = null; this._seg = -1; this._at = null; this.setData({ labels: labelsOf(hpName(this.data.run, (this.data.data || {}).hpName)), on: true, vis: false, back: false, high: tone(this.data.look, this.data.pal).high, shake: '', lean: '', aria: '' }, () => { if (this._job === my) this._mount(my, 0) })
    },

    _screen() { let w = null; try { w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync() } catch (e) { w = null } return { left: 0, top: 0, width: (w && w.windowWidth) || 390, height: (w && w.windowHeight) || 844 } },
    /** 先量场地，定好画布多高，再拿画布 */
    _mount(my, n) {
      this.createSelectorQuery().select('#field').boundingClientRect().exec((res) => {
        if (this._job !== my || this._game) return
        const r = res && res[0]
        if (!r || !r.width || !r.height) { if (n < 5) this._later(my, () => this._mount(my, n + 1)); else this._start(my, null, this._screen()); return }
        my.rect = r
        let dpr = 2; try { dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2 } catch (e) { dpr = 2 }
        const lay = layout(r.width, r.height, dpr, my.job, this._place(r))
        my.lay = lay
        this.setData({ box: { top: lay.canvas.top, height: lay.canvas.height } }, () => {
          if (this._job !== my || this._game) return
          pickCanvas(this, '#ball').then((q) => { if (this._job === my && !this._game) this._start(my, q && q.canvas, r); else if (q && q.canvas !== this._cv) freeCanvas(q.canvas) })   // 晚到的还掉
        })
      })
    },
    /** 球从哪儿掉、宠物站哪：外面给的是屏幕像素，换成场地里的 */
    _place(r) { const d = this.data, f = d.data && d.data.from; return { pet: d.geo && d.geo.pet, from: f && { x: f.x - r.left, y: f.y - r.top } } },
    _later(my, fn) { this._clock.wait(50).then((ok) => { if (ok && this._job === my) fn() }) },

    _start(my, cv, rect) {
      const { job } = my, d = this.data, lay = my.lay || layout(rect.width, rect.height, 2, job, this._place(rect))
      this._rect = rect
      const g = (this._game = createGame({ job, lay, reduced: d.reduced, seed: Date.now() % 1e9, emit: (k, v) => this._emit(k, v), name: hpName(d.run, (d.data || {}).hpName), kept: this._kept(job) }))
      let ctx = null; try { ctx = cv && cv.getContext('2d') } catch (e) { ctx = null }
      if (ctx) try {
        this._cv = cv; cv.width = lay.canvas.pw; cv.height = lay.canvas.ph
        const makeCanvas = typeof wx.createOffscreenCanvas === 'function' ? (w, h) => (this._ball = wx.createOffscreenCanvas({ type: '2d', width: w, height: h })) : null
        this._paint = createPainter({ ctx, lay, skin: tone(d.look, d.pal), marks: d.data && d.data.marks, makeCanvas })
      } catch (e) { freeCanvas(cv); this._cv = this._paint = ctx = null }
      this._clock.free(); this._clock = canvasClock(ctx ? cv : null)
      this._quiet(true)   // 字先退下去
      this.setData({ vis: true })
      g.receipt(d.run); g.begin()
      if (!ctx) g.giveUp()   // 画布起不来，不让人卡在这儿
      this._resume()
    },
    /** 画布给了却一帧都不走：换普通的钟，直接去恢复 */
    _dead() {
      const g = this._game; if (!g) return
      freeCanvas(this._cv); freeCanvas(this._ball); this._ball = this._cv = this._paint = null; this._clock.free(); this._clock = canvasClock(null); this._id = null
      g.giveUp(); this._resume()
    },
    /* 上次撞到哪：同一局、同一场才算数 */
    _kept(job) { const k = this.data.data && this.data.data.kept; return k && k.at === [job.session, job.what, job.seq, job.hits].join(':') && Array.isArray(k.hits) ? k.hits : null },
    /** 按了返回：撞到哪先报出去，球缩回掉下来的地方，这一层淡掉，字马上回来。只收一次；还没开起来就直接收 */
    _back() {
      if (this._backed) return
      this._backed = true
      const g = this._game, my = this._job; if (!g) { this._close(); return }
      if (g.phase === 'play' || g.phase === 'wait' || g.phase === 'retry') this.fireAct('keep', { part: 'ball', state: { at: [my.job.session, my.job.what, my.job.seq, my.job.hits].join(':'), hits: g.hits } })
      this._unwatch(); this._deaf(); g.quit(!!(this.data.data || {}).from)
      if (this._off) this._lean({ x: 0, y: 0 })
      this.setData({ back: true, talk: false }); this._quiet(false)
      this._gone = canvasClock(null); this._gone.wait(this.data.reduced ? FADE : BACK).then((ok) => { if (ok && this._job === my) this._close() })
    },
    _unwatch() { if (this._watch) { this._watch.free(); this._watch = null } },

    _quiet(on) { if (!!this._dim === on) return; this._dim = on; this._emit('cue', { who: 'page', do: 'quiet', args: [on] }) },
    /** 场景跟着手挪：球场自己挪，底图、宠物由总控挪同样多（css 像素）。宠物往右最多 6，手不被屏边切掉；上面那排心、返回、胶囊不动 */
    _lean(v) {
      const k = this._job.lay.k, x = +(v.x * k).toFixed(1), y = +(v.y * k).toFixed(1); this._off = !!(x || y); this._at = this._off ? [v.x, v.y] : null
      this.setData({ lean: this._off ? 'transform:translate(' + Math.min(6, x) + 'px,' + y + 'px)' : '' }); this._emit('cue', { who: 'page', do: 'lean', args: [{ x, y, pet: Math.min(6, x) }] })
    },

    _emit(kind, v) {
      if (kind === 'feel') this.fireFeel(v)
      else if (kind === 'act') this.fireAct(v.type, v.payload)
      else if (kind === 'cue') this.triggerEvent('cue', v)
      else if (kind === 'say') {
        if (!v) { if (this.data.talk) this.setData({ talk: false }) } else this.setData({ bub: { text: lines(v.text, SAY).join('\n'), right: v.at.right, bottom: v.at.bottom, max: v.at.max } }, () => { if (this._game) this.setData({ talk: true }) })
      } else if (kind === 'hit') {   // 球场自己抖；底图、宠物不在这个组件里，把抖多大、多久交出去，让它们同一下一起抖
        if (this.data.reduced) return
        this._hit = this._clock.now()   // 只抖球场和宠物的气泡：球场画的时候挪，上面那排心不动
        this._seg = -1
        this._emit('cue', { who: 'page', do: 'shake', args: [{ ...SHAKE }] })
      }
      else if (kind === 'lean') this._lean(v)
      else if (kind === 'count') this.setData({ aria: '还差' + v + '下' })
      else if (kind === 'bye') { this.setData({ vis: false }); this._quiet(false) }   // 球淡出的同时字就回来
      else if (kind === 'done') this._finish()
    },

    _frame() {
      this._id = null; this._unwatch()
      const g = this._game; if (!g || this._away) return
      const t = this._clock.now(), ms = this._last == null ? 16 : t - this._last; this._last = t
      g.tick(ms)
      if (this._game !== g) return   // 这一格里演完了
      this._jolt(t)
      if (this._paint) this._paint(this._shaken(g.view(), t))
      this._id = this._clock.raf(this._tick)
    },
    /* 跟着手挪多少，再加撞上那一下：照 SHAKE 一格一格匀速挪 */
    _shaken(v, t) {
      const o = this._at || [0, 0], u = this._hit == null ? 1 : (t - this._hit) / SHAKE.ms; if (u >= 1) return Object.assign({}, v, { off: o })
      const i = Math.floor(u * 4), a = SHAKE.at[i], d = a + (SHAKE.at[i + 1] - a) * (u * 4 - i), k = this._job.lay.k
      return Object.assign({}, v, { off: [o[0] + d * SHAKE.x / k, o[1] + d * SHAKE.y / k] })
    },
    /* 气泡不在画布里：同一组数，每到一格把下一格的位置交给过渡去走。连着撞就从现在的地方接着走 */
    _jolt(t) {
      if (this._hit == null) return
      const i = Math.max(0, Math.floor((t - this._hit) / SHAKE.ms * 4)); if (i >= 4) { this._hit = null; this._seg = -1; this.setData({ shake: '' }); return }
      if (i === this._seg) return; this._seg = i; const a = SHAKE.at[i + 1]
      this.setData({ shake: 'transform:translate(' + +(a * SHAKE.x).toFixed(2) + 'px,' + +(a * SHAKE.y).toFixed(2) + 'px);transition:transform ' + SHAKE.ms / 4 + 'ms linear' })
    },
    _resume() {
      if (!this._game || this._away || this._id != null) return
      if (!this._tick) this._tick = () => this._frame()
      this._last = null; if (!this._backed) this._listen()
      this._id = this._clock.raf(this._tick)
      if (this._cv && !this._backed) { this._unwatch(); const w = (this._watch = canvasClock(null)); w.wait(NOCV).then((ok) => { if (ok && this._watch === w) { this._watch = null; this._dead() } }) }
    },
    _pause() {
      this._unwatch()
      if (this._id != null) this._clock.caf(this._id)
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
      }, () => {})   // 玩家拒绝、机型没有：还能按住晃、点
      if (!['startDeviceMotionListening', 'stopDeviceMotionListening', 'onDeviceMotionChange', 'offDeviceMotionChange'].every((k) => typeof wx[k] === 'function')) return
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
    _finish() { const j = this._job && this._job.job, s = this._game && this._game.stat; this._close(); this.fireDone({ what: j ? j.what : '', stat: s || null }) },
    _close() {
      this._pause()
      if (this._off) this._lean({ x: 0, y: 0 })
      if (this._gone) { this._gone.free(); this._gone = null }
      if (this._game) this._game.free()
      if (this._clock) this._clock.free()
      freeCanvas(this._cv); freeCanvas(this._ball); this._ball = null
      this._game = this._paint = this._job = this._clock = this._cv = null
      this._quiet(false)
      if (this.data.on && this._ready) this.setData({ on: false, vis: false, back: false, bub: null, talk: false })
    },

    /** 手指位置 → 设计像素。单指 */
    _pt(e) { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]); if (!t || !this._job || !this._job.lay) return null; const k = this._job.lay.k, r = this._rect; return [(t.clientX - r.left) / k, (t.clientY - r.top) / k] },
    onDown(e) { if (this._backed) return; const p = this._pt(e); if (p && this._game && (!e.touches || e.touches.length < 2)) this._game.down(p[0], p[1], Date.now()) },
    onMove(e) { if (this._backed) return; const p = this._pt(e); if (p && this._game) this._game.move(p[0], p[1], Date.now()) },
    onUp(e) { if (this._game && !this._backed && !(e.touches && e.touches.length)) this._game.up() },
    onCancel() { if (this._game) this._game.cancel() },
  },
})
