'use strict'
// 进场在票夹页的接线，四套共用。signup/index.js 只在当前这张票开了掷骰时才取这份；没开的、圣诞颂歌走不到这里。
// 停着时把整屏和这一套的前半备好，画布一直藏在屏外；点了「开始游戏」才换上来演。票夹自己的界面不碰。
const R = require('./run.js')
const { shot } = require('./page-shot.js')
const DPR = 1.5, IDLE = 500, HOME = 2500
const FONT = '-apple-system,"PingFang SC","Helvetica Neue",sans-serif'

function create(page) {
  let canvas = null, half = null, rest = null, game = null, sig = '', shown = null, turn = 0, timer = null, home = null
  const now = () => Date.now(), raf = (fn) => canvas.requestAnimationFrame(fn), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  const item = () => (page.data.ticketList || [])[page.data.currentSwiperTicket]
  const key = () => { const t = item(), d = page.data; return t ? JSON.stringify([t.wKey, t.wEnter, t.wTitle, t.wSub, t.wTag, t.wImg, t.wGo, d.ticketList.length, d.currentTeam]) : '' }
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
    if (canvas) { canvas.width = canvas.height = 1; canvas = null }
    if (!page._unloaded && (page.data.enterWant || page.data.enterOn)) page.setData({ enterWant: false, enterOn: false })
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
    const kit = R.kit(item().wEnter), win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR), want = key()
    const gone = () => mine !== turn
    if (!canvas) {
      await new Promise((give) => page.setData({ enterWant: true }, give))
      const [box] = await query((q) => q.select('#enter').fields({ node: true, size: true }))
      if (gone()) return
      if (!box || !box.node) throw new Error('enter 没有画布')
      canvas = box.node
    }
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('enter 没有 WebGL')
    rest = R.createRest({ raf: (fn) => setTimeout(fn, 16), busy: () => !calm() })
    const let_ = rest.rest
    await let_()
    const items = await measure(W)
    if (gone()) return
    const pic = await shot({ deck: page._glass, make, rest: let_, W, H, dpr: page._glass.dpr, items, font: FONT })
    if (gone()) return
    const ready = await kit.front({ gl, w: W, h: H, dpr, make, rest: let_, page: pic })
    if (gone() || want !== key()) { ready.off(); if (!gone()) arm(); return }
    ready.draw(home ? kit.HAND : 0, now())
    half = ready
    shown = { kit, boxes: pic.boxes, W, H }
    sig = want
    if (home) { home = null; page.setData({ enterOn: true, enterDim: false }, () => act({ rev: true })) }
  }
  /** 停稳了就备。票换了、字变了重备；备好了没变就不动 */
  function arm() {
    if (game || !item() || !R.has(item().wEnter)) return
    if (sig && sig === key()) return
    clear()
    const mine = turn
    timer = setTimeout(() => {
      if (mine !== turn) return
      if (!calm()) { arm(); return }
      prepare(mine).catch((e) => { if (mine === turn) { off(); if (e.message !== R.OFF) page._enterBad = String(e.message) } })   // 这台手机画不了：以后点开始走 0.4 秒淡入
    }, IDLE)
  }
  const stay = () => { page.setData({ enterOn: false }); clear(); arm() }
  function act(o) {
    game = R.play(Object.assign({
      kit: shown.kit, half, side: 'front', raf, now,
      vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
      onBroken: () => { const url = o.url; stay(); if (url) o.fall() },
      onEnd: (how) => {
        game = null
        if (how !== 'turn') { stay(); return }
        const t = item(), c = shown.boxes[0]
        R.give({ look: t.wEnter, at: [c.x + c.w / 2, c.y + c.h / 2], key: t.wKey })
        // 关掉票夹再开，两页之间不滑。开不了就回到票夹
        wx.redirectTo({ url: o.url, fail: () => { R.take(); stay() } })
      },
    }, o))
  }
  return {
    arm, off,
    get busy() { return !!game },
    /** 点了「开始游戏」。true = 接住了；false = 还没备好或画不了，票夹走 0.4 秒淡入。fall 是中途坏了怎么走 */
    go(url, fall) {
      if (game) return true
      if (!half || sig !== key() || !calm()) { clear(); return false }
      page.setData({ enterOn: true })
      act({ url, fall })
      return true
    },
    /** 演着的时候点屏幕：点在返回那儿倒着放回去，别处快进 */
    tap(x, y) {
      if (!game) return
      const b = shown.boxes.find((q) => q.id === 'back')
      if (b && x < b.x + b.w + 12 && y > b.y - 12 && y < b.y + b.h + 12) game.back(); else game.fast()
    },
    /** 从游戏页倒着回来：备好以后从交接那一格放回去。太久没好就直接露出票夹 */
    home() { home = true; setTimeout(() => { if (home) { home = null; if (!page._unloaded) page.setData({ enterDim: false }) } }, HOME) },
  }
}
module.exports = { create }
