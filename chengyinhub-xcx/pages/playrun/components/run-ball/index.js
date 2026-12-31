'use strict'
const { forget } = require('../../core/lifetime.js')
/* run-ball · 归零的恢复球：摇手机或在感应不可用时点按，球碰边数到 0 补 1 点。规则和接口：docs/delivery/dice-run/dice-iface.md 第 6、7、11、12 节，接法见 HOOK.md。
   属性 show look pal run reduced data pet petName geo；事件 done / act{type,payload} / feel{name} / cue{who,do,args}。
   act 只有 heal{what,seq,ball}、refresh{}、keep：数到 0 是演出，run 里看到恢复了才 done。组件自己不发请求。
   方法 fail()：页面知道请求没成时叫一声；不叫也行，8 秒后自己当没回来。 */
const F = require('./engine/fields.js')
const { layout } = require('./engine/layout.js')
const { createGame } = require('./engine/game.js')
const { createPainter } = require('./engine/draw.js')
const { createShake } = require('./engine/sense.js')
const { tone } = require('./engine/tone.js')
const { css } = require('../run-points/engine/solid.js')
const { canvasClock } = require('../../core/clock.js')
const { pickCanvas, fitScale, pace, freeCanvas } = require('../../core/canvas.js')
const { hpName, hpLine, statName } = require('../../core/hp.js')
const base = require('../../core/base-behavior.js')
const { readBig } = require('../../core/measure.js')
// 加速度计全小程序共用一份计数，放手才不会把故事里的硬币、骰子一起关掉
const { holdAccelerometer } = require('../../../../utils/play-shake.js')

const { BACK, FADE } = require('../run-duel/engine/ease.js'), { art, how } = require('../run-duel/engine/art.js')
const SILENCE = 4500, RESTART = 320
const NOCV = 1500   // 这么久还没有能用的画布，就不等了
const TO = '，补 1 点。摇手机，让球碰屏幕边 60 次', labelsOf = (name) => ({ hp: hpLine('{hp}没了', name) + TO, sta: '体力没了' + TO, all: hpLine('{hp}和体力没了', name) + TO })   // 读屏用，开的时候定一次；补好以后没有可做的，就不念

