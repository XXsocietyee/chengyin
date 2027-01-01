'use strict'
// 进场在游戏页的接线，四套共用。pages/play/utils/play-order.js 的 enter 那一步取到口信才来取这份。
// 盖布（交接那一格的图）从页面第一格就盖着；画布备好、画出同一格以后撤掉它，接着演后半。
const R = require('./run.js')
const { stuff, cellOf } = require('./stuff.js')
const { MOST } = require('./page-shot.js')
const Land = require('./land.js')
const Hand = require('./hand.js')
const DPR = 1.5
const RISE = 1300    // 掷骰那一屏从开起来到地平线抬到位、骰子落定、淡进来，要这么久
const LAST = 12000   // 底下一直没画出来也不能一直盖着
const AGAIN = [1000, 1000, 1500, 2000, 2500]   // 正文没读到（断网那一会儿），盖着的时候隔这么久自己再读一次；都没成就露出来，那一页有「重新加载」
const FLIP = 420     // 票翻成护照要这么久，和 index.wxss 的 .is-flip 一样
const AHEAD = 120    // 让开以前这么久，底下那一屏开始画

/** page 是故事页，o = { note 口信, done() 这一步走完, away(note) 按了返回要回票夹 } */
function create(page, { note, done, away }) {
  const kit = R.kit(note.look), now = () => Date.now(), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  const hand = Hand.create({ stale: 600 })   // 这一页只接得到落指和挪动，接不到松手
  let startTimer, resumeStage, fading, fallback = false
  let quick = null, feel = null
  let canvas = null, half = null, rest = null, game = null, stopFade = null, dead = false, landed = false, wantBack = false, up = 0, t0 = now(), landAt = 0, bare = 0, under = null, ground = null, asks = 0, askAt = 0, since = now(), again = false
  const raf = (fn) => (canvas ? canvas.requestAnimationFrame(fn) : setTimeout(fn, 16)), set = (o) => { if (!dead) page.setData(Object.fromEntries(Object.entries(o).map(([k, v]) => ['enterIn.' + k, v]))) }

  /** 页面现成的空挪动处理（catchtouchmove="noop"）借来听手指，收场还回去：pages/play 一个字节不加 */
  function listen() {
    const was = page.noop, mine = (e) => { const t = e && e.touches && e.touches[0]; if (t && hand.move(t.clientX, t.clientY)) clearTimeout(quick) }
    page.noop = mine
    feel = () => { if (page.noop === mine) page.noop = was }
    hand.tilt(wx)
  }
  function deaf() { clearTimeout(quick); hand.stop(); if (feel) feel(); feel = null }

  function off() {
    if (dead) return
    dead = true
    resumeStage?.()
    clearTimeout(startTimer)
    deaf()
    if (under) { under.veil(false); under = null }
    if (rest) rest.off()
    if (game) game.stop()
    if (stopFade) stopFade()
    if (ground) { try { ground.off() } catch (e) { /* 画布已经没了 */ } }
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } }
    ground = null
    if (canvas) canvas.width = canvas.height = 1
    half = canvas = game = rest = stopFade = null
    note = done = away = null
    if (page._enter && page._enter.off === off) page._enter = null
  }
  const over = () => {
    off()
    if (page._playDisposed) return
    page.setData({ enterIn: { on: false } })
    if (fading && !page._playLeft && page._diceSoon?.trim) page._leadLay()
  }
  /** 起名、人物表开着：先让玩家过这一屏 */
  const casting = () => { const c = page.data.cast || {}; return !!((c.start && c.start.show) || (c.bill && c.bill.show)) }
  /** 正文、这一局、骰子齐了没有。读不出来、直接到了通关的也算齐：别盖着 */
  function ready() {
    const d = page.data, d1 = d.dice || {}
    // 没量到原票按钮就没有可点的重试区。把断网副本和重试交给故事页。
    if (note.short && !note.go && d.emptyTip) return true
    if (retry(d)) return false
    if (note.short && d.emptyTip && d.emptyKind === 'error') return false   // 票一直在屏上，按钮写「再试一次」（tired）
    if (d.emptyTip || d.showFinish || casting()) return true
    if (d.loading || (!d.order && d.bootHold)) return false
    const run = page._diceSoon   // 这一局趁路上先读着：等它回来才落地，不然落地以后底下还没有东西，停在那儿不动
    if (note.short && d.order === 'read' && !d.chWait && d.chapterParas?.length && !d1.veil) return true
    return !d1.on || !!d1.plain || d1.ready && !(run && !run.over)
  }
  /** 断了一下：自己再读。登录过期、没报名那些不是断网，直接露出来 */
  function retry(d) {
    if (!d.emptyTip || d.emptyKind !== 'error' || !page.reloadPlay || asks >= AGAIN.length || now() - t0 > R.LONGEST) return false
    if (!askAt) { askAt = now() + AGAIN[asks]; return true }
    if (now() >= askAt) { asks += 1; askAt = 0; page.reloadPlay() }
    return true
  }
  /** 盖着票夹等了 8 秒还没好：条换成「再试一次」，票不撤；到了照样自己接着走 */
  function tired() { if (note.short && note.go && !again && now() - since > R.WAIT) { again = true; set({ again }) } }
  function poke() {
    again = false; since = now(); asks = askAt = 0; set({ again })
    const d = page.data, dice = d.dice || {}
    if ((d.loading || d.emptyTip) && page.reloadPlay) page.reloadPlay()
    else if (!landed && dice.on && !dice.ready && !dice.plain && !page._dice && page._diceFetch) page._diceFetch()
    else if (!landed && page._diceSoon && page._diceSoon.busy && page._diceEarly) page._diceEarly()
    else if (page._diceTell) page._diceTell('stopped')
  }
  /** 还有请求在路上 */
  const more = () => { const d = page.data, run = page._diceSoon; return !!d.loading || !!d.emptyTip && retry(d) || !!(run && run.busy) }
  /** 底下那一屏画出来、站稳了没有 */
  function shown(rise = RISE) { return stood(rise) && scened() && (!under || bare > 1) }   // 掀开了还要再画两格
  /** 进场已经落在那张场景图上了，底下那一屏的也换上了才让开；最多多等 1.5 秒 */
  function scened() {
    if (!ground || !ground.full || page.data.order !== 'dice' || now() - landAt > RISE + 3000) return true
    const stage = page.selectComponent('#diceStage'), duel = stage && stage.selectComponent('#run-duel'), pet = duel && duel.selectComponent('#pet'), pic = pet && pet.selectComponent && pet.selectComponent('#scene')
    return !pic || !pic.data || !!pic.data.on
  }
  /** 进场整屏盖着的时候，底下那一屏只走不画：两屏一起画，手机一格要画三倍的东西，进场就慢下来。快让开了再掀开 */
  function veil() {
    if (dead || !game || !landed) return
    const stage = page.data.order === 'dice' ? page.selectComponent('#diceStage') : null, duel = stage && stage.selectComponent('#run-duel')
    if (duel && duel.veil && duel !== under) { under = duel; bare = 0; duel.veil(true) }
    if (under && !bare && ((game.t >= (kit.SHOW || kit.LAND || kit.MS) - AHEAD && stood(RISE - AHEAD)) || now() - landAt > LAST)) { under.veil(false); bare = 1; raf(() => raf(() => { bare = 2 })); return }
    if (!bare) raf(veil)
  }
  /** 走完的再进来直接是护照：它第一格画出来以前，票夹那张图一直盖着，不露空纸、不露底下的故事页和另一个返回 */
  function booked(d, s) {
    const book = s && s.selectComponent('#run-passport')
    if (!(book ? book.data.ready : s && s.data.still)) return false
    if (d.chEnter && d.chEnter !== 'go') return false   // 章名那几下总控藏着
    up = up || now()
    return now() - up > (d.chEnter ? 900 : 0)
  }
  function stood(rise) {
    const d = page.data, d1 = d.dice || {}, stage = d.order === 'dice' && !d1.plain ? page.selectComponent('#diceStage') : null
    if (d1.on && d1.scene === 'passport' && !d1.plain) return booked(d, stage || page.selectComponent('#diceStage'))
    if (now() - landAt > LAST) return true
    if (d.order === 'dice' && !d1.plain) {
      const duel = stage && stage.selectComponent('#run-duel')
      if (!duel || !duel.geo || !duel.geo()) { up = d1.scene === 'boot' || duel ? 0 : up || now(); return !!up && now() - up > rise }   // 掷过了、在分点的：等它那一屏出来
      up = up || now()
      return now() - up > rise
    }
    const open = (q) => !!(q && q.show)
    if (d.order === 'enter') return false
    return d.order !== 'gate' || open(d.chapterGate) || (!note.short || !!note.pic) && !!d.chapterParas?.length
  }
  /** 掷骰那一屏的宠物现在是哪张图、第几格。它还没画出来就没有 */
  function live() {
    const stage = landed && page.data.order === 'dice' ? page.selectComponent('#diceStage') : null, duel = stage && stage.selectComponent('#run-duel'), pet = duel && duel.selectComponent('#pet'), s = pet && pet._s, st = s && s.st, img = st && st.name && s.sheets.get(st.name)
    return img && img.width % 8 === 0 ? cellOf(img, st.name, st.frame, st.flip) : null
  }
  function land() {
    if (landed) return
    landed = true
    landAt = now()
    done()
    const look = () => { if (!dead && !shown()) raf(look) }   // 从这一刻起就看着，不等画面走到底才开始数
    look()
    veil()
  }
  /** 画不出来：图一直盖着，齐了就开底下那一屏，站稳了淡掉。演到一半才画不出的，图是交接那一格（星尘那格几乎全黑），不等站稳：底下一出来就淡，看着它自己升起来 */
  function plain() {
    if (dead || fallback) return
    fallback = true
    clearTimeout(startTimer)
    if (rest) rest.off()
    deaf()
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } half = null }
    game = null
    if (under) { under.veil(false); bare = 2 }
    set({ pic: note.pic, cv: false })
    canvas = null
    const look = () => {
      if (dead) return
      if (wantBack && (!landed || note.short)) { home(); return }
      tired()
      if (!landed && (ready() || (!note.short || !note.go) && now() - t0 > R.WAIT && !(now() - t0 < R.LONGEST && more()))) { late(); land() }
      if (landed && shown(note.short ? RISE : 0)) {
        if (note.card && page.data.dice && page.data.dice.scene === 'passport' && !page.data.reducedMotion) { stopFade = () => {}; set({ flip: 1 }); setTimeout(over, FLIP); return }   // 票翻过去，底下就是画好的护照
        // 续玩只剩一张静态底，让渲染层淡出，避免舞台接手时逻辑线程逐帧排队。
        if (note.short && !note.pic && !note.card && page.data.order === 'read' && page.data.chapterParas?.length) {
          page._firstClock?.mark('storyFade')
          // 首帧确认后再算过渡时间。若回调丢失，沿用舞台原有的一秒兜底。
          fading = new Promise(resolve => {
            let timer = setTimeout(over, page.data.dice?.ready ? R.FADE : 1000)
            stopFade = () => { clearTimeout(timer); resolve() }
            page.setData({ 'enterIn.fade': 0, 'enterIn.ms': R.FADE }, () => {
              if (dead) return
              clearTimeout(timer)
              const end = now() + R.FADE
              const finish = () => {
                const left = end - now()
                if (left > 0) timer = setTimeout(finish, left)
                else over()
              }
              timer = setTimeout(finish, R.FADE)
            })
          })
          resumeStage?.()
          return
        }
        stopFade = R.fade({ set: (v) => set({ fade: v }), raf, now, out: true, then: over }); return }
      setTimeout(look, 16)
    }
    look()
  }
  const late = () => { if (!ready() && page.data.dice && page.data.dice.on) page._diceFail(true) }   // 等满 8 秒：换按钮版的骰子
  function home() { const back = away, ticket = note; off(); back(ticket) }

  async function start() {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR, MOST / Math.max(W, H))
    const cv = await new Promise((give) => { setTimeout(give, 1500); wx.createSelectorQuery().in(page).select('#enterIn').fields({ node: true, size: true }).exec((r) => give(r && r[0] && r[0].node)) })   // 查画布有时一直不回话，不能干等
    if (dead || fallback) return
    if (!cv) throw new Error('enter 没有画布')
    set({ near: 1 })   // 图盖着的时候不停住，接着往前推一点。查得到画布就是第一格已经在屏上了：早了没有起点，会一下子跳大
    canvas = cv
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: !!kit.AA })
    if (!gl) throw new Error('enter 没有 WebGL')
    rest = R.createRest({ raf })
    const base = { gl, w: W, h: H, dpr, make, touch: hand.touch, rest: rest.rest, at: note.at, keep: note.keep, W, H }
    ground = base.land = Land.create({ gl, W, H, unit: kit.LANDS || 6, look: note.look.toLowerCase(), pal: note.pal || 'default', image: () => cv.createImage(), pen: make, rest: rest.rest })
    note.keep = null   // 票夹算好的那几串数，用完就放掉
    page._firstClock?.mark('backAssets')
    const o = Object.assign(base, await stuff(Object.assign({ style: note.look, kit, cache: note.cache, cancelled: () => dead || fallback, half: 'back', pal: note.pal, who: note.pet, canvas }, base)))
    if (dead || fallback) return
    page._firstClock?.mark('backReady')
    o.page = note.page
    o.buddy.live = o.buddy.now = live
    const readyHalf = await kit.back(o)
    if (!readyHalf) throw new Error('enter 画不了')
    if (dead || fallback) { readyHalf.off(); return }
    half = readyHalf
    half.draw(kit.HAND, now())
    raf(() => { if (dead || fallback) return; half.draw(kit.HAND, now()); raf(() => {   // 画布上已经连着两格是同一格了，再撤图：只画一格，真机上可能还没出来
      if (dead || fallback) return
      if (wantBack) { home(); return }
      clearTimeout(startTimer)
      set({ pic: '', near: 2 })   // 推近的那一点慢慢收回去，镜头自己在往前走，看不出
      game = R.play({
        kit, half, side: 'back', raf, now, ready, more, rise: RISE + 100, shown, onLand: land, onLate: late, lost: () => gl.isContextLost(),
        vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
        onBroken: plain,
        onEnd: (how) => { game = null; if (how === 'back') home(); else over() },
      })
      if (kit.TOUCH) listen()
    }) })
  }
  if (note.short && note.card) { set({ card: note.card }); setTimeout(() => set({ push: 1 }), 80) }   // 票在原处慢慢往前推
  // 黑底交接不闪出票夹按钮，慢网才显示进度，保留原按钮位置供重试。
  if (note.short && note.pic) set({ bar: note.go || null, far: false })
  const swing = (far) => { if (dead) return; set({ far }); setTimeout(() => swing(!far), 1100) }
  if (note.short && note.go) setTimeout(() => {
    if (dead || !note.pic && landed) return
    if (!note.pic) set({ bar: note.go })
    swing(true)
  }, note.pic ? 32 : 1100)
  if (note.short) plain()
  else {
    // 素材解码或前两帧一直没回调，沿用交接图等落地，不能停在三个点。
    startTimer = setTimeout(plain, R.WAIT)
    start().catch((e) => { if (e.message !== R.OFF) plain() })
  }

  return {
    off,
    // 已经在铺续玩正文时，整套舞台别挤到站卡测量前。若改走其他章门，最多让一秒。
    get fading() { return fading },
    beforeStage() {
      const d = page.data
      if (dead || !note.short || note.pic || d.sky || fading || !['gate', 'read'].includes(d.order) || d.chapterGate?.show ||
          !d.chapterParas?.length || !d.dice.seat?.see || !d.doneCount || resumeStage) return
      return new Promise(resolve => {
        const timer = setTimeout(() => resumeStage(), 1000)
        resumeStage = () => { clearTimeout(timer); resumeStage = null; resolve() }
      })
    },
    /** 按了返回。true = 接住了，倒着放回交接那一格再回票夹；落地以后归掷骰那一屏 */
    back() {
      if (dead || stopFade || landed && !note.short) return false
      if (game) return game.back()
      wantBack = true
      return true
    },
    /** 点屏幕：左上角返回那一块倒着放，别处快进 */
    tap(x, y) {
      if (dead) return
      const b = note.go
      if (again && b && x > b.x && x < b.x + b.w && y > b.y - 8 && y < b.y + b.h + 8) { poke(); return }
      if (x < 60 && y < 110 && this.back()) return
      if (!game) return
      if (!kit.TOUCH) { game.fast(); return }
      hand.down(x, y); clearTimeout(quick)
      quick = setTimeout(() => { if (game && !hand.dragged) game.fast() }, 180)   // 稍等一下：拖开了就不是轻点
    },
    get landed() { return landed }, get t() { return game ? game.t : kit.HAND },
  }
}
// 返场由票夹重画，口信里不再挂整屏画布和骰面。
function start(page, app, ticketWalletUrl) {
  const note = R.take()
  if (!note) return
  return create(page, {
    note,
    done() { page._enterOn = false; page._orderDone('enter') },
    away(ticket) {
      const url = ticketWalletUrl(page.data.topicId)
      if (ticket.short) { wx.redirectTo({ url }); return }
      R.give({ ...ticket, home: true, page: null, keep: null, cache: null })
      app.enter = { pic: ticket.pic, tint: ticket.tint, since: Date.now() }
      wx.redirectTo({ url: url + (page.data.topicId ? '&' : '?') + 'enterBack=1' })
    }
  })
}
module.exports = { create, start, take: R.take, give: R.give }
