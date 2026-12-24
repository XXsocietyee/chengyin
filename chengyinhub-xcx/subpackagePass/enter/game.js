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
const AHEAD = 120    // 让开以前这么久，底下那一屏开始画

/** page 是故事页，o = { note 口信, done() 这一步走完, away(note) 按了返回要回票夹 } */
function create(page, { note, done, away }) {
  const kit = R.kit(note.look), now = () => Date.now(), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  const hand = Hand.create({ stale: 600 })   // 这一页只接得到落指和挪动，接不到松手
  let quick = null, feel = null
  let canvas = null, half = null, rest = null, game = null, stopFade = null, dead = false, landed = false, wantBack = false, up = 0, t0 = now(), landAt = 0, bare = 0, under = null, ground = null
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
    deaf()
    if (under) { under.veil(false); under = null }
    if (rest) rest.off()
    if (game) game.stop()
    if (stopFade) stopFade()
    if (ground) { try { ground.off() } catch (e) { /* 画布已经没了 */ } }
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } }
    ground = null
    if (canvas) canvas.width = canvas.height = 1
    half = canvas = game = null
  }
  const over = () => { off(); if (!page._playDisposed) page.setData({ enterIn: { on: false } }) }
  /** 起名、人物表开着：先让玩家过这一屏 */
  const casting = () => { const c = page.data.cast || {}; return !!((c.start && c.start.show) || (c.bill && c.bill.show)) }
  /** 正文、这一局、骰子齐了没有。读不出来、直接到了通关的也算齐：别盖着 */
  function ready() {
    const d = page.data, d1 = d.dice || {}
    if (d.emptyTip || d.showFinish || casting()) return true
    if (d.loading || (!d.order && d.bootHold)) return false
    return !d1.on || d1.ready || !!d1.plain
  }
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
  function stood(rise) {
    const d = page.data, d1 = d.dice || {}, stage = d.order === 'dice' && !d1.plain ? page.selectComponent('#diceStage') : null
    if (now() - landAt > LAST) return true
    if (d.order === 'dice' && !d1.plain) {
      const duel = stage && stage.selectComponent('#run-duel')
      if (!duel || !duel.geo || !duel.geo()) { up = d1.scene === 'boot' || duel ? 0 : up || now(); return !!up && now() - up > rise }   // 掷过了、在分点的：等它那一屏出来
      up = up || now()
      return now() - up > rise
    }
    const open = (q) => !!(q && q.show)
    if (d.order === 'enter') return false
    return d.order !== 'gate' || open(d.chapterGate) || !!(d.chapterParas || []).length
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
    if (dead) return
    deaf()
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } half = null }
    game = null
    if (under) { under.veil(false); bare = 2 }
    set({ pic: note.pic, cv: false })
    canvas = null
    const look = () => {
      if (dead) return
      if (wantBack && !landed) { home(); return }
      if (!landed && (ready() || now() - t0 > R.WAIT)) { late(); land() }
      if (landed && shown(note.short ? RISE : 0)) { stopFade = R.fade({ set: (v) => set({ fade: v }), raf, now, out: true, then: over }); return }
      setTimeout(look, 16)
    }
    look()
  }
  const late = () => { if (!ready() && page.data.dice && page.data.dice.on) page._diceFail(true) }   // 等满 8 秒：换按钮版的骰子
  function home() { off(); away(note) }

  async function start() {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR, MOST / Math.max(W, H))
    const cv = await new Promise((give) => { setTimeout(give, 1500); wx.createSelectorQuery().in(page).select('#enterIn').fields({ node: true, size: true }).exec((r) => give(r && r[0] && r[0].node)) })   // 查画布有时一直不回话，不能干等
    if (dead) return
    if (!cv) throw new Error('enter 没有画布')
    canvas = cv
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: !!kit.AA })
    if (!gl) throw new Error('enter 没有 WebGL')
    rest = R.createRest({ raf })
    const base = { gl, w: W, h: H, dpr, make, touch: hand.touch, rest: rest.rest, at: note.at, page: note.page, keep: note.keep, W, H }
    ground = base.land = Land.create({ gl, W, H, unit: kit.LANDS || 6, look: note.look.toLowerCase(), pal: note.pal || 'default', image: () => cv.createImage(), pen: make, rest: rest.rest })
    note.keep = null   // 票夹算好的那几串数，用完就放掉
    const o = Object.assign(base, await stuff(Object.assign({ style: note.look, kit, half: 'back', pal: note.pal, who: note.pet, canvas }, base)))
    if (dead) return
    o.buddy.live = o.buddy.now = live
    half = await kit.back(o)
    if (!half) throw new Error('enter 画不了')
    if (dead) { half.off(); return }
    half.draw(kit.HAND, now())
    raf(() => { if (dead) return; half.draw(kit.HAND, now()); raf(() => {   // 画布上已经连着两格是同一格了，再撤图：只画一格，真机上可能还没出来
      if (dead) return
      if (wantBack) { home(); return }
      set({ pic: '' })
      game = R.play({
        kit, half, side: 'back', raf, now, ready, rise: RISE + 100, shown, onLand: land, onLate: late, lost: () => gl.isContextLost(),
        vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
        onBroken: plain,
        onEnd: (how) => { game = null; if (how === 'back') home(); else over() },
      })
      if (kit.TOUCH) listen()
    }) })
  }
  if (note.short) plain(); else start().catch((e) => { if (e.message !== R.OFF) plain() })

  return {
    off,
    /** 按了返回。true = 接住了，倒着放回交接那一格再回票夹；落地以后归掷骰那一屏 */
    back() {
      if (dead || landed) return false
      if (game) return game.back()
      wantBack = true
      return true
    },
    /** 点屏幕：左上角返回那一块倒着放，别处快进 */
    tap(x, y) {
      if (x < 60 && y < 110 && this.back()) return
      if (!game) return
      if (!kit.TOUCH) { game.fast(); return }
      hand.down(x, y); clearTimeout(quick)
      quick = setTimeout(() => { if (game && !hand.dragged) game.fast() }, 180)   // 稍等一下：拖开了就不是轻点
    },
    get landed() { return landed }, get t() { return game ? game.t : kit.HAND },
  }
}
module.exports = { create, take: R.take, give: R.give }