// data：{from:{x, y} 球从屏幕上哪儿掉下来, marks:{bad, ok} 这一路答错几次、一次答对的比例，画在球上, back: 按了返回, kept: 上次按返回时报的那一份, what: 先补哪一样}
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: {
    petName: { type: String, value: '' },
    geo: { type: Object, value: null },        // {pet: run-pet 的 box()}，css 像素；不给就按原型的位置
  },
  data: { on: false, vis: false, back: false, away: false, high: 0, labels: {}, aria: '', box: { top: 0, height: 0 }, rows: [], bub: null, talk: false, how: false, wag: false, howTop: 0, k: 1, ink: '', paper: '', how1: '', arcs: '', retry: false, canTap: false, left: 0 },
  observers: {
    show(v) { if (v) this._open(); else this._close() },
    geo(g) { if (this._game && g && g.pet) this._game.pet(g.pet) },
    data(d) { if (d && d.back) this._back(); else if (this._backed) { this._close(); this._backed = false; if (this.data.show) this._open() } },
    run(r) {
      if (!r) { this._run = null; this._close(); return }
      if (r.enabled && this._run && this._run.enabled) {
        if (F.session(r) !== F.session(this._run)) this._close()
        else if (F.version(r) < F.version(this._run)) return
      }
      this._run = r
      if (this._backed) return
      if (this._job && r.enabled === false) { this._finish(); return }   // 急停：什么都不留
      if (this._away) return
      if (this._game) this._game.receipt(r); else if (this.data.show) this._open()
    },
  },
  lifetimes: {
    attached() { this._ready = true; if (this.data.show) this._open() },
    detached() { this._ready = false; this._close() },
  },
  pageLifetimes: {
    hide() {
      this._away = true; this.setData({ away: true })
      if (this._game && !this._backed) this._pause(); else this._close()
    },
    show() {
      const resume = this._away
      this._away = false; this.setData({ away: false })
      if (!this._game) { if (this.data.show) this._open(); return }
      const g = this._game
      g.receipt(this._run)
      if (resume && !this._backed && this._paint && g.phase === 'play' && g.numb) this._listen()
      this._resume()
    },
  },
  methods: {
    fail() { if (this._game && !this._backed && !this._away) this._game.fail() },

    _open(resume) {
      if (!this._ready || this._away || this._job || this._backed || (this.data.data && this.data.data.back)) return
      const run = this._run || this.data.run, { what, kept } = this.data.data || {}
      // 从掷骰进来先补体力，回故事再进可能没有 what，按同一场的存档接上。
      const sta = !what && kept && F.job(run, 'sta')
      const job = sta && this._kept(sta) ? sta : F.job(run, what); if (!job) return
      const my = (this._job = { job, resume }), sk = this._skin()
      this._clock = canvasClock(null)
      this._clock.wait(NOCV).then((ok) => { if (ok && this._job === my && !this._game) this._start(my, null, my.rect || this._screen()) })   // 查场地、查画布都可能一直不回话
      this.setData({ labels: labelsOf(hpName(this.data.run, (this.data.data || {}).hpName)), on: true, vis: false, back: false, high: sk.high, slotPics: sk.slotPics, ink: sk.ink, paper: sk.paper, how1: sk.how1, arcs: sk.arcs, aria: '', how: false, wag: false, retry: false, canTap: false }, () => { if (this._job === my) this._mount(my, 0) })
    },

    _skin() { const t = tone(this.data.look, this.data.pal); return { high: t.high, slotPics: { hp: css('hp', t.look, t.light), sta: css('sta', t.look, t.light) }, ink: t.ink, paper: t.bg, how1: how(t.look, t.ink, t.light), arcs: art(t.look, { ink: t.ink }, t.light).arcs } },
    _screen() { let w = null; try { w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync() } catch (e) { w = null } return { left: 0, top: 0, width: (w && w.windowWidth) || 390, height: (w && w.windowHeight) || 844 } },
    /** 先量场地，定好画布多高，再拿画布 */
    _mount(my, n) {
      this.createSelectorQuery().select('#field').boundingClientRect().exec((res) => {
        if (this._job !== my || this._game) return
        const r = res && res[0]
        if (!r || !r.width || !r.height) { if (n < 5) this._later(my, () => this._mount(my, n + 1)); else this._start(my, null, this._screen()); return }
        my.rect = r
        let dpr = 2; try { dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2 } catch (e) { dpr = 2 }
        readBig(); const lay = layout(r.width, r.height, dpr, my.job, this._place(r))
        my.lay = lay
        this.setData({ box: { top: lay.canvas.top, height: lay.canvas.height }, rows: lay.rows, howTop: Math.round(lay.how * lay.k) - 20, k: Math.round(lay.k * 100) / 100 }, () => {
          if (this._job !== my || this._game) return
          pickCanvas(this, '#ball').then((q) => { if (this._job === my && !this._game) this._start(my, q && q.canvas, r); else if (q && q.canvas !== this._cv) freeCanvas(q.canvas) })   // 晚到的还掉
        })
      })
    },
    /** 球从哪儿掉、宠物站哪：外面给的是屏幕像素，换成场地里的 */
    _place(r) { const d = this.data, f = d.data && d.data.from; return { names: { hp: hpName(d.run, (d.data || {}).hpName), sta: statName('sta') }, pet: d.geo && d.geo.pet, from: f && { x: f.x - r.left, y: f.y - r.top } } },
    _later(my, fn) { this._clock.wait(50).then((ok) => { if (ok && this._job === my) fn() }) },

    _start(my, cv, rect) {
      readBig(); const { job } = my, d = this.data, lay = my.lay || layout(rect.width, rect.height, 2, job, this._place(rect))
      const g = (this._game = createGame({ job, lay, reduced: d.reduced, seed: Date.now() % 1e9, emit: (k, v) => { if (this._job === my && !this._backed) this._emit(k, v) }, name: hpName(d.run, (d.data || {}).hpName), kept: this._kept(job, my.resume) }))
      let ctx = null; try { ctx = cv && cv.getContext('2d') } catch (e) { ctx = null }
      if (ctx) try {
        this._cv = cv; cv.width = lay.canvas.pw; cv.height = lay.canvas.ph
        const makeCanvas = typeof wx.createOffscreenCanvas === 'function' ? (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null
        this._paint = createPainter({ ctx, lay, skin: tone(d.look, d.pal), marks: d.data && d.data.marks, makeCanvas })
      } catch (e) { freeCanvas(cv); this._cv = this._paint = ctx = null }
      this._clock.free(); this._clock = canvasClock(ctx ? cv : null)
      this._quiet(true)   // 字先退下去
      this.setData({ vis: true, rows: lay.rows, howTop: Math.round(lay.how * lay.k) - 20 })
      g.receipt(this._run || d.run)
      if (!ctx) g.giveUp(true)
      this._resume()
    },
    /** 画布给了却一帧都不走：换普通的钟，等重试 */
    _dead() {
      const g = this._game; if (!g) return
      this._deaf(); this._wipe(); this._clock.free(); this._clock = canvasClock(null); this._id = null
      g.giveUp(true); this._resume()
    },
    /* 上次数到几：同一局、同一场才算数 */
    _kept(job, resume) {
      const k = resume || (this.data.data && this.data.data.kept)
      return k && k.at === F.keyOf(job) && Number.isInteger(k.left) && k.left > 0 ? k.left : 0
    },
    /** 按了返回：数到几先报出去，球缩回掉下来的地方，这一层淡掉，字马上回来。只收一次；还没开起来就直接收 */
    _back() {
      if (this._backed) return
      this._backed = true
      const g = this._game, my = this._job; if (!g) { this._close(); return }
      // 只存未摇完的进度。已提交的 heal 由总控接回执，不能从存档发起。
      if (g.phase === 'play' && g.left < my.job.need) this.fireAct('keep', { part: 'ball', state: { at: F.keyOf(my.job), left: g.left } })
      if (this._job !== my) return
      this._unwatch(); this._deaf(); g.quit(!!(this.data.data || {}).from)
      this.setData({ back: true, talk: false, how: false, wag: false, retry: false }); this._quiet(false)
      this._gone = canvasClock(null); this._gone.wait(this.data.reduced ? FADE : BACK).then((ok) => { if (ok && this._job === my) this._close() })
    },
    /** 跟不上：画布小一档，画好的小图不动 */
    _size() { const c = this._job && this._job.lay && this._job.lay.canvas, cv = this._cv; if (!c || !cv) return; const k = fitScale(c.width, c.height); cv.width = c.pw = Math.floor(c.width * k); cv.height = c.ph = Math.floor(c.height * k) },
    _wipe() { forget(this); if (this._paint) this._paint.free(); freeCanvas(this._cv); this._cv = this._paint = null },
    _unwatch() { if (this._watch) { this._watch.free(); this._watch = null } },

    _quiet(on) { if (!!this._dim === on) return; this._dim = on; this._emit('cue', { who: 'page', do: 'quiet', args: [on] }) },
    _rows: (rows, n) => rows.map((r) => ({ ...r, n: n[r.k] == null ? r.n : n[r.k] })),
    _emit(kind, v) {
      if (kind === 'feel') this.fireFeel(v)
      else if (kind === 'act') this.fireAct(v.type, v.payload)
      else if (kind === 'cue') this.triggerEvent('cue', v)
      else if (kind === 'say') {
        if (!v) { if (this.data.talk) this.setData({ talk: false }) } else this.setData({ bub: { text: v.at.lines.join('\n'), right: v.at.right, bottom: v.at.bottom, w: v.at.wide, h: v.at.high, size: v.at.size }, talk: true })
      }
      else if (kind === 'have') { const rows = this._rows(this.data.rows, v); if (rows.some((r, i) => r.n !== this.data.rows[i].n)) this.setData({ rows }) }
      else if (kind === 'count') {
        if (this.data.canTap && !this._paint) this.setData({ left: v })
        const n = Math.ceil(v / 10) * 10
        if (n !== this._read) { this._read = n; this.setData({ aria: '还差' + v + '下' }) }   // 读屏十下报一次
      }
      else if (kind === 'how') { if (this.data.how !== v) this.setData({ how: v }) }
      else if (kind === 'wag') { if (this.data.wag !== v) this.setData({ wag: v }) }
      else if (kind === 'retry') {
        const g = this._game, canTap = v && g.phase === 'play'
        if (canTap) this._read = null
        this.setData({ retry: v, canTap, left: canTap && !this._paint ? g.left : 0, aria: canTap ? '还差' + g.left + '下，可以点按弹球' : '' })
      }
      else if (kind === 'bye') { this.setData({ vis: false }); this._quiet(false) }   // 球淡出的同时字就回来
      else if (kind === 'done') this._finish()
    },

    _frame() {
      this._id = null; this._unwatch()
      const g = this._game; if (!g || this._away) return
      const t = this._clock.now(), ms = this._last == null ? 16 : t - this._last; this._last = t
      g.tick(ms)
      if (this._game !== g || this._away) return
      const ears = this._ears
      if (ears) {
        if (g.phase !== 'play' || g.tapping || (g.numb && ears.last == null)) this._deaf()
        else if (ears.restart && g.now >= ears.restart) { this._deaf(); this._listen(true) }
        else if (ears.last != null && g.now - ears.last > SILENCE) g.giveUp()
      }
      if (this._paint) { if (!this._pc) this._pc = pace(() => this._size()); this._pc.frame(Date.now()) }
      if (this._paint) this._paint(g.view())
      this._id = this._clock.raf(this._tick)
    },
    _resume() {
      if (!this._game || this._away || this._id != null) return
      if (!this._tick) this._tick = () => this._frame()
      this._last = null; if (!this._backed && this._game.phase === 'play' && !this._game.numb && !this._game.tapping) this._listen()
      this._id = this._clock.raf(this._tick)
      if (this._cv && !this._backed) { this._unwatch(); const w = (this._watch = canvasClock(null)); w.wait(NOCV).then((ok) => { if (ok && this._watch === w) { this._watch = null; this._dead() } }) }
    },
    _pause() {
      this._unwatch(); if (this._pc) this._pc.rest()
      if (this._id != null) this._clock.caf(this._id)
      this._id = null; this._deaf()
    },

    // 共用监听仍按 start(game) → on 的顺序打开。每次前台、重试只认本轮回调。
    _listen(restart) {
      if (this._ears) return
      const g = this._game, job = this._job, ears = (this._ears = { feed: createShake() })
      const live = () => this._ears === ears && this._game === g && !this._away && !this._backed && g.phase === 'play'
      const stop = (denied) => {
        if (!live()) return
        this._deaf()
        if (denied) job.denied = true
        g.giveUp(false, denied)
      }
      g.listen()
      ears.hear = (a) => {
        if (!live() || !ears.started || ears.restart || !a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return
        // 曾经收到过读数但中途断流，恢复后的第一帧只重新量重力。
        if (g.numb) { g.listen(); ears.feed = createShake() }
        ears.last = g.now
        g.shake(ears.feed(a, Date.now()))
      }
      const start = (authorized) => {
        if (!live() || ears.started || g.numb) return
        ears.started = true
        g.listen()
        const failed = () => {
          if (!live()) return
          // 共用工具在 fail 时已释放。安卓从上一场切换过来可能还在停旧监听，只重开一次。
          if (!restart && (authorized || ears.last != null)) ears.restart = g.now + RESTART
          else stop(false)
        }
        const release = holdAccelerometer(wx, (a) => { if (!ears.fed) ears.hear(a) }, failed)
        if (!release) return stop(false)
        if (live()) ears.release = release
        else release()
      }
      if (!wx.getPrivacySetting) return start(false)
      try {
        wx.getPrivacySetting({
          success: (r) => {
            if (!live() || g.numb || ears.checked) return
            ears.checked = true
            if (!r) return stop(false)
            if (!r.needAuthorization) { job.denied = job.asking = false; return start(true) }
            if (job.denied || job.asking || !wx.requirePrivacyAuthorize) return stop(true)
            g.slow = true
            try {
              job.asking = true
              wx.requirePrivacyAuthorize({
                success: () => { if (live()) { job.asking = false; start(true) } },
                fail: () => { if (!ears.started) stop(true) },
              })
            } catch (e) { stop(true) }
          },
          fail: () => { if (!ears.checked) stop(false) },
        })
      } catch (e) { stop(false) }
    },
    /** 手机组从电脑上验计数用，画面里没有地方会调：照 g 这么大的力摇 ms 毫秒，走的就是上面真晃动那条路；这会儿真的读数先不听 */
    async tryShake(ms, g) {
      const ears = this._ears, clk = this._clock, t0 = Date.now(); if (!ears || !ears.hear || ears.fed) return
      ears.fed = true
      for (let t = 0; t < ms && this._ears === ears; t = Date.now() - t0) { const w = t * .02; ears.hear({ x: g * Math.sin(w), y: g * .6 * Math.sin(w * .7 + 1), z: -1 }); await clk.wait(20) }
      ears.fed = false
    },
    _deaf() {
      const ears = this._ears; if (!ears) return
      this._ears = null
      if (ears.release) ears.release()
    },

    /** 演完：先收掉画面再说 done */
    _finish() { const j = this._job && this._job.job, s = this._game && this._game.stat; const more = F.job(this._run); this._close(); if (more && this.data.show && this._ready && j && more.what !== j.what) { this._open(); return } this.fireDone({ what: j ? j.what : '', stat: s || null }) },   // 两样都归零：一样补完接着下一样

    _close() {
      this._pause()
      if (this._gone) { this._gone.free(); this._gone = null }
      if (this._clock) this._clock.free()
      this._wipe()
      this._game = this._job = this._clock = null
      this._quiet(false)
      if (this.data.on && this._ready) this.setData({ on: false, vis: false, back: false, rows: [], bub: null, talk: false, how: false, wag: false, retry: false, canTap: false })
      this._read = null
    },

    /** 场地只挡住底下的题；感应不可用才显示独立的弹球按钮。 */
    noop() {},
    onBounce() {
      const g = this._game
      if (!g || this._backed || this._away || !this.data.canTap || g.phase !== 'play' || !(g.numb || g.tapping)) return
      this._deaf()
      g.tap()
    },
    onRetry() {
      const g = this._game
      if (!g || this._backed || this._away) return
      if (g.phase === 'retry') return g.again()
      if (!this.data.canTap || g.phase !== 'play' || g.now < this._job.retryAt) return
      this._job.retryAt = g.now + 500
      this._job.denied = this._job.asking = false
      this._deaf()
      if (this._paint) return this._listen()
      const resume = { at: F.keyOf(this._job.job), left: g.left }
      this._close()
      this._open(resume)
    },
  },
})
