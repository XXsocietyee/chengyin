'use strict'
// 进场在票夹页的接线，四套共用。signup/index.js 只在当前这张票开了掷骰时才取这份；没开的、圣诞颂歌走不到这里。
// 停着时把整屏和这一套的前半备好，画布一直藏在屏外；点了「开始游戏」才换上来演。票夹自己的界面不碰。
// 点了还没备好（新装的手机第一次点，分包和图还在路上）：票马上浮起来等，按钮上一根条照到了几样走（signup/index.js 的 _enterLift）；票的分包和图到了就往下一沉，从原处接着飞；骰子和故事页那两个大分包飞的时候接着取，还没到就停在这一套自己会动的画面上（run.js 的 STAY）。一直没到：票飞回来，按钮写「再试一次」。减弱动态、画不了、等太久：把票夹此刻画成一张图，盖着换页，游戏页开好了再淡掉（short）。WebView 续玩淡到容器底色，交页后不重放票面。
const R = require('./run.js')
const { shot, flat, MOST } = require('./page-shot.js')
const { stuff, early, palOf } = require('./stuff.js')
const A = require('./ahead.js'), { pack, has, warm } = A
const Hand = require('./hand.js')
const { cut: sidesOf } = require('./sides.js')
const { current } = require('../../utils/pet-choice.js')
const DPR = 1.5, IDLE = 500, HOME = 2500
const FRAMES = 3000    // 换上画布要的那两格，最多等这么久
const HOLD = 6000      // 东西都下来了，最多再等它备这么久
const GET = 20000      // 从点下去算，连下载一共最多等这么久，和掷骰那一屏等分包一样
const SOON = 60000     // 先读着的那两份放这么久
const DISSOLVE = 420   // 图盖到票夹上要这么久，和 .enter-dim 的淡入一样
const ROW = ['id', 'ownerType', 'ownerId', 'registrationStatus', 'paymentStatus', 'usableState', 'usableFrom', 'usableUntil', 'expiresAt', 'clearState', 'topicCompleted', 'manualRefundCaseStatus', 'serverNow', 'party', 'refundApplication', 'exploreProgress', 'invitationId', 'topicId', 'topicName', 'topicCover']
const TOPIC = ['id', 'name', 'imgUrl', 'subtitle', 'productType', 'endDate', 'diceOn', 'lookJson'], some = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]))
const FONT = '-apple-system,"PingFang SC","Helvetica Neue",sans-serif'

