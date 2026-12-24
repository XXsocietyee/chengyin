'use strict'
// 进场在游戏页的接线，四套共用。pages/play/utils/play-order.js 的 enter 那一步取到口信才来取这份。
// 盖布（交接那一格的图）从页面第一格就盖着；画布备好、画出同一格以后撤掉它，接着演后半。
const R = require('./run.js')
const { stuff, cellOf } = require('./stuff.js')
const { MOST } = require('./page-shot.js')
const DPR = 1.5
const RISE = 1300    // 掷骰那一屏从开起来到地平线抬到位、骰子落定、淡进来，要这么久
const STAND = 4000   // 停在交接那一格等掷骰屏备齐，从页面开起来算最多这么久；到点照演，没备完的边演边备
const LAST = 12000   // 底下一直没画出来也不能一直盖着

/** page 是故事页，o = { note 口信, done() 这一步走完, away(note) 按了返回要回票夹 } */
function create(page, { note, done, away }) {
  const kit = R.kit(note.look), now = () => Date.now(), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  let canvas = null, half = null, rest = null, game = null, stopFade = null, dead = false, landed = false, wantBack = false, up = 0, t0 = now(), landAt = 0
  const raf = (fn) => (canvas ? canvas.requestAnimationFrame(fn) : setTimeout(fn, 16)), set = (o) => { if (!dead) page.setData(Object.fromEntries(Object.entries(o).map(([k, v]) => ['enterIn.' + k, v]))) }

  function off() {
    if (dead) return
    dead = true
    if (rest) rest.off()
    if (game) game.stop()
    if (stopFade) stopFade()
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } }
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
  /** 动起来以前：正文到了就让掷骰那一屏先挂好、备齐、停着。真 = 可以动了 */
  function set_() {
    const d = page.data, d1 = d.dice || {}
    if (now() - t0 > STAND || d.emptyTip || d.showFinish || casting()) return true
    if (d.loading || !d.order) return false
    return !d1.on || !!d1.plain || !page._diceAhead || page._diceAhead()
  }
  let calm = false
  const prep = () => { if (dead || calm) return; calm = set_(); if (calm) R.mark('set', { late: now() - t0 > STAND }); else setTimeout(prep, 50) }
  /** 底下那一屏画出来、站稳了没有 */
  function shown(rise = RISE) {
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
  }
  /** 画不出来：图一直盖着，齐了就开底下那一屏，站稳了淡掉。演到一半才画不出的，图是交接那一格（星尘那格几乎全黑），不等站稳：底下一出来就淡，看着它自己升起来 */
  function plain() {
    if (dead) return
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } half = null }
    game = null
    set({ pic: note.pic, cv: false })
    canvas = null
    const look = () => {
      if (dead) return
      if (wantBack && !landed) { home(); return }
      if (!landed && (ready() || now() - t0 > R.WAIT)) { late(); land() }
      if (landed && shown(note.short ? RISE : 60)) { stopFade = R.fade({ set: (v) => set({ fade: v }), raf, now, out: true, then: over }); return }
      setTimeout(look, 60)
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
    const base = { gl, w: W, h: H, dpr, make, rest: rest.rest, at: note.at, page: note.page, W, H }
    const o = Object.assign(base, await stuff(Object.assign({ style: note.look, kit, half: 'back', pal: note.pal, who: note.pet, canvas }, base)))
    if (dead) return
    o.buddy.live = o.buddy.now = live
    o.under = () => (up ? now() - up : 0)
    half = await kit.back(o)
    if (!half) throw new Error('enter 画不了')
    if (dead) { half.off(); return }
    half.draw(kit.HAND, now())
    let s0 = 0
    const go = () => {
      game = R.play({
        kit, half, side: 'back', raf, now, ready, spent: now() - s0, rise: RISE + 100, shown, onLand: land, onLate: late, lost: () => gl.isContextLost(),
        vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
        onBroken: plain,
        onEnd: (how) => { game = null; if (how === 'back') home(); else over() },
      })
    }
    // 画布上已经是同一格了，撤图。掷骰屏没备齐就停在这一格，雨照下、灯照闪
    const stand = () => {
      if (dead) return
      if (wantBack) { home(); return }
      if (!s0) { s0 = now(); set({ pic: '' }); R.mark('alive') }
      if (calm) { go(); return }
      try { if (gl.isContextLost()) throw new Error('画布丢了'); if (half.idle) half.idle(now() - s0) } catch (e) { plain(); return }
      raf(stand)
    }
    raf(() => { if (dead) return; half.draw(kit.HAND, now()); raf(stand) })   // 画布上已经连着两格是同一格了，再撤图：只画一格，真机上可能还没出来
  }
  R.mark('page')
  prep()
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
    tap(x, y) { if (x < 60 && y < 110 && this.back()) return; if (game) game.fast() },
    get landed() { return landed }, get t() { return game ? game.t : kit.HAND },
  }
}
module.exports = { create, take: R.take, give: R.give }
