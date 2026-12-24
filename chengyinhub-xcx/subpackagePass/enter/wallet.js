'use strict'
// 进场在票夹页的接线，四套共用。signup/index.js 只在当前这张票开了掷骰时才取这份；没开的、圣诞颂歌走不到这里。
// 停着时把整屏和这一套的前半备好，画布一直藏在屏外；点了「开始游戏」才换上来演。票夹自己的界面不碰。
const R = require('./run.js')
const { shot, MOST } = require('./page-shot.js')
const { stuff, early, palOf } = require('./stuff.js')
const { current } = require('../../utils/pet-choice.js')
const DPR = 1.5, IDLE = 500, HOME = 2500
const FONT = '-apple-system,"PingFang SC","Helvetica Neue",sans-serif'

function create(page) {
  let canvas = null, half = null, rest = null, game = null, sig = '', shown = null, turn = 0, timer = null, home = null, style = ''
  const now = () => Date.now(), raf = (fn) => canvas.requestAnimationFrame(fn), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  const item = () => (page.data.ticketList || [])[page.data.currentSwiperTicket]
  const key = () => { const t = item(), d = page.data; return t ? JSON.stringify([t.wKey, t.wEnter, t.wLook, t.wTitle, t.wSub, t.wTag, t.wImg, t.wGo, d.ticketList.length, d.currentTeam, current()]) : '' }
  const calm = () => { const g = page._glass; return !!g && !g.dead && !g.raf && !g.drag && !g.pending && page.data.glassOn && !page.data.flipped && !page._hidden }
  const query = (fill) => new Promise((give) => { const q = wx.createSelectorQuery().in(page); fill(q); q.exec(give) })

  function clear() {
    turn += 1
    clearTimeout(timer)
    if (rest) rest.off()
    if (game) game.stop()
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } }
    rest = game = half = shown = null
    sig = ''
  }
  function off() {
    clear()
    style = ''
    if (canvas) { canvas.width = canvas.height = 1; canvas = null }
    if (!page._unloaded && (page.data.enterWant || page.data.enterOn)) page.setData({ enterWant: false, enterOn: false })
  }

  const save = (cv) => new Promise((give) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: (r) => give(r.tempFilePath), fail: () => give('') }))

  /** 前半的最后一格读成一张画布：先在显卡里抄一份，再一条一条读，不站着等。这一套绑着的贴图原样放回去 */
  async function last(front, kit, gl, let_) {
    const w = canvas.width, h = canvas.height, cv = make(w, h), x = cv.getContext('2d'), unit = gl.getParameter(gl.ACTIVE_TEXTURE), was = gl.getParameter(gl.TEXTURE_BINDING_2D), t = gl.createTexture(), f = gl.createFramebuffer()
    front.draw(kit.HAND, now())
    gl.bindTexture(gl.TEXTURE_2D, t)
    ;[[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v))
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0)
    gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, was)
    for (let y = 0; y < h; y += 128) {
      await let_()
      const n = Math.min(128, h - y), px = new Uint8Array(w * n * 4), d = x.createImageData(w, n), row = w * 4
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      gl.readPixels(0, h - y - n, w, n, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      for (let i = 0; i < n; i += 1) d.data.set(px.subarray((n - 1 - i) * row, (n - i) * row), i * row)
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255
      x.putImageData(d, 0, y)
    }
    gl.deleteFramebuffer(f); gl.deleteTexture(t)
    return cv
  }

  /** 标题、按钮、队伍这几样现在在哪、多大 */
  async function measure(W) {
    const r = W / 750, t = item(), text = { size: true, rect: true, computedStyle: ['color', 'fontSize', 'fontWeight'] }
    const got = await query((q) => ['.wl-nav__b', '.wl-start', '.team-entry', '.team-entry__k', '.team-entry__v', '.team-entry__n'].forEach((s) => q.select(s).fields(text)))
    const box = (b) => ({ x: b.left, y: b.top, w: b.width, h: b.height }), [title, go, line, ...words] = got, out = []
    const nav = page.data.navTop - page.data.navH / 2
    out.push(Object.assign({ id: 'back' }, { x: 12 * r, y: nav - 32 * r, w: 64 * r, h: 64 * r }))
    if (title) out.push(Object.assign({ id: 'title', text: '票夹' }, box(title)))
    if (go) out.push(Object.assign({ id: 'go', text: t.wGo || '开始游戏' }, box(go)))
    if (line) {
      const team = page.data.currentTeam || {}, say = ['我的队伍', team.title, team.joinedCount + '/' + team.maxMembers]
      out.push(Object.assign({ id: 'line', parts: words.map((b, i) => b && Object.assign({ text: say[i], color: b.color, size: parseFloat(b.fontSize) || 28 * r, weight: b.fontWeight }, box(b))).filter(Boolean) }, box(line)))
    }
    return out
  }
  async function prepare(mine) {
    const kit = R.kit(item().wEnter), win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR, MOST / Math.max(W, H)), want = key(), t = item(), pal = palOf(t.wLook), pet = current()
    const gone = () => mine !== turn
    if (canvas && style !== t.wEnter) {   // 抗锯齿一块画布只能定一次，换一套就换一块
      canvas = null
      await new Promise((give) => page.setData({ enterWant: false }, give))
      if (gone()) return
    }
    style = t.wEnter
    if (!canvas) {
      await new Promise((give) => page.setData({ enterWant: true }, give))
      const [box] = await query((q) => q.select('#enter').fields({ node: true, size: true }))
      if (gone()) return
      if (!box || !box.node) throw new Error('enter 没有画布')
      canvas = box.node
    }
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: !!kit.AA })
    if (!gl) throw new Error('enter 没有 WebGL')
    rest = R.createRest({ raf: (fn) => setTimeout(fn, 16), busy: () => !calm() })
    const let_ = rest.rest
    await let_()
    const items = await measure(W)
    if (gone()) return
    const pic = await shot({ deck: page._glass, make, rest: let_, W, H, dpr: page._glass.dpr, items, font: FONT })
    if (gone()) return
    const more = await stuff({ style, kit, half: 'front', pal, who: pet, gl, canvas, W, H, make, rest: let_ })
    if (gone()) return
    const c = pic.boxes[0], o = Object.assign({ gl, w: W, h: H, dpr, make, rest: let_, page: pic, at: [c.x + c.w / 2, c.y + c.h / 2], seed: Number(t.ownerId) || 7 }, more)
    const ready = await kit.front(o)
    if (gone() || !ready) { if (ready) ready.off(); if (!gone()) throw new Error('enter 画不了'); return }
    half = ready
    const file = await save(await last(ready, kit, gl, let_))   // 交接那一格存成一张图，游戏页一出来先放它
    if (gone()) return
    if (want !== key()) { arm(); return }
    if (!file) throw new Error('enter 盖布没存下')
    ready.draw(home ? kit.HAND : 0, now())
    shown = { kit, page: { canvas: pic.canvas, boxes: pic.boxes }, at: o.at, pal, pet, file, gl }
    sig = want
    if (home) { home = null; page.setData({ enterOn: true, enterDim: false }, () => act({ rev: true })) }
  }
  /** 停稳了就备。票换了、字变了重备；备好了没变就不动 */
  function arm() {
    if (game || !item() || !R.has(item().wEnter)) return
    if (sig && sig === key()) return
    clear()
    const mine = turn, s = item().wEnter
    early({ style: s, who: current(), kit: R.kit(s), pal: palOf(item().wLook) })
    timer = setTimeout(() => {
      if (mine !== turn) return
      if (!calm()) { arm(); return }
      prepare(mine).catch((e) => { if (mine === turn) { off(); if (e.message !== R.OFF && !e.net) page._enterBad = String(e.message) } })   // 这台手机画不了：以后点开始走 0.4 秒淡入。图没取到的不算，下次停稳再取
    }, IDLE)
  }
  const stay = () => { page.setData({ enterOn: false }); clear(); arm() }
  function act(o) {
    game = R.play(Object.assign({
      kit: shown.kit, half, side: 'front', raf, now, lost: () => shown.gl.isContextLost(),
      vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
      onBroken: () => { const url = o.url; stay(); if (url) o.fall() },
      onEnd: (how) => {
        game = null
        if (how !== 'turn') { stay(); return }
        const t = item(), note = { look: t.wEnter, pal: shown.pal, pet: shown.pet, at: shown.at, page: shown.page, pic: shown.file }
        R.give(note)
        // 游戏页取分包里的口信要等一下，第一格等不了：图和底色先放在 globalData 上
        const app = getApp().globalData
        app.enter = { pic: note.pic, since: now() }
        // 关掉票夹再开，两页之间不滑。开不了就回到票夹
        wx.redirectTo({ url: o.url, fail: () => { R.take(); app.enter = null; stay() } })
      },
    }, o))
  }
  return {
    arm, off,
    get busy() { return !!game }, get ready() { return !!sig }, get t() { return game ? game.t : 0 },
    /** 点了「开始游戏」。true = 接住了；false = 还没备好或画不了，票夹走 0.4 秒淡入。fall 是中途坏了怎么走 */
    go(url, fall) {
      if (game) return true
      R.mark('press')
      if (!half || sig !== key() || !calm()) { clear(); return false }
      page.setData({ enterOn: true })
      act({ url, fall })
      return true
    },
    /** 演着的时候点屏幕：点在返回那儿倒着放回去，别处快进 */
    tap(x, y) {
      if (!game) return
      const b = shown.page.boxes.find((q) => q.id === 'back')
      if (b && x < b.x + b.w + 12 && y > b.y - 12 && y < b.y + b.h + 12) game.back(); else game.fast()
    },
    /** 从游戏页倒着回来：备好以后从交接那一格放回去。太久没好就直接露出票夹 */
    home() { home = true; setTimeout(() => { if (home) { home = null; if (!page._unloaded) page.setData({ enterDim: false }) } }, HOME) },
  }
}
module.exports = { create }