function create(page) {
  let canvas = null, half = null, rest = null, game = null, sig = '', shown = null, turn = 0, timer = null, home = null, style = '', doing = '', wait = null, cut = 0, lift = false, got = false, sky = false, late = false
  let pending = null
  const hand = Hand.create(), now = () => Date.now(), raf = (fn) => canvas.requestAnimationFrame(fn), make = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height })
  const item = () => (page.data.ticketList || [])[page.data.currentSwiperTicket]
  // 追加别的票、队伍信息到了，只需重画，不取消当前票的点击。
  const target = () => {
    const t = item()
    return t && !t.wLocked && JSON.stringify([page._walletOwner, t.wKey, String(t.id), t.kind, String(t.ownerId), t.wGo, t.wEnter, t.wSoft])
  }
  const valid = id => {
    const app = getApp()
    return id && id === target() && !page._unloaded && !page._hidden
      && (!app.getUserID || String(app.getUserID() || '') === page._walletOwner)
  }
  let covering = null
  const uncover = () => {
    covering = null
    if (!page._unloaded) page.setData({ enterDim: false, enterBack: '', enterPic: '', enterCut: false, enterFar: false, enterGo: null })
  }
  const key = () => { const t = item(), d = page.data; return t ? JSON.stringify([t.wKey, t.wEnter, t.wLook, t.wTitle, t.wSub, t.wTag, t.wImg, t.wGo, d.ticketList.length, d.currentTeam, current()]) : '' }
  const calm = () => { const g = page._glass; return !!g && !g.dead && !g.raf && !g.drag && !g.pending && page.data.glassOn && !page.data.flipped && !page._hidden }
  const query = (fill) => new Promise((give) => { const q = wx.createSelectorQuery().in(page); fill(q); q.exec(give) })

  function clear() {
    turn += 1
    clearTimeout(timer)
    pending = null
    if (rest) rest.off()
    if (game) game.stop()
    hand.stop()
    if (half) { try { half.off() } catch (e) { /* 画布已经没了 */ } }
    rest = game = half = shown = null
    sig = doing = ''
    lift = got = false
  }
  /** 不等了。keep：票先别放下来，后面还接着用 */
  const quit = (keep) => {
    if (!wait) return
    clearTimeout(wait.timer)
    wait.record?.release?.()
    wait = null
    if (!keep && !page._unloaded) page._enterDrop()
  }
  // 票夹自己的 renderer 不能代表游玩页。优先用本进程实测，冷开按游玩页的平台区间。
  function darkResume(t) {
    if (!t?.wSoft || t.wGo !== '继续游戏' || t.kind === 'activity') return false
    const last = getApp()._playRenderer
    if (last === 'skyline' || last === 'webview') return last === 'webview'
    return ['android', 'ohos', 'harmonyos'].includes(wx.getDeviceInfo?.()?.platform)
  }
  function ahead() {
    if (sky || typeof wx.preloadSkylineView !== 'function' || darkResume(item())) return
    sky = true
    try { wx.preloadSkylineView({ fail() {} }) } catch (e) { /* 老版本没有，照旧 */ }
  }
  /** 浮着等，最多 ms，到点叫 end */
  function stand(o, ms, end) {
    const w = wait = Object.assign({ key: target(), by: now() + ms }, o)
    w.end = () => { if (wait === w) end(w) }
    w.timer = setTimeout(w.end, ms)
    page._enterLift()
    bar()
    return w
  }
  /** 条照真的到了几样走：票的分包（这份代码在跑，就是到了）、图，剩下的是备 */
  const bar = () => { if (wait) page._enterBar(20 + (got ? 60 : 0) + (sig ? 20 : 0)) }
  /** 没等到：落回原处，按钮写「再试一次」。底下照样接着取 */
  const again = () => { quit(true); page._enterDrop(true) }
  /** 东西都下来了，只剩备：不用再留那么久 */
  const soon = () => { bar(); if (wait && !wait.short && got) { clearTimeout(wait.timer); wait.timer = setTimeout(wait.end, Math.min(HOLD, Math.max(0, wait.by - now()))) } }
  function off() {
    clear()
    quit()
    cut += 1
    if (covering) uncover()
    style = ''
    if (canvas) { canvas.width = canvas.height = 1; canvas = null }
    if (!page._unloaded && (page.data.enterWant || page.data.enterOn)) page.setData({ enterWant: false, enterOn: false, enterShow: false })
  }

  const save = (cv, type) => new Promise((give) => wx.canvasToTempFilePath({ canvas: cv, fileType: type || 'png', quality: 0.92, success: (r) => give(r.tempFilePath), fail: () => give('') }))
  /** 从上到下八段各是什么颜色：图还没解开的那一两格垫在底下，不是黑的，也不是一整片 */
  const tintOf = (cv) => {
    const s = make(1, 8), x = s.getContext('2d')
    x.drawImage(cv, 0, 0, 1, 8)
    const d = x.getImageData(0, 0, 1, 8).data
    return 'linear-gradient(180deg,' + Array.from({ length: 8 }, (_, i) => 'rgb(' + Array.from(d.slice(i * 4, i * 4 + 3)).join() + ') ' + (6.25 + i * 12.5) + '%').join() + ')'
  }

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
    ahead()
    const kit = R.kit(item().wEnter), win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR, MOST / Math.max(W, H)), want = key(), t = item(), pal = palOf(t.wLook), pet = current()
    const gone = () => mine !== turn
    doing = want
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
    rest = R.createRest({ raf: (fn) => setTimeout(fn, 16), busy: () => !calm(), hurry: () => !!wait })
    const let_ = rest.rest
    await let_()
    const items = await measure(W)
    if (gone()) return
    const pic = await shot({ deck: page._glass, make, cancelled: gone, rest: let_, W, H, dpr: page._glass.dpr, items, font: FONT })
    if (gone()) return
    const cache = {}
    const clock = getApp().globalData?._firstClock
    if (clock) clock.mark('frontAssets')
    const more = await stuff({ style, kit, cache, cancelled: gone, half: 'front', pal, who: pet, gl, canvas, W, H, make, rest: let_ })
    if (gone()) return
    if (clock) clock.mark('frontReady')
    got = true
    soon()
    const c = pic.boxes[0], o = Object.assign({ gl, w: W, h: H, dpr, make, rest: let_, page: pic, touch: hand.touch, at: [c.x + c.w / 2, c.y + c.h / 2], seed: Number(t.ownerId) || 7 }, more)
    const ready = await kit.front(o)
    if (gone() || !ready) { if (ready) ready.off(); if (!gone()) throw new Error('enter 画不了'); return }
    half = ready
    const end = await last(ready, kit, gl, let_), file = await save(end)   // 交接那一格存成一张图，游戏页一出来先放它
    if (gone()) return
    const near = await beside(pic.canvas)
    if (gone()) return
    // 玩家已经点了在等就不先跑故事页的代码（新装第一次点跑得久，过了 HOLD 会退成短版、进场整段不演）：飞到停下来的地方再跑
    if (!wait && has('play')) warm(() => (gone() || wait || lift || game ? Promise.reject(new Error(R.OFF)) : let_())).catch(() => {})
    if (want !== key()) { arm(); return }
    if (!file) throw new Error('enter 盖布没存下')
    ready.draw(home ? kit.HAND : 0, now())
    shown = { kit, cache, page: { canvas: pic.canvas, boxes: pic.boxes }, at: o.at, pal, pet, file, near, tint: tintOf(end), gl }
    sig = want
    doing = ''
    if (home) { home = null; show(kit.HAND, () => { page.setData({ enterDim: false }); act({ rev: true }) }, () => { page.setData({ enterDim: false }); stay() }) }
    begin()
  }
  /** 等着的时候换了票：不等了 */
  const check = () => {
    if (wait && !valid(wait.key)) quit()
    if (covering && !valid(covering)) { cut += 1; uncover() }
  }
  /** 停稳了就备。票换了、字变了重备；备好了没变就不动 */
  function arm() {
    if (game || lift || !item() || !R.has(item().wEnter)) return
    if (sig && sig === key() || doing && doing === key()) return   // 备好了、正在备同一张：不从头来
    check()
    clear()
    doing = key()
    const mine = turn, s = item().wEnter
    Promise.all([pack('run'), pack('play')])
    early({ style: s, who: current(), kit: R.kit(s), pal: palOf(item().wLook) })
    pending = () => {
      if (mine !== turn) return
      pending = null
      if (!calm()) { doing = ''; arm(); return }
      prepare(mine).catch((e) => {
        if (mine !== turn) return
        const w = wait
        quit(true); off()
        if (e.message !== R.OFF && !e.net) page._enterBad = String(e.message)
        if (w && e.message !== R.OFF && valid(w.key)) short(w.url, w.fall, w.by)
        else if (w) page._enterDrop()
      })
    }
    timer = setTimeout(pending, IDLE)
  }
  const stay = () => { page.setData({ enterOn: false, enterShow: false }); clear(); arm() }
  /** 换上来：画布先挪到屏上、几乎透明地画满两格，真的出来了才露，票夹这才算撤。不这样，真机上刚挪过来那一格是黑的 */
  function show(t, then, lost) {
    let guard = null
    const mine = turn, two = (n) => raf(() => { if (mine !== turn || !half) return; half.draw(t, now()); if (n) two(n - 1); else { clearTimeout(guard); lift = false; page.setData({ enterShow: true }); then() } })
    lift = true
    guard = setTimeout(() => { if (mine === turn) lost() }, FRAMES)   // 那两格一直不来：透明画布还盖着整屏，点不动
    page.setData({ enterOn: true, enterShow: false }, () => two(1))
  }
  /** 画布换不上来：收掉它，这一下照短版进 */
  function missed(url, fall, id, by) { stay(); if (valid(id)) short(url, fall, by) }
  function act(o) {
    getApp().globalData?._firstClock?.mark('flight')
    let heatBy = 0, ask = null, bad = false
    // 正文包到就能交接。骰子和局状态在后半段并行等；预热只借转场的时间。
    const ready = (t) => {
      if (has('play')) {
        if (!heatBy && !A.warmed && t > shown.kit.STAY - 400) {
          heatBy = Math.min(o.by, now() + DISSOLVE)
          warm(() => new Promise((f) => raf(f))).catch(() => {})
        }
        return A.warmed || !!heatBy && now() >= heatBy
      }
      if (!ask) ask = pack('play').then(() => { ask = null })
      if (now() > o.by && game && !bad) { bad = true; game.back() }   // 一直没到：票飞回原处
      return false
    }
    game = R.play(Object.assign({
      kit: shown.kit, half, side: 'front', raf, now, ready: o.url ? ready : null, lost: () => shown.gl.isContextLost(),
      vib: (v) => { try { wx.vibrateShort({ type: Array.isArray(v) || v > 30 ? 'medium' : 'light', fail() {} }) } catch (e) { /* 不震也行 */ } },
      onBroken: () => { const { url, fall } = o; game = null; hand.stop(); stay(); if (url && valid(o.id)) short(url, fall) },
      onEnd: (how) => {
        game = null
        hand.stop()
        if (how !== 'turn' || !valid(o.id)) { stay(); if (bad) page._enterDrop(true); return }
        const t = item(), note = { look: t.wEnter, pal: shown.pal, pet: shown.pet, at: shown.at, page: shown.page, cache: shown.cache, pic: shown.file, tint: shown.tint, keep: half.keep ? half.keep() : null }
        leave(o.url, note, stay, shown.near, o.id)
      },
    }, o))
    if (shown.kit.TOUCH) hand.tilt(wx)
    // 活动包不参与首帧。小程序基础库未提供 loadSubpackage 时，异步取包内纯函数。
    if (o.url) {
      if (typeof wx.loadSubpackage === 'function') wx.loadSubpackage({ name: 'subpackageActivity', fail() {} })
      else if (typeof require.async === 'function') require.async('../../pages/activity/utils/sum-roll.js').catch(() => {})
    }
  }
  /** 关掉票夹再开，两页之间不滑。开不了就叫 fail 回到票夹 */
  function leave(url, note, fail, near, id) {
    if (!valid(id)) { fail(); return }
    const saved = ticket()
    if (item().id && !saved) { fail(); return }
    R.give(note)
    // 游戏页取分包里的口信要等一下，第一格等不了：图和底色先放在 globalData 上
    const app = getApp().globalData
    if (app._firstClock) app._firstClock.mark('navigate')
    app.enter = { back: note.back, pic: note.pic, tint: note.tint, short: note.short, since: now() }
    app.enterTicket = saved
    if (app.enterTicket && near) app.enterTicket.near = near   // 左右两张票露出来的那一截：护照合上的时候跟着底一起浮出来
    wx.redirectTo({ url, fail: () => { R.take(); app.enter = app.enterTicket = null; fail() } })
  }
  /** 票夹这就关了：现在这张票留在内存里，半路退回来新开的那张票夹先摆它（signup/index.js 的 _leftHand）。只挑排版要的，手机号、入场码不带 */
  function ticket() {
    const t = item()
    if (!t) return null
    const key = t.wSeat ? '_seat' : '_topic', same = (r) => String(t.wSeat ? 'seat-' + r.invitationId : r.id) === String(t.id)
      && String((r.cmsTopic || {}).id || r.ownerId) === String(t.ownerId) && Number(r.ownerType) !== 2
    // 列表还没取回时，屏上显示的是护照交过来的那一行。
    const row = ((page[key] || {}).list || []).find(same) || (page._hand && page._hand.rows[key] || []).find(same)
    if (!row) return null
    const saved = some(row, ROW)
    if (row.cmsTopic) {
      saved.cmsTopic = some(row.cmsTopic, TOPIC)
      // 轮播图补出的封面也要跟票回来，只带卡面选中的这一张。
      if (!String(saved.cmsTopic.imgUrl || '').trim() && t.wImg) saved.cmsTopic.imgUrl = t.wImg
    }
    return { key, row: saved, owner: page._walletOwner, topicId: t.ownerId, record: t.wGo === '查看记录' }
  }
  /** 等着的、备好了：换上来演 */
  function begin() {
    if (!wait || wait.short || !half || sig !== key() || !calm()) return false
    const { url, fall, by, key: id } = wait, mine = turn
    quit(true)
    lift = true   // 沉下去这一下也算演着，再点不算
    page._enterDrop().then(() => { if (mine === turn && half) show(0, () => act({ url, fall, by, id }), () => missed(url, fall, id, by)) })
    return true
  }

  /** 正中那张票在屏上哪里，和 .wt、玻璃卡带同一套数 */
  const cardOf = () => { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = w.windowWidth, H = w.windowHeight, r = W / 750; return { x: 86.5 * r, y: Math.max(H / 2 - 414 * r, 290 * r), w: 577 * r, h: 865 * r, r: 54 * r, W, H } }
  /** 左右两张露出来的那一截。剪不成就不带，换页照走 */
  const beside = async (cv) => { try { const c = cardOf(); return page.data.ticketList.length > 1 ? await save(sidesOf(cv, c.W, c, make)) : '' } catch (e) { return '' } }
  // 续玩不演开场。趁票停着先启动 Skyline，分片跑正文模块，不提前读会变的进度。
  let preparing
  function prepareRead() {
    const id = target()
    if (!valid(id) || wait || covering || preparing === id) return
    ahead()
    if (darkResume(item())) {
      pack('kit')
      pack('run').then(ok => { if (ok && valid(id) && !wait) A.idle(current()) })
    }
    if (A.warmed) return
    preparing = id
    const active = () => preparing === id && !wait && !covering && valid(id)
    pack('play').then(ok => {
      if (ok && active()) return warm(() => new Promise(resolve => setTimeout(resolve, 16)), active)
    }).catch(() => {}).then(() => { if (preparing === id) preparing = null })
  }
  /** 停在一张走完的票上：护照要的两份数先读着，点了不用现等。一分钟里有效，故事页拿走就没了（dice-run.js 的 _diceSoonOf） */
  function peek(resume) {
    const t = item(), app = getApp(), g = app.globalData || {}
    if (!resume && t && t.wSoft && t.wGo === '继续游戏' && t.kind !== 'activity') { prepareRead(); return }
    if (!t || !t.wSoft || !resume && t.wGo !== '查看记录' || t.kind === 'activity' || !app.sendRequest) return
    const owner = page._walletOwner, previous = g.recordSoon
    const mine = () => owner && owner === page._walletOwner && typeof app.getUserID === 'function' && String(app.getUserID() || '') === owner
    if (!mine()) {
      if (previous && previous.owner === owner) {
        if (typeof previous.release === 'function') previous.release()
        g.recordSoon = null
      }
      return
    }
    const topicId = String(t.ownerId), generation = String(app._loginEpoch || 0)
    if (!resume && previous && previous.owner === owner && previous.topicId === topicId && now() - previous.at < SOON) return
    // 进页前也可能断网。只在这份预读有效期间跟随现有网络状态，交接后由故事页接管。
    if (previous && typeof previous.release === 'function') previous.release()
    const record = { topicId, generation, owner, at: now() }
    if (resume) {
      g.recordSoon = null
      resume.record = record
      record.epoch = generation
    } else g.recordSoon = record
    const owns = () => (g.recordSoon === record || resume && wait === resume && resume.record === record && valid(resume.key)) && mine()
    const live = () => owns() && String(app._loginEpoch || 0) === generation
    // 同人重登仍可读正文，故事页按原代次拒绝回看；旧代次不再预读或交接局状态。
    const ask = (go, valid = live) => new Promise(f => go({ success: r => f(valid() && r && Number(r.code) === 200 ? r : null), miss: () => f(null) }))
    if (app.networkStatus && typeof app.networkStatus.subscribe === 'function') {
      const off = app.networkStatus.subscribe(lost => { if (lost) record.generation = null })
      if (typeof off === 'function') {
        const timer = setTimeout(() => { record.generation = null; off(); record.release = null }, SOON)
        record.release = () => { clearTimeout(timer); off(); record.release = null }
      }
    }
    const nodes = ask(({ success, miss }) => app.sendRequest({ url: '/api/play/nodes', method: 'GET', data: { topicId }, hideLoading: true, autoErrorToast: false, success, successStatusAbnormal: miss, fail: miss }), owns)
    const state = (sessionId) => ask(({ success, miss }) => app.sendRequest({ url: '/api/play/check/run/state', method: 'GET', data: { topicId, sessionId, pet: current() }, hideLoading: true, autoErrorToast: false, success, successStatusAbnormal: miss, fail: miss }))
    record.nodes = nodes
    record.state = nodes.then(r => {
      const id = r?.data?.routeState?.sessionId
      if (!id || !live()) return null
      if (resume) record.sessionId = id
      return state(id)
    })
    if (resume) {
      record.state.then(() => { record.ready = true }, () => {})
      return
    }
    pack('run')
    if (!wait || !wait.short) pack('play')   // 短版换页已在等正文，追加票时不再叫一次
  }
  /** 票夹此刻的样子，画成一张 */
  async function still(cancelled) {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), W = win.windowWidth, H = win.windowHeight, dpr = Math.min(win.pixelRatio || 2, DPR), o = { make, W, H, dpr, items: await measure(W), font: FONT }, g = page._glass
    if (cancelled()) throw new Error(R.OFF)
    if (g && !g.dead && page.data.glassOn) return (await shot(Object.assign(o, { deck: g, cancelled: () => cancelled() || g !== page._glass, rest: () => new Promise((f) => setTimeout(f, 0)) }))).canvas
    const all = page.data.ticketList, n = all.length, i = page.data.currentSwiperTicket, at = (k) => (n > 1 ? all[(i + k + n) % n] : null)
    const load = (src) => new Promise((give) => { const im = make(1, 1).createImage(); im.onload = () => give(im); im.onerror = () => give(null); setTimeout(give, 1200, null); im.src = src })
    return (await flat(Object.assign(o, { cancelled, list: [all[i], n > 2 || i > 0 ? at(-1) : null, n > 2 || i < n - 1 ? at(1) : null], load }))).canvas
  }
  /** 短版：图淡进来盖住票夹（几乎一样），再换页；游戏页拿它盖着，底下那一屏站稳了淡掉。连图都画不出就叫 fall，照平常开页。
   *  故事页的分包还没到就先停在票夹上等它（到 by 为止），不然换过去是「加载中」和黑屏 */
  async function short(url, fall, by) {
    const t = item()
    quit(true)
    off()
    const w = await new Promise((give) => {
      const o = stand({ url, fall, short: true }, Math.max(0, (by || now() + GET) - now()), give)
      if (has('play')) o.end(); else pack('play').then(o.end)
    })
    if (w !== wait) return
    if (!valid(w.key)) { quit(); return }
    if (!has('play')) { again(); return }
    ahead()
    const mine = cut, left = () => mine !== cut || page._unloaded || page._hidden
    // 绘制、两张图并行导出、预热各等至多三秒，超时沿用普通开页。
    const bounded = async job => {
      let timer
      const limit = new Promise((_, reject) => { timer = setTimeout(reject, 3000, new Error('慢')) })
      try { return await Promise.race([job, limit]) } finally { clearTimeout(timer) }
    }
    try {
      const dark = darkResume(t)
      if (dark) {
        // 只在点下时读本局。仍留在票夹里，按实际完成的工作更新按钮。
        peek(w)
        const active = () => !left() && w === wait && valid(w.key)
        const record = w.record
        let progress = 20
        const step = () => { if (active()) page._enterBar(progress += 14) }
        const ready = A.prepare(t.wSoft, record, active, step, back => { if (active()) w.back = back })
        await bounded(Promise.all([ready,
          warm(() => new Promise(f => setTimeout(f, 16)), active).then(step), pack('kit').then(step), pack('run').then(step)])).catch(() => {})
        if (!active()) { if (w === wait) quit(); return }
        if (record && record.epoch !== String(getApp()._loginEpoch || 0)) { quit(); return }
        // 不能把没回话的请求交给新页一直等。
        if (record && !record.ready) { record.release?.(); w.record = null }
      }
      // 多张票仍为护照返场保留两侧边图，单张续玩连画布也不建。
      const frame = dark && page.data.ticketList.length === 1 ? null : still(() => left() || w !== wait || !valid(w.key))
      const [cv, go] = await bounded(Promise.all([frame, query((q) => q.select('.wl-start').fields({ rect: true, size: true })).catch(() => null)]))
      if (left() || w !== wait) return
      if (!valid(w.key)) { quit(); return }
      const [pic, near] = await bounded(Promise.all([dark ? '' : save(cv, 'jpg'), beside(cv)]))
      if (left() || w !== wait) return
      if (!valid(w.key)) { quit(); return }
      if (!dark && !pic) throw new Error('票夹没存下')
      const b = go && go[0], note = { look: t.wEnter || t.wSoft, short: true, pic, tint: dark ? '' : tintOf(cv), go: b && b.width ? { x: b.left, y: b.top, w: b.width, h: b.height } : null, card: dark ? null : cardOf() }
      const record = w.record
      w.record = null
      quit()
      covering = w.key
      note.back = w.back || (dark ? A.color(t.wSoft, palOf(ticket()?.row?.cmsTopic?.lookJson)) : '')
      page.setData({ enterDim: true, enterBack: note.back, enterPic: pic, enterCut: true, enterGo: dark ? null : note.go, enterFar: false })
      if (!dark) setTimeout(() => { if (!left()) page.setData({ enterFar: true }) }, 32)
      await bounded(Promise.all([!dark && warm(() => new Promise(f => setTimeout(f, 16))), new Promise(f => setTimeout(f, DISSOLVE))])).catch(() => {})
      const app = getApp()
      if (left() || covering !== w.key || !valid(w.key) || record && record.epoch !== String(app._loginEpoch || 0)) {
        record?.release?.()
        if (covering === w.key) uncover()
        return
      }
      if (record) app.globalData.recordSoon = record
      leave(url, note, () => {
        if (record && app.globalData.recordSoon === record) { record.release?.(); app.globalData.recordSoon = null }
        uncover()
      }, near, w.key)
    } catch (e) {
      if (left() || (w !== wait && covering !== w.key)) return
      quit()
      if (covering) uncover()
      if (valid(w.key)) fall()
    }
  }
  return {
    arm, check, peek, off() { off(); if (page._hidden) sky = false },
    get busy() { return !!(game || wait || lift || (page.data.enterDim && page.data.enterCut)) }, get ready() { return !!sig }, get t() { return game ? game.t : 0 },
    /** 点了「开始游戏」。备好了马上演，没备好停着等，等不到、画不了走短版。fall：连短版都不行，照平常开页 */
    go(url, fall) {
      const id = target()
      if (game || wait || lift || !valid(id)) return
      if (A.warmed) getApp().globalData?._firstClock?.mark('playWarm')
      if (page.data.reduced || (item() || {}).wSoft || page._enterBad || (page._glass ? page._glass.dead : !page.data.glassWant)) { short(url, fall); return }
      if (sig === key() && calm()) { show(0, () => act({ url, fall, by: now() + GET, id }), () => missed(url, fall, id)); return }
      stand({ url, fall }, GET, (w) => {
        if (!valid(w.key)) { quit(); return }
        if (got || late) { late = false; short(url, fall, w.by) } else { late = true; again() }   // 图一直不来：第二回就不再等它
      })
      soon()
      arm()
      // 空闲等待只给还在滑票的人。票已停稳且按了开始，接着同一次准备，不重取分包。
      if (pending && calm()) { clearTimeout(timer); pending() }
      begin()
    },
    /** 演着的时候点屏幕：点在返回那儿倒着放回去，别处快进 */
    tap(x, y) {
      if (!game) return
      const b = shown.page.boxes.find((q) => q.id === 'back')
      if (b && x < b.x + b.w + 12 && y > b.y - 12 && y < b.y + b.h + 12) game.back()
      else if (shown.kit.TOUCH) hand.down(x, y)   // 可能是要拖：松手时没拖开才算轻点
      else game.fast()
    },
    drag(x, y) { hand.move(x, y) },
    lift(cancelled) { if (hand.up(cancelled) && game) game.fast() },
    /** 从游戏页倒着回来：备好以后从交接那一格放回去。太久没好就直接露出票夹 */
    home() { home = true; setTimeout(() => { if (home) { home = null; if (!page._unloaded) page.setData({ enterDim: false }) } }, HOME) },
  }
}
module.exports = { create }
