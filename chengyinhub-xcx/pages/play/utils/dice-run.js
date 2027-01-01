'use strict'
// 掷骰这一局接进故事页的全部页面代码。只有 /api/play/nodes 带了 diceRun.enabled 才动：不取分包、不发请求、不放节点。
// 先后和位置在分包 playrun/story/host.js，流程在 run-stage，这里只搬话。
const { untilLeft } = require('./play-boot.js')
const PF = require('./page-fall.js')
const frame = require('./dice-frame.js')
const hero = require('./dice-hero.js')
const world = require('./proto-world.js')
const { skyOn, bindStyle, unbindStyle } = require('./story-sky.js')
const { current } = require('../../../utils/pet-choice.js')
const { isCarol } = require('../../../utils/xmas-gate.js')
const finishShown = require('./finish-shown.js')
const entry = require('./dice-question-entry.js')
const plain = require('./dice-plain.js')
const act = require('../../../utils/act.js')
const { id } = require('./orient-score-view.js')
const finishResult = require('./finish-result.js')
const tap = require('./tap.js')
const storyContinuous = require('./story-continuous.js')
const storyPrint = require('./story-print.js')
const pickup = require('./story-pickup.js')
const storyResume = require('./story-resume.js')
const book = require('./dice-book.js'), storyTail = require('./story-tail.js')
const diceMap = require('./dice-map.js')   // 单独一句：动作清单只跟得到自己起头的 const
const trail = require('./chapter-trail.js')
const cyModal = require('../../../utils/modal.js')
const hold = require('./dice-hold.js')
const diceUpgrades = require('./dice-upgrades.js')
const { normalizeRunStartMode, skippedOnly } = require('./run-start-mode.js')
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js')
const withCover = require('./row-cover.js')
const { FADE_RPX } = require('./kit-aim.js')
const diceBar = require('./dice-bar.js'), LC = require('./look-colors.js'), dicePet = require('./dice-pet.js'), diceNext = require('./dice-next.js'), tale = require('./dice-tale.js').methods, seat = require('./dice-seat.js').methods, lead = require('./dice-lead.js'), leave = require('./play-look.js').methods().openLeaveConfirm, flow = require('./flow-walk.js').methods()
// 总控（带画布）放在哪种页面，只改这一处。page = 故事页自己；webview = 另开一页，等 base 的写法
const STAGE = 'page'
const AIR_REST = 12000
const WAIT = 20000   // 骰子最多等这么久。分包还没来：问要不要再试；来了却没连上：换按钮版
const BOOT = 8000    // 分包来得晚，也留够这么久给它开局
const HOME_WAIT = 3000   // 回票夹叫了这么久页面还在，当没换成
const HOME_TRY = [1000, 2000, 4000]   // 没换成、票夹的分包没取到，隔这么久自己再试
const RETRY = 1000   // 取失败了，隔这么久自己再取一次
function diceInactive(page) {
  const d = page.data
  return page._playLeft || page._playDisposed || !d.dice || d.dice.on === false || d.carol || isCarol(d.topicId)
}
const OFF = { on: false }   // 开着时 row：返回和标题那一行比胶囊的中线低 4 像素（网页 .tophd；题壳那一行在 q-shell/layout.js ROW）
const sameAsk = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, String(o[k])]))   // 主题号先是地址里带的字，后来是数，当同一个
const PALS = ['red', 'yellow', 'blue', 'white']
const after = (name, then) => function (e) { flow[name].call(this, e); if (this._dicePet) this._dicePet[then](); if (this._next && this._next[then]) this._next[then](e) }
// 不改这一局数值的 POST:步数、队伍足迹、暂停快照、同行的话、问答、领队。改了路线的,/nodes 带回来的版本会变,照样重读
const CALM = /\/(thought\/sync|team\/|run-session\/|reactive\/|npc\/|topic\/|club\/|run\/profile|tag\/|feedback\/|verify\/)/
function ignoreFontError() {}
let live = null     // 正开着的那一页，给 req 用

const lookOf = (cls) => (/\blook--(stardust|paper|survival|cyber)\b/.exec(cls || '') || [0, 'stardust'])[1]
const palOf = (cls) => { const p = (/\blook-palette--([a-z]+)\b/.exec(cls || '') || [])[1]; return PALS.includes(p) ? p : 'default' }

/** 现有接口改过这一局（到站、答题、提示）：重读一次；走到了就震「走到了」那一下。没开掷骰时什么都不做 */
function ping(url, r) {
  if (!live || CALM.test(url)) return
  if (url === '/api/play/arrive' && live._quizSent) return   // 读回复的时候先交的：点了「继续」才算走到（_quizTook）
  if (url === '/api/play/arrive' && r && Number(r.code) === 200) live._diceArrived(); else live._diceStopped()
}
/** 刚震过「走到了」：到站原来那一下就不再叠上去 */
ping.came = () => !!live && Date.now() - (live._diceCame || 0) < 1000

/** 路线到了哪个版本;没有版本号的说不准,每次都读 */
const diceAt = (r) => (r && r.version > 0 ? id(r.sessionId) + ':' + r.version : NaN)

// 预取、重试、章末回调只归这一局。按钮版和总控来回切换时，旧的那份也要作废。
function endingFor(page) {
  const host = page._plain || page._diceStage
  const scope = () => {
    const run = host && (host.run || (host.data || {}).run)
    return JSON.stringify([page._runSessionScope(), run && run.sessionId])
  }
  const key = scope(), old = page._diceEnding
  if (old && old.host === host && old.key === key) return old
  if (old) clearTimeout(old.timer)
  const ctx = { host, key, current: () => page._diceEnding === ctx && !page._playDisposed && page.data.dice.on
    && host === (page._plain || page._diceStage) && key === scope() && (!page._isPlayAccountCurrent || page._isPlayAccountCurrent()) }
  page._diceEnding = ctx
  return ctx
}

/** 任何一条请求，服务器回了话就是通了：微信没说「连上了」，总控那条「断网了」也收 */
function heard(r) { const c = r && !r.netFail && !r.httpFail && live && live._diceStage; if (c && c.heard) c.heard(); if (live && live._tale && r && !r.netFail && !r.httpFail) live._taleGet() }

// 先按 story-side 的原规则取行，再印字。纯句号仍占一行，入口的停顿仍由原文决定。
function sidePrint(d) {
  const rows = d.lines.map(t => typeof t === 'string' || typeof t === 'number' ? String(t).trim() : '').filter(Boolean)
  return { ...d, _print: rows.map((t, k) => ({ k, t: storyPrint.text(t) })) }
}

function memory(p, run, lines) {
  if (!run || !lead.active(p.data)) return ''
  try {
    const ending = (p.data.dice.page || {}).ending || {}
    const line = diceUpgrades.lastRollLine(run, lines || run.authorLines || ending.authorLines, p.data.nodes)
    const pets = p._diceKit && p._diceKit.petKit && p._diceKit.petKit.pets
    return pets && pets.speakAs ? pets.speakAs(line, run.pet) : line
  } catch (_) { return '' }
}

// 只替换演出用的副本，判定和回执仍归 run-stage。
function forStage(p, res) {
  const run = res && res.data
  if (!run || !run.enabled || Number(res.code) !== 200 || !lead.active(p.data)) return res
  const line = run.canRoll === 'end' && memory(p, run)
  const miss = run.miss && diceUpgrades.roadResult(run) === 'pet_win'
  // 最后一屏直接读取 ending.lines，不经过章内的 storyPrint.row。只改演出副本，留言照原样。
  const lines = run.ending?.lines
  const print = storyPrint.enabled(p.data) && run.end?.final === true && Array.isArray(lines) &&
    lines.some(t => typeof t === 'string' && /[。.]/.test(t))
  if (!line && !miss && !print) return res
  const data = { ...run }
  if (print) data.ending = { ...run.ending, lines: lines.map(t => typeof t === 'string' ? storyPrint.text(t) : t) }
  if (line) data.say = { ...run.say, end: line }
  if (miss) data.miss = diceUpgrades.lostScene({ lines: run.miss }).lines.map(storyPrint.text).join('\n')
  return { ...res, data }
}

function quizEvent(p, type) {
  if (!lead.active(p.data)) return
  if (['read', 'gone', 'close', 'fallback', 'done'].includes(type)) return stuckClear(p)
  if (type === 'up' && p._quizNow) {
    const has = p._quizHintRow ? !!p._quizHintRow() : !!((p.data.quiz || {}).data || {}).hintLeft
    p._diceStuckArm(has)
    if (has && !p.data.dice.on && p._quizSync) p._quizSync({ petOff: false })
  } else if (p._stuckState) p._diceStuckTouch()
}

function stuckClear(p) {
  if (p._stuckTimer) { clearTimeout(p._stuckTimer); p._stuckTimer = null }
  p._stuckState = null
}
// 普通逐字猜词的回包由 onAdvancedSession 验过。只跟踪本次确认，不保存输入。
function endKit(p) {
  const t = p._kitTurn
  p._kitTurn = null
  if (t && t.stage === p._diceStage) t.stage.tell('kit-end')
}
function kitTurn(p, action) {
  const d = p.data, panel = d.playKit || {}, k = panel.kit || {}, active = d.advancedPlay
  const t = p._kitTurn, stage = p._diceStage
  if (!d.dice?.on || !stage || d.carol || p._playDisposed || p._themeHidden || p._quizNow || panel.quiz ||
      !active?.show || !active.node || (!panel.show && k.present !== 'inline') || k.type !== 'hangman' ||
      !k.sessionId || k.version == null || d.diceReview || p._chapterReadCursor || p._isPlayAccountCurrent && !p._isPlayAccountCurrent()) {
    if (t) endKit(p)
    return
  }
  if (action === 'submit' && !k.solved && !panel.readyForBase) {
    p._kitTurn = { stage, active, epoch: p._playLoadEpoch, session: k.sessionId, version: k.version }
    stage.tell('kit-submit')
    return
  }
  if (!t) return
  if (stage !== t.stage || active !== t.active || t.epoch !== p._playLoadEpoch || k.sessionId !== t.session ||
      k.solved || panel.readyForBase || k.failureSeq || k.terminal || action === 'continue') return endKit(p)
  if (action !== 'shown' || t.reported || !(k.version > t.version)) return
  // 与 playKit 的 keyboardMiss 用同一份判错事实，不能把提示或普通版本变化当成错答。
  if (!k.wrongFeedback && !(k.inputMode === 'keyboard' && Object.values(k.slots || {}).some(s => s?.kind === 'FILLED'))) return
  t.reported = true
  stage.tell('kit-wrong')
}
function methods(req, tools) {
  const m = {
  ...lead.methods,   // 章首那张去哪的卡
  ...seat,   // 正文最后那一格空位、goStop
  ...tale,   // 掷定以后重拉章节
  /** /nodes 回来了。第一次：记下开关、去取分包；以后每次：走过站了，重读 */
  _diceBoot(d) {
    const on = d.diceRun?.enabled === true && !this.data.isPreview && !this.data.isMock &&
      !d.carol && !this.data.carol && !isCarol(d.topicId) && !isCarol(this.data.topicId)
    if (!on) { if (this.data.dice.on) this._diceOff(); return }
    if (this._playLeft || this._playDisposed) return
    this._taleCame()
    if ('runStartMode' in d) this._runStartMode = normalizeRunStartMode(d.runStartMode)   // 服务器记着的开局方式：定了就不再问
    if (typeof d.runStarted === 'boolean') this._runStartedFact = d.runStarted
    if (this.data.dice.on) {
      const at = diceAt(d.routeState), reading = this._diceReading
      if (this._plain || this.data.dice.lost) this._diceStopped()
      else if (this._diceSeen !== at) {
        // 到站已在读同局同版：只让节点刷新搭这一次。新操作的刷新仍独立。
        if (reading && reading.at === at) reading.again = true
        else this._diceStopped()
      }
      return
    }
    const w = wx.getWindowInfo(), H = w.windowHeight, z = PF.lens(H)
    this.setData({ dice: { on: true, ready: false, row: 4, where: STAGE, look: lookOf(this.data.lookClass), pal: palOf(this.data.lookClass), pet: current(), lock: true, veil: true, fall: '', h: H, hz: z.hz, f: z.f,
      mid: null, side: null, end: null, echo: null, scene: 'boot', page: { ending: { name: d.topicName || '' } } } })
    live = this
    this._tailOn()
    tap.feel(this)
    require.async('../../playrun/core/fonts.js').then(untilLeft(this, (f) => { if (!diceInactive(this)) return f.loadFonts(this.data.dice.look) }), ignoreFontError)   // 出发页还开着就开始下手写字，没到先用系统字
    const from = this._enterFrom && ((getApp() || {}).globalData || {}).enterTicket
    this._diceRecord = !!(from && from.record && String(from.topicId) === String(this.data.topicId))   // 从票夹「查看记录」来的：护照合上回票夹
    if (this._enterOn) this._diceEarly()
    this._diceFetch()
  },
  /** 从票夹盖着进来的：这一局趁路上先读，总控开起来头一次读就用它（_diceSend）。断了隔一秒再读，盖着的那一层撤了就不再读。busy：头一趟还没回话 */
  _diceEarly() {
    const at = this._routeState || {}, o = { topicId: this.data.topicId }
    if (this.data.activityId) o.activityId = this.data.activityId
    if (at.sessionId) o.sessionId = at.sessionId
    const run = this._diceSoon = { key: sameAsk(Object.assign(o, { pet: this.data.dice.pet })), busy: true, over: false }
    let soon = this._diceSoonOf('state')
    const fetchState = () => this._playLeft || this._playDisposed ? Promise.resolve({ netFail: true }) : this._diceRead(plain.STATE, 'GET', o)
    const ask = () => { const s = soon; soon = null; return s ? s.then((r) => r || fetchState()) : fetchState() }
    const read = () => ask().catch((e) => e || {}).then((r) => {
      run.busy = false
      if (r.netFail && this._enterOn && !this._playDisposed && this._diceSoon === run) {
        return new Promise((resolve) => {
          const timer = setTimeout(() => { this._diceWake = null; resolve(read()) }, RETRY)
          this._diceWake = () => { clearTimeout(timer); run.over = true; resolve(r) }
        })
      }
      run.over = true; return r
    })
    run.job = read()
  },
  /** 票夹停在走完的票上时先读好的那一份（subpackagePass/enter/wallet.js 的 peek）：是这条线路、这个人、一分钟以内的才用，用一次 */
  _diceSoonOf(name) {
    const g = (getApp() || {}).globalData || {}, q = g.recordSoon, job = q && q[name]
    if (!job || !this._enterFrom || this.data.activityId || q.topicId !== String(this.data.topicId) || String(q.owner) !== String(this._playMember()) || Date.now() - q.at > 60000) return null
    if (q.epoch != null && (q.epoch !== String(getApp()._loginEpoch || 0) ||
        name === 'state' && String(q.sessionId) !== String(this._routeState?.sessionId))) return null
    if (name === 'state' && !this.data.sky && q.draft && q.draft.version === this._routeState?.version) {
      this._draft = q.draft
      this._diceSoon.trim = q.draft.trim
      q.draft = null
    }
    q[name] = null
    return job
  },
  /** 账号加这一局：变了，晚回来的不再动按钮（utils/act.js） */
  _actWho() { return this._playMember() + '|' + ((this._routeState || {}).sessionId || '') },
  /** 取分包。失败先自己再取一次，again 又失败才算没取到；换了一次新的，旧的失败不算 */
  _diceFetch(again) {
    clearTimeout(this._diceNext)
    if (diceInactive(this) || !this.data.dice.on) return
    const job = this._diceP = require.async('../../playrun/entry.js')
    job.then(async kit => {
      // 缓存命中时也让同局校验和预排先走完，避免总控抢先接手。
      if (this._draft) await new Promise(f => setTimeout(f, 0))
      if (job === this._diceP) this._diceGot(kit)
    }, () => {
      if (job !== this._diceP || (this._plain && !this._diceTrying)) return
      if (again) this._diceFail(); else this._diceNext = setTimeout(() => this._diceFetch(true), RETRY)
    })
  },
  /** 开局最多再等 ms */
  _diceClock(ms) {
    this._diceBy = Date.now() + ms
    clearTimeout(this._diceLate)
    this._diceLate = setTimeout(() => this._diceSlow(), ms)
  },
  /** 等到点了。玩家说不等了才换按钮版；问着的时候骰子来了，就收掉这一问接着开局 */
  _diceSlow() {
    if (this._playDisposed || this.data.order !== 'dice' || this._plain) return
    if (this._dice) { this._diceFail('net'); return }
    this._diceAsk = true
    cyModal.show({ title: '没连上', content: '骰子还没拿到', confirmText: '再试一次', cancelText: '不等了', success: (r) => {
      if (!this._diceAsk || this._playDisposed) return
      this._diceAsk = false
      if (r.confirm) { this._diceFetch(); this._diceClock(WAIT) } else this._diceFail()
    } })
  },
  _diceHush() {
    if (!this._diceAsk) return
    this._diceAsk = false
    const c = this.selectComponent('#cy-modal-host')
    if (c && c.onCancel) c.onCancel()
  },
  _diceGot(kit) {
    if (this._playDisposed || !this.data.dice.on || this._dice) return
    if (this._plain && !this._diceTrying) return   // 晚到的，按钮路已经走起来了：等玩家点「再试一次」
    clearTimeout(this._diceTryT); this._diceTrying = false; this._diceHush()
    try {
      this._diceReleaseHost()
      this._diceKit = kit; Object.assign(this, kit.way({ trail, resume: storyResume, toast: tools.toast, land: this._landCurrent }), kit.bag(kit.panelItems, tools))
      kit.reading.into(this); kit.voice.into(this, storyResume); kit.quizSound.into(this)
      this._diceLook = kit.createLook({ world, page: this })   // 后面的底图、正文两头、倒下立起时跟着动的
      // 底图在 laid 内同步取外观和缓存键。只让这次取图看到章节色，地图和题目仍用主题色。
      const background = this._diceLook
      this._diceLook = { ...background, laid: () => {
        const base = this._look, key = this._lookKey
        if (!this.data.chapterFull || this.data.carol || !this._storyLook || this._storyBase !== base) return background.laid()
        this._look = this._storyLook
        this._lookKey = JSON.stringify(this._look)
        try { return background.laid() } finally { this._look = base; this._lookKey = key }
      } }
      this._diceLook.laid(); if (this._sky) this._diceSet({ ico: kit.icons(LC.colorsFor(this._look), /look--paper.*look-palette--default/.test(this.data.lookClass)) })
      this._dice = kit.createHost({ set: (p) => this._diceSet(p), page: this._dicePage() })
      this._diceFallSky()
      this._diceWallet = kit.wallet.createWallet({ page: this, send: (url, method, data) => req(url, method, data, undefined, true).then(withCover), put: (ticket) => this._diceBook({ ticket }) })
      if (this._diceRecord) this._diceWallet.ready()   // 直接就是护照：票要先给，晚了那张票是一块灰板
      if (['gate', 'read'].includes(this.data.order)) this._dice.laid()   // 正文已经铺着了
      const put = (p) => { if (this.data.dice.on && !this._playDisposed) this._diceSet(p) }
      this._diceHead = diceBar.create(this, put)
      this._dicePet = dicePet.create(this, put, Promise.resolve(kit.petKit))
      this._next = lead.active(this.data) ? lead.track(this, put) : diceNext.create(this, put)
    } catch (e) { this._diceFail(true); return }
    this._plainStop()
    if (this.data.order === 'dice' && this._diceWant) this._diceClock(Math.max(BOOT, this._diceBy - Date.now()))
    this._diceSet({ lost: false, plain: null, wait: false })
    const host = this._dice
    kit.diceVisit.where(this).then(async (w) => {
      await this._enter?.beforeStage?.()
      await this._enter?.fading
      if (this._dice !== host || this._playLeft || this._playDisposed) return
      this._diceFar = w === 'page'
      this.setData({ 'dice.ready': true }, () => { if (this._dice === host) this._diceStart(0) })
    })
  },
  /** 分包没来，或者（broken）来了却起不来：换成按钮版，上面一条「再试一次」。还没开局的，按钮照样排在正文前面。broken 是 'net'：画面好好的，只是没连上 */
  _diceFail(broken) {
    if (this._playDisposed || !this.data.dice.on || (this._dice && !broken)) return
    if (this._clearCardMotion) this._clearCardMotion()
    this._diceNet = this._diceNet === undefined && broken === 'net' && !!this._diceStage   // 自己换回只试一次，又没成就等玩家点
    clearTimeout(this._diceTryT); clearTimeout(this._diceLate); clearTimeout(this._diceNext); this._diceHush()
    if (this._diceStage) { try { this._diceStage.stop() } catch (e) { /* 本来就坏了 */ } }
    if (this._dice && this._dice.free) this._dice.free()
    this._diceStage = this._dice = null; this._taleLet(); this._diceTrying = this._diceNoted = false; this._dicePetOff(); if (this._bagOff) this._bagOff()
    this._diceSet({ ready: false, fall: '', mid: null, side: null, end: null, echo: null, way: null, veil: false, lock: false, lost: true, note: false, seatH: 0 })   // 罗盘卡没了，空位里换回自己放的那一张
    if (this.data.allDone && !this._plain) { this._diceWalked(); return }
    this._plainGo()
  },
  /** 站都走完了：还差结尾那一掷就接着，没掷过开局的老局照原来的样子到通关 */
  _diceWalked() {
    this._plainAsk(plain.STATE, 'GET').then((r) => {
      if (this._playDisposed || !this.data.dice.on || this._dice || this._plain) return
      if (r.why === 'off' || (!r.why && !(r.run.enabled && r.run.road.over && r.run.stat))) { this._diceOff(); return }
      this._plainGo(r.run)
    })
  },
  onDiceAgain() { if (this._plain && this._plain.busy) tap.busy(this, 'plain'); else this._diceRetry() },
  /** 只是没连上才换的按钮版：开局按完、网也回来了，后面自己换回真骰子，不用玩家去点 */
  _diceRejoin(run) { if (this._diceNet && this.data.order !== 'dice' && run.phase !== 'DONE') this._diceRetry() },
  _diceRetry() {
    if (this._dice || this._diceTrying) return
    this._diceTrying = this._diceWant = true
    this._diceSoon = null   // 进门先读的那一份停在开局，按钮版已经往前走了，重连要重新读
    this._diceSet({ lost: false })
    this._diceBy = Date.now() + WAIT
    this._diceTryT = setTimeout(() => this._diceFail(), WAIT)
    this._diceFetch()
  },
  /** 分包到了、玩家也点过「开始」了，才开局 */
  _diceStart(tries) {
    if (this._playDisposed || !this.data.dice.ready || !this._diceWant || this._diceStage) return
    const c = this.selectComponent('#diceStage')
    if (!c || !c.start) { if (tries < 40) this._diceStartT = setTimeout(() => { this._diceStartT = null; this._diceStart(tries + 1) }, 100); else this._diceFail(true); return }
    const s = this._diceStage = this._diceFar ? this._diceKit.diceVisit.join(c, this) : c
    try { s.start({ manualSta: !this.data.carol, send: (url, method, data, step) => this._diceSend(url, method, data, step),   // 没连上、登录过期、没交出去，core/contract.js 的 verdict 都认
      topicId: this.data.topicId, activityId: this.data.activityId || undefined, sessionId: (this._routeState || {}).sessionId || undefined,
      taleDone: storyContinuous.seen(this._runSessionScope(), 'dice-tale'), passport: !storyContinuous.seen(this._runSessionScope(), 'dice-passport'), home: !!this._diceRecord, map: (this.data.nodes || []).some((n) => Number(n.lat) && Number(n.lng)), kept: { points: storyResume.read(this._runSessionScope()).points } }) } catch (e) { this._diceFail(true) }
  },
  /** 这一局的状态读成了,记下是在路线的哪个版本上读的 */
  _diceSend(url, method, data, step) {
    if (diceInactive(this)) return Promise.resolve({ obsolete: true })
    if (url === '/api/play/check/run/check') {
      if (step && 'openId' in step) { if (step.openId) data.openId = step.openId }
      else { entry.step(this, req, data); if (step) step.openId = data.openId }
    }
    const run = this._diceSoon
    if (run && url === plain.STATE) { this._diceSoon = null; if (run.key === sameAsk(data)) return run.job.then(r => forStage(this, r)) }
    return this._diceRead(url, method, data).then(r => {
      if (url === plain.STATE && this._kitTurn) kitTurn(this, 'check')
      return forStage(this, r)
    })
  },
  _diceRead(url, method, data) {
    if (diceInactive(this)) return Promise.resolve({ obsolete: true })
    const at = url === plain.STATE ? diceAt(this._routeState) : ''
    const job = req(url, method, data, undefined, true)
    if (url !== plain.STATE) return job
    const reading = this._diceReading = { at }
    const finish = r => {
      if (this._diceReading === reading) {
        this._diceReading = null
        if (at && plain.verdict(r) === 'ok') this._diceSeen = at
        else if (reading.again && !diceInactive(this)) this._diceStopped()
      }
      return r
    }
    return plain.readState(this, job).then(finish, e => { finish(); throw e })
  },
  _diceSet(patch) {
    if (this._playLeft || this._playDisposed || !this.data.dice.on) return   // 收掉以后才到的，不写
    if (patch.cards) this._diceSoon?.trim?.(this.data, patch.cards)
    if (storyPrint.enabled(this.data)) {
      if (patch.side && patch.side.d && Array.isArray(patch.side.d.lines)) patch = { ...patch, side: { ...patch.side, d: sidePrint(patch.side.d) } }
      if (patch.past && patch.past.side && Array.isArray(patch.past.side.lines)) patch = { ...patch, past: { ...patch.past, side: sidePrint(patch.past.side) } }
    }
    if (patch.edge && this._next) patch = Object.assign({}, patch, { edge: this._next.edge(patch.edge) })   // 罗盘卡展开着：正文从它下面开始
    if (patch.edge && this.data.timeBanner) patch.edge = { top: Math.max(patch.edge.top, this.data.chrome.contentTop + 252 * wx.getWindowInfo().windowWidth / 750), bottom: patch.edge.bottom }   // 活动倒计时那一条一直在：也从它下面开始
    const diff = {}
    Object.keys(patch).forEach((k) => { if (JSON.stringify(this.data.dice[k]) !== JSON.stringify(patch[k])) diff['dice.' + k] = patch[k] })
    if (diff['dice.fall'] !== undefined) { this._diceTip(patch.fall); if (this._diceLook) this._diceLook.fall(patch.fall) }
    if (Object.keys(diff).length) this.setData(diff)
    if (this.data.storyMap && diff['dice.leads'] !== undefined) this.onRoadRegion()
    if (this._diceG && (diff['dice.quiet'] !== undefined || diff['dice.veil'] !== undefined || diff['dice.fold'] !== undefined)) this._diceVeilSky()
    if (diff['dice.seatH'] !== undefined) this._seatLay()
    if (this._lostEye && (diff['dice.scene'] || diff['dice.veil'] === false || diff['dice.lock'] === false)) this._watchLostItem()
  },
  /** 开局、掷骰、分点、恢复球、宠物、结尾、护照开着时按返回：先回故事。true = 接住了，不离开主题 */
  _diceBack() {
    const d = this.data.dice
    if (this._diceHome) return true   // 正往票夹走，这一下不算
    if (this.data.order === 'dice') { this.goBackDetail(); return true }   // 还没有故事可回：直接离开，掷过的服务器记着
    if (d.on && d.scene === 'passport' && this._diceRecord && this._diceStage) {   // 从票夹「查看记录」来的：护照合上、收成票，回票夹那一张
      const b = this._diceStage.selectComponent && this._diceStage.selectComponent('#run-passport')
      if (b && b.data.ready && b.onAct) b.onAct({ currentTarget: { dataset: { type: 'back' } } }); else this._diceGoWallet()
      return true
    }
    if (!d.on || !d.ready || !this._diceStage || ['boot', 'story', 'read', 'off'].includes(d.scene)) return false
    this._diceTell('back')
    return true
  },
  /** 顶上那颗进度点了：走到哪、护照写到哪，合上回原来那一行 */
  onDiceBook() {
    if (!this.data.dice.on || !this._diceStage || !this._diceKit) return
    this._bookDraw = null   // 每次中途打开都是新任务，旧回调不能补到新书里
    this.onDiceFeel({ detail: { name: 'tap' } }); this._diceBook(); this._diceTell('book')
  },
  _diceTell(name, payload) {
    if (name === 'tale-laid' && this.data.dice.hush && this._diceEnding) { this._diceEnding.laid = true; return }
    if (name === 'ending-bottom' && !(this._diceEnding || {}).skipped) storyContinuous.markSeen(plain.taleScope(this), 'dice-tale')   // 断网先跳过的，重进还能读
    if (this._diceStage) this._diceStage.tell(name, payload)
  },
  _dicePage() {
    return {
      tell: (name, payload) => this._diceTell(name, payload),
      up: () => { if (this.data.order === 'dice') { clearTimeout(this._diceLate); this._orderUp() } },
      lay: () => this._orderDone('dice'),
      stuck: (what) => this._diceStuck(what),
      restart: () => { this._quizLaid = null; this.setData({ chapterParas: [] }); this._orderFrom('dice') },
      rise: () => this._diceLook.rise(),
      look: () => this.data.dice.look,
      kid: (s) => (this._diceStage ? (s ? this.selectComponent(s) : this._diceStage) : null),
      pill: (min) => { this.setData({ 'walkPill.min': min }); if (this._dicePet) this._dicePet.pill() },   // 展开了就从左边回到中间
      playing: () => { const p = this.data; return !!((p.playKit || {}).kit || (p.playKit || {}).show || (p.advancedPlay || {}).show || p.storyMap) },
      petClose: () => this._dicePet && this._dicePet.close(),
      paras: () => this.data.chapterParas || [],
      prior: () => this.data.chapterPrior || [],
      chapterId: () => (this.data.chapter || {}).id,
      who: () => { const user = this._boundPlayOwner(); return user && user === this._playMember() ? { user, topic: this.data.topicId } : null },
      spot: (at) => this._diceSpot(at),
      tale: (o) => this._diceTale(o),
      ending: () => (this.data.dice.page || {}).ending || {},
      finish: () => this._bookPanel(),
      after: (step) => {
        if (step) return this._afterDone(step)
        if (this._festLine) this._festLine('finish')   // 开了掷骰的不经过 openFinish：结局收好就是通关，节日那句在这里说
        // 快速收下时，站点进度可能晚于最后一掷的预取快照。
        const { play } = (this.data.dice.page || {}).passport || {}
        if ((this.data.nodes || []).some((n, i) => {
          if (!n.done || skippedOnly(n) || !Number(n.lat) || !Number(n.lng)) return false
          const old = play && play.nodes[i]
          return !old || !old.done || skippedOnly(old) || old.latitude !== n.lat || old.longitude !== n.lng
        })) this._diceBook()
        this._afterFrom('map')
      },
      home: (said, cb) => this._sideHome(said, cb),
      sideFrom: (cb) => this._sideFrom(cb), asks: () => this._diceKit.asksOf(this.data.nodes), walked: () => this._wayOver(),
      still: () => !!this.data.reducedMotion, hud: () => this._quizHud(),
      tilt: () => this._tiltStart(), heard: (p) => this._voiceHeard(p),
      way: (wait) => {
        const view = this._way(wait)
        if (!view || !storyPrint.enabled(this.data) || view.way.kind !== 'next') return view
        const title = storyPrint.text(view.way.title)
        return { ...view, oneLine: lead.active(this.data), way: { ...view.way, title: title || view.way.k } }
      },
      next: (from) => this._wayGo(from), miss: (run) => this._wayMiss(run), tellMiss: (name) => this._wayTell(name),   // playrun/story/way.js
      off: () => this._diceOff(),
      share: (path) => { if (wx.showShareImageMenu) wx.showShareImageMenu({ path, fail: () => {} }); else wx.previewImage({ urls: [path] }) },
      save: (path) => { if (path) this._saveToAlbum(path, () => !this._playDisposed) },
      again: (was) => { this.setData({ themeRecordsState: Object.assign({ scope: (this.data.themeBag || {}).scope }, was), themeRecordsError: '' }); return this.replayThemeSession() },
      visit: (state) => this._diceStage.open(state),
      why: () => this.data.themeRecordsError,
      hint: () => this.openHelpPanel(),
      quiz: (type, p) => { quizEvent(this, type); return this._quizHear(type, p) },
      login: () => this.doRelogin(),
      update: () => { const m = wx.getUpdateManager(); m.onUpdateReady(() => m.applyUpdate()) },
      leave: () => this.goBackDetail(),
      toast: tools.toast,
    }
  },
  /** 路上那颗摆在第 at 段后面，记进这一局；不给 at 就是问记的是哪里 */
  _diceSpot(at) {
    const x = at >= 0 && this.data.chapterParas[at], scope = this._runSessionScope(), was = storyResume.read(scope).diceAt
    if (!x) return was
    const q = { ch: this.data.chapter.id, kind: x.kind, bk: x.bk, node: x.kind === 'text' ? undefined : x.nodeId, n: this.data.chapterParas.slice(0, at).filter((y) => y.kind === x.kind && y.bk === x.bk).length }
    if (JSON.stringify(q) !== JSON.stringify(was)) storyResume.patch(scope, { diceAt: q })
    return q
  },
  /** 先后表走到开局这一步（play-order.js）。true = 接住了，掷完分完由 lay 说一声 */
  _diceOpen() {
    if (!this.data.dice.on || !this._diceP || (this._plain ? this._plainOpened() : this._dice && this._dice.ready())) return false
    if (!this.data.chapterFull && !this.data.storyIntro.show) this.setData({ chapterFull: true, chapterParas: [] })
    this._diceWant = true
    if (this._plain || (this._dice && this._dice.showing())) { if (!this._plain || this.data.dice.plain) this._orderUp(); return true }
    this._diceClock(WAIT)
    if (!this._dice) hold.begin(this, world)
    this._diceStart(0)
    return true
  },
  /** 开局还没出来就卡住了：只是没连上，每秒自己再试，到点还不行换按钮版；要登录、要更新的马上换，那边有按钮 */
  _diceStuck(what) {
    if (what !== 'reread' || Date.now() > this._diceBy) { this._diceFail('net'); return }
    clearTimeout(this._diceT)
    this._diceT = setTimeout(() => { if (this._diceStage) this._diceStage.onPress({ currentTarget: { dataset: { on: 'notice', do: what } } }) }, 1000)
  },
  _diceLaid() {
    const d = this.data
    if (!d.dice.on && lead.active(d)) {
      const n = d.nextNode && lead.pick(d)
      if (!this._next && this.createIntersectionObserver) this._next = lead.track(this, patch => lead.paint(this, patch))
      lead.paint(this, { look: lookOf(d.lookClass), pal: palOf(d.lookClass) })
      this._leadLay(n && !this._chapterReadCursor && !this._chapterTrailNext ? { id: n.nodeId, see: true, h: 0 } : null)
      return
    }
    if (this._diceLook) this._diceLook.laid(); if (this._dice) { this._dice.paint(); this._dicePicLink() } else this._plainPaint(); this._seatLay() },
  _diceArrived() { if (this._diceKit) { this._diceCame = Date.now(); this._diceKit.haptic.play('arrive') } this._diceStopped() },
  _diceStopped() {
    if (this._quizSent) return   // 站已经交了、玩家还在读回复：点了「继续」再重读，进度不先跳
    // 没理「再试一次」就往前走了：按钮路自己接上
    if (this.data.dice.lost && !this._plain) { this._plainGo(); return }
    if (this._plain) { clearTimeout(this._diceT); this._diceT = setTimeout(() => { if (this._plain) this._plainRead() }, 120); return }
    if (!this._diceStage) return
    clearTimeout(this._diceT)
    this._diceT = setTimeout(() => { if (this._diceStage) this._diceStage.tell('stopped') }, 120)
  },
  /** 通关先等结尾那一掷和护照 */
  _diceHoldFinish() { return !!this.data.dice && this.data.dice.on && !this._diceEnded && (!this._dice || this._dice.holds()) },
  /** 结局还在铺，正文还是旧的那一页：点了不往下走 */
  _diceWait() { return !!(this._dice && this._dice.wait && this._dice.wait()) },
  /** 故事页最底下那一下归不归掷骰。上面已经盖着结局、护照了就归它：快点两下的第二下不算 */
  _diceTail() {
    const ctx = this._diceEnding
    const ending = (this.data.chapter || {}).ending || (ctx && ctx.empty && ctx.current())
    return this.data.dice.on && !!this._dice && (this.data.dice.veil || this._diceWait() || ending && this._dice.tail())
  },
  /** 讲结局。照讲：原来的结局章，后面接 lines；整段换掉（replace）：只留原来的图，字换成 lines。lines 是最后一屏放不下的那几段。什么都没有就直接到最后一屏 */
  _diceTale(o) {
    const ctx = endingFor(this)
    if (ctx.playing || !ctx.current()) return
    ctx.playing = true
    const run = (this._runPanels || {}).run || {}
    const lastLine = this.data.dice.lastLine || memory(this, run, o && o.authorLines)
    if (lastLine) this._diceSet({ lastLine })
    const { over, replace, lines, stand, shown } = Object.assign({ replace: false, lines: [] }, o), more = lines.map((t, i) => ({ type: 'text', key: 'dice-end-' + i, content: t }))
    const end = () => { if (ctx.current() && !ctx.ended) { ctx.ended = true; this._diceTell('ending-bottom') } }
    const play = (ch) => {
      const own = (ch && Array.isArray(ch.blocks) && ch.blocks) || [], blocks = (replace ? own.filter((b) => b && (b.type === 'image' || b.type === 'dream')) : own).concat(more)
      if (this.data.sky && blocks.length) this._diceSet({ hush: true })
      if (stand) stand()
      if (!blocks.length) { ctx.empty = true; if (over && shown) shown(); end(); return }
      this._playEndingChapter(Object.assign({ id: 'dice-ending', name: '' }, ch, { blocks }, replace ? { audioUrl: '' } : {}, { chapterId: (ch || {}).id }), end, ctx.current)   // 原来的旁白念的是原来的字
      if (shown) this.setData({}, () => { if (ctx.current()) shown() })   // 排在铺结局那几次后面
      if (this.data.dice.hush) this.setData({}, () => { if (ctx.current()) this._taleHush(Date.now()) })
    }
    this._diceEndingChapter().then((ch) => { if (ctx.current()) play(ch) }).catch(() => { if (ctx.current()) play(null) })
  },
  /** 手机上新章接进来，列表先弹回最顶，落到章名还要零点几秒：这一会儿正文藏着，不露第一章。章名开始演了、章名真在屏上了就露，最多藏 1.2 秒 */
  _taleHush(t0) {
    const d = this.data, ctx = this._diceEnding
    const open = () => {
      if (this._playDisposed || !d.dice.hush || (ctx && !ctx.current())) return
      clearTimeout(this._hushT)
      this._diceSet({ hush: false })
      if (ctx && ctx.laid) { ctx.laid = false; this._diceTell('tale-laid') }
    }
    if (this._playDisposed || !d.dice.hush) return
    if (d.chEnter || d.chapterGate.show || Date.now() - t0 > 1200) { open(); return }
    if ((d.chapter || {}).ending) this.createSelectorQuery().select('#chapter-cur').boundingClientRect().exec((r) => { if (r && r[0] && r[0].top > 0 && r[0].top < d.dice.h * 0.8) open() })   // 不在屏上的不回话
    if (d.dice.hush) this._hushT = setTimeout(() => { if (!ctx || ctx.current()) this._taleHush(t0) }, 60)
  },
  /** 取结局那一章：收尾那句话在屏上的时候就先取，讲的时候不用等 */
  _diceEndAsk() {
    const ctx = endingFor(this)
    if (ctx.job) return ctx.job
    const job = req('/api/play/journey/ending', 'GET', { topicId: this.data.topicId, activityId: this.data.activityId || 0 }, undefined, true)
    let timer = 0
    const late = new Promise((resolve) => { timer = ctx.timer = setTimeout(() => resolve(null), WAIT) })
    const task = ctx.job = Promise.race([job, late]).catch(() => null).then((r) => {
      clearTimeout(timer)
      if (ctx.timer === timer) ctx.timer = 0
      if (ctx.job === task && !(r && Number(r.code) === 200 && !r.httpFail && !r.netFail && !r.obsolete)) ctx.job = null   // 没拿到的不留着，下次再问
      return r
    })
    return task
  },
  /** 作者写的结局，没写或玩家先跳过是 null。没拿到不能当成没有：只在这里讲一次，问要不要再试 */
  _diceEndingChapter() {
    const ctx = endingFor(this)
    if (ctx.chapter) return ctx.chapter
    ctx.chapter = new Promise((give) => {
      const ask = () => this._diceEndAsk().then((r) => {
        if (!ctx.current()) return
        const d = r && r.data, ch = d && (d.chapter || (d.story && d.story.chapter))
        if (r && Number(r.code) === 200 && !r.httpFail && !r.netFail && !r.obsolete &&
          (d == null || typeof d === 'object' && !Array.isArray(d)) && (ch == null || Array.isArray(ch.blocks))) { give(ch || null); return }
        let answered = false
        cyModal.show({ title: '没连上', content: '结局还没拿到', confirmText: '再试一次', cancelText: '先跳过', success: (choice) => {
          if (answered || !ctx.current()) return
          answered = true
          if (choice.confirm) { ctx.job = null; ask() }
          else { ctx.skipped = true; give(null) }
        } })
      })
      ask()
    })
    return ctx.chapter
  },
  _diceFinish() {
    if (this._diceEnded || this._playDisposed) return
    this._diceEnded = true
    this._lifeEndingShown = true
    this._lifeEndingShownScope = JSON.stringify([this._boundPlayOwner(), this._sessionKey(), String((this._routeState || {}).sessionId || '')])
    this.openFinish()
  },
  /** 护照要的：走过的站、票上的字。掷完结尾就备好 */
  _diceBook(more) {
    if (!this.data.dice.on) return
    const run = (this._runPanels || {}).run
    if (run && run.phase === 'DONE') this._diceBookMore(run)
    const play = this._diceKit.playOf(this.data, run, this._bookMore)
    if (run) {
      Object.assign(play, { sum: book.sumOf(this, run, this._bookMore), got: book.gotOf(this, this._bookRows, this._bookMore) })
      if (run.phase !== 'DONE') {
        // playOf 不传 skipped。送进中途模型前剔除跳过项，未到站只占空位。
        const nodes = (this.data.nodes || []).filter(Boolean)
        play.nodes = play.nodes.filter((n, i) => !skippedOnly(nodes[i])).map((n) => n.done ? n : { done: false })
        const card = this._diceRouteCard(run)
        if (card) play.card = card
      } else if (this._bookCard && this._bookCard.url) play.card = this._bookCard
    }
    const lastLine = this.data.dice.lastLine || (run && run.phase === 'DONE' ? memory(this, run) : '')
    const lostScene = this.data.dice.lostScene || null
    const was = this.data.dice.page.passport || {}, next = Object.assign({}, was, { play, film: (this._flyLayout || {}).film }, more, { lastLine, lostScene })
    if (lastLine && this.data.dice.lastLine !== lastLine) this._diceSet({ lastLine })
    if (JSON.stringify(next) !== JSON.stringify(was)) this.setData({ 'dice.page.passport': next })
  },
  /** 战报（用时照它）、各站的奖励、路线卡：一局各做一次，好了自己补进护照；没好那一页就不出 */
  _diceBookMore(run) {
    if (this._bookFor === run.sessionId) return
    this._bookFor = run.sessionId; this._bookRows = null; this._bookCard = null; this._bookMore = null
    const mine = () => !this._playDisposed && this._bookFor === run.sessionId
    this._journeyBag().then((r) => { if (mine() && Number(r.code) === 200 && r.data) { this._bookRows = r.data.nodes; this._diceBook() } }, () => {})
    // 服务器说这一局走完了、又不许再玩，护照就不给「再走一条线」；没问到照旧给
    req('/api/play/theme/state', 'GET', { topicId: this.data.topicId, sessionId: run.sessionId }, undefined, true).then((r) => { const d = r && Number(r.code) === 200 && r.data; if (mine() && d && id(d.sessionId) === id(run.sessionId) && d.status === 'COMPLETED' && d.replayAllowed === false) this._diceBook({ replay: false }) }, () => {})
    const query = finishResult.reportQuery(this.data.activityId, this.data.topicId, run.sessionId)
    if (query) this._journeyReport(query).then((r) => {
      const report = finishResult.readReport(r), { elapsedSeconds } = finishResult.reportTiming(report) || {}
      if (!mine() || !report) return
      if (elapsedSeconds > 0) { this._reportElapsed = elapsedSeconds; this._reportElapsedKey = this._finishKey() }
      this._bookMore = report.book || null; this._diceBook()
    }).catch(() => {})
    require.async('../../../subpackagePass/run-passport/lib/card.js').then((m) => m.cardOf(this)).then((url) => { if (mine() && url) { this._bookCard = { url, title: this.data.topicName }; this._diceBook() } }, () => {})
  },
  /** 取卡不挡翻页。中途每次打开只接收当前场次、当前进度的图。 */
  _diceRouteCard(run) {
    const { topicId, topicName, dice } = this.data, stage = this._diceStage
    const sessionId = id(run.sessionId), phase = run.phase
    const walked = () => (this.data.nodes || []).filter((n) => n && n.done && !skippedOnly(n))
      .map((n) => [n.nodeId, n.doneAt, n.lat, n.lng, n.name])
    const before = walked(), done = before.length
    const matches = () => {
      const now = (this._runPanels || {}).run, route = (this._routeState || {}).sessionId
      const modelRun = stage && stage.data && stage.data.run
      if (!now || now.phase !== phase || this.data.topicId !== topicId) return false
      if (modelRun && id(modelRun.sessionId) !== sessionId) return false
      return sessionId && done && id(now.sessionId) === sessionId && (!route || id(route) === sessionId) &&
        (!this.data.routeSessionId || id(this.data.routeSessionId) === sessionId) && JSON.stringify(walked()) === JSON.stringify(before)
    }
    if (!matches()) { this._bookDraw = null; return }
    const key = JSON.stringify([topicId, run.sessionId, run.phase, dice.look, dice.pal, before])
    if (this._bookDraw && this._bookDraw.key === key) return this._bookDraw.card
    const job = this._bookDraw = { key }
    const live = () => !this._playDisposed && this._bookDraw === job && this._diceStage === stage && this.data.dice.on &&
      this.data.dice.scene === 'book' && matches()
    const draw = async (again) => {
      if (!live()) { if (this._bookDraw === job) this._bookDraw = null; return }
      let url
      try {
        const m = await diceMap.within(require.async('../../../subpackagePass/run-passport/lib/card.js'), BOOT)
        if (m && live()) url = await m.cardOf(this)
        const spots = url && m.mark && m.mark({}, url).spots
        if (spots && spots.length !== done) url = ''
      } catch (e) { url = '' }
      if (this._bookDraw !== job) return
      if (live() && typeof url === 'string' && url.trim()) {
        job.card = { url, title: topicName, routeCardScope: { doneOnly: true, sessionId, done } }
        this._diceBook()
      } else if (live() && !again) setTimeout(() => draw(true), RETRY)
      else this._bookDraw = null
    }
    // onDiceBook 先交数据再通知总控，等它切到 book 再检查场次。
    Promise.resolve().then(() => draw(false))
  },
  /** 票夹的分包先下着，护照一出来就叫：没下完就换页，微信会盖灰罩、露出故事页。没取到隔 1、2、4 秒自己再取，还不行护照上写「再试一次」。→ Promise<到了没有> */
  _diceRoad() {
    if (this._road) return this._road
    const get = (n) => Promise.resolve().then(() => require.async('../../../subpackageMember/utils/pay-fail-text.js')).catch((e) => { if (n >= HOME_TRY.length || this._playDisposed) throw e; return new Promise((f) => setTimeout(f, HOME_TRY[n])).then(() => get(n + 1)) })
    const tell = (road) => { if (!this._playDisposed) this._diceBook({ road }) }
    tell({ ok: false })
    return (this._road = get(0).then(() => { tell({ ok: true }); return true }, () => { this._road = null; tell({ ok: false, again: true }); return false }))
  },
  /** 护照演完，停在票夹那一格：把票交给票夹，换页。护照一直盖到页面真的换走，收尾在换成以后（_diceFree）。走不了就停在护照上自己再试，不撤它、不露故事页 */
  _diceGoWallet() {
    if (this._diceHome) return
    storyContinuous.markSeen(this._runSessionScope(), 'dice-passport')   // 再进来看记录直接是翻开盖好章的那一页，记录、分享、再走一条线在它底下
    this._diceHome = true
    this._diceHomeGo(0)
  },
  _diceHomeGo(n) {
    const live = () => this._diceHome === true && !this._playDisposed
    this._diceRoad().then((ok) => {
      if (!ok || !live()) return
      const { back } = this._diceKit.wallet, hand = this._diceWallet && this._diceWallet.hand(this._boundPlayOwner())
      let done = false
      const fail = () => {
        if (done) return
        done = true; clearTimeout(this._diceHomeT)
        if (!live()) return
        if (n < HOME_TRY.length) this._diceHomeT = setTimeout(() => this._diceHomeGo(n + 1), HOME_TRY[n]); else { this._diceSet({ gone: false }); this._diceBook({ road: { ok: true, again: true } }) }
      }
      this._diceHomeT = setTimeout(fail, HOME_WAIT)
      releaseNativeBackGuards(() => back(this.data, hand).then(() => { done = true; clearTimeout(this._diceHomeT); this._diceLeft() }, fail))
    })
  },
  /** 护照合上要回票夹：左上返回跟着淡掉，不和票夹自己的返回叠着 */
  onDiceShut() { this._diceSet({ gone: true }) },
  /** 护照上点了「再试一次」 */
  _diceHomeAgain() { this._diceBook({ road: { ok: false } }); if (this._diceHome === true) { this._road = null; this._diceHomeGo(0) } else this._diceRoad() },
  /** 这一局收尾，只收一次 */
  _diceLeft() { if (this._diceHome !== true) return; this._diceHome = 'left'; this._endRunSession() },
  _diceOff() {
    const held = !!this.data.order && this.data.order !== 'read'
    this._diceFree(); this._quizQuit(); this._dicePanels(null)
    this.setData(this.data.act ? { dice: OFF, act: {} } : { dice: OFF })
    this._quizMove()
    // 走完的人重进：进页时因为骰子跳过了自动打开通关，照原来的条件补上
    if (this.data.allDone && !this._diceEnded && finishShown.shouldAutoOpenFinish(this._finishShownKey, this._finishKey())) {
      if (this.data.storyIntro.show) this.setData({ 'storyIntro.show': false })   // 别让出发页垫在底下
      this.setData(held ? { screen: '', chapterFull: false, order: '' } : { screen: '' })
      this.openFinish()
      return
    }
    this._orderDone('dice')
  },
  /** 背包、「我的状态」、结算照这一局来；null 复原，换了一局先复原。分包没来用 dice-plain.js 那份只有数的 */
  _dicePanels(run) {
    const k = this._diceKit || plain, id = ((this._runPanels || {}).run || {}).sessionId
    if (!run || (id && id !== run.sessionId)) { this._applyRunPanels(null); if (this._bagOff) this._bagOff(); else this._applyBagRun(null) }
    if (!run) return
    const scene = this.data.dice.lostScene
    const hidden = scene && scene.item && !scene.seen && (run.lostItem || this._lostEye) && !this._diceRecord
    const bag = hidden && run.items ? { ...run, items: run.items.filter(i => i.from !== 'mid') } : run
    if (this._bagLive) this._bagLive(bag); else this._applyBagRun(bag, k.panelItems)
    this._applyRunPanels(run, k.panelRun)
  },
  _diceReleaseHost() {
    if (this._dice && this._dice.free) this._dice.free()
    if (this._diceLook) this._diceLook.free()
    if (this._diceWallet) this._diceWallet.free()
    this._diceLook = this._diceWallet = null
  },
  _diceFree() {
    if (live === this) live = null
    this._diceSoon = null
    if (this._diceWake) { this._diceWake(); this._diceWake = null }
    unbindStyle(this, '.chfull__stage')
    this._diceG = null
    clearTimeout(this._hushT)
    stuckClear(this)
    this._stuckCounts = null
    if (this._lostEye) this._lostEye.disconnect()
    this._lostEye = null
    this._lastLostKey = null
    this._memorySession = null
    this._lostClaim = null
    if (this._midRevealT) { clearTimeout(this._midRevealT); this._midRevealT = null }
    clearTimeout(this._airT); this._airT = null
    this._midRevealPending = false
    this._midRevealKey = null
    if (this._diceStartT) { clearTimeout(this._diceStartT); this._diceStartT = null }
    if (this._clearCardMotion) this._clearCardMotion()
    if (this._diceEnding) { clearTimeout(this._diceEnding.timer); this._diceEnding = null }
    if (this._quizSound) this._quizSound.left(this)
    this._diceLeft(); if (this._diceHomeT) clearTimeout(this._diceHomeT)
    this._goEnd(); this._seatOff()
    tap.drop(this)
    act.drop(this)
    if (this._diceT) clearTimeout(this._diceT)
    if (this._diceLate) clearTimeout(this._diceLate)
    if (this._diceNext) clearTimeout(this._diceNext)
    this._diceNext = null; this._diceHush(); hold.end(this)
    this._diceT = this._diceLate = null
    if (this._diceTryT) clearTimeout(this._diceTryT)
    this._diceTryT = null; this._diceTrying = false; this._plainStop(); if (this._wayDone) this._wayDone()
    if (this._playLeft) clearTimeout(this._wayC)
    if (this._diceStage && !this._diceHome) this._diceStage.stop()   // 往票夹走的那一下还看得见它：不撤，拆页面时它自己收
    this._diceReleaseHost()
    this._dicePetOff()
    if (this._taleOn) { this._taleOn.due = false; this._taleLet() } this._tale = null
    this._diceReading = null; this._diceSeen = ''; this._diceStage = this._dice = this._diceP = null; this._diceWant = false
  },
  /** 宠物和顶栏收走，屏上留着的也清掉 */
  _dicePetOff() {
    if (this._next) { this._next.free(); this._next = null; this._diceSet({ next: null }) }
    if (!this._dicePet) return
    this._dicePet.free(); this._diceHead.free(); this._dicePet = this._diceHead = null
    if (this.data.dice.on && !this._playDisposed) this._diceSet({ who: '', name: '', face: '', hud: '', bar: '', backFx: '', shade: '', ghost: '', fade: '', soft: '', at: 0 })
  },
  // 倒下、立起：WebView 由 page-fall.wxs 画，Skyline 走共享变量
  _diceFallSky() {
    if (!skyOn(this)) return
    const { shared } = wx.worklet, { h, hz, f, look } = this.data.dice
    const on = this.data.dice.veil || this.data.dice.quiet ? 1 : 0
    this._diceG = { p: shared(0), H: shared(h), hz: shared(hz), f: shared(f), v: shared(on), on }
    bindStyle(this, '.chfull__stage', PF.fallUpdater(this._diceG, look), {}, this._diceG.p)
  },
  /** 故事页收起、露出来：Skyline 只认共享变量。倒下立起过一次以后，行内的透明度盖不过它，支线题就透出底下的故事（12-28 真机）。支线题收放 300ms，归零进恢复球退字 350ms */
  _diceVeilSky() {
    const g = this._diceG, x = this.data.dice, on = x.veil || x.quiet ? 1 : 0
    if (g.on === on) return
    g.on = on
    g.v.value = (x.quiet || x.fold && x.scene !== 'ending') && !this.data.reducedMotion ? wx.worklet.timing(on, { duration: x.quiet ? 350 : 300, easing: wx.worklet.Easing.linear }) : on
  },
  _diceTip(v) {
    const g = this._diceG
    if (!g) return
    const { timing, Easing } = wx.worklet, down = String(v).startsWith('down')
    if (!v || this.data.reducedMotion) { g.p.value = down ? 1 : 0; return }
    if (!down) g.p.value = 1
    g.p.value = timing(down ? 1 : 0, { duration: down ? PF.DOWN : PF.UP, easing: Easing.linear })
  },
  onPageFall() {},
  onDiceRun(e) { const no = id((e.detail.run || {}).sessionId); if (no && !(this._routeState || {}).sessionId && this._serverRunKey !== no) { this._serverRunKey = no; if (this._cast && this._castInit) { this._castInit(); this._castSyncDialogue() } }   // 掷了开局才有这一局，/nodes 是在那以前读的：本机存的从这一刻起归它
    const hpName = ((this.data.themeBag || {}).names || {}).hp || '', { page } = this.data.dice; if (page && page.hpName !== hpName) this._diceSet({ page: { ...page, hpName } })
    const run = e && e.detail && e.detail.run
    if (run && run.enabled !== false && lead.active(this.data)) {
      const session = String(run.sessionId), fresh = this._memorySession !== session
      const lost = diceUpgrades.roadResult(run) === 'pet_win'
      if (fresh || !lost) this._lostClaim = null
      const pending = run.lostItem
      const stop = pending ? pending.stop : this._lostClaim
      const item = (run.items || []).find(i => i.from === 'mid' && i.in === 'bag' && (stop == null || i.stop === stop))
      const scene = run.lostScene || {}
      const raw = { lines: scene.lines || run.lostLines || run.miss, item: item || pending || scene.item,
        seen: stop != null ? !!item : scene.seen === true || run.lostSceneSeen === true }
      const key = lost ? JSON.stringify([session, raw.lines, raw.item]) : ''
      if (fresh || key !== this._lastLostKey) {
        if (this._lostEye) this._lostEye.disconnect()
        this._lostEye = null
        this._lastLostKey = key
        this._memorySession = session
        if (fresh) this._diceSet({ lastLine: '' })
        if (!lost && this.data.dice.lostScene) this._diceSet({ lostScene: null, lostLines: [] })
        if (lost) this._diceShowLostScene({ ...raw, inline: !!run.miss })
      } else if (lost && raw.seen === true && !this.data.dice.lostScene.seen) this._diceShowLostScene({ ...raw, inline: !!run.miss })
      const lastLine = this.data.dice.lastLine || ((run.canRoll === 'end' || run.end || run.phase === 'DONE') ? memory(this, run) : '')
      const lostScene = this.data.dice.lostScene || null
      if (page && (fresh || lastLine || lostScene || (page.ending || {}).lostScene)) {
        this._diceSet({ lastLine, page: { ...this.data.dice.page, ending: { ...this.data.dice.page.ending, lastLine, lostScene } } })
      }
    }
    if (this._dice) { this._dice.run(run); this._quizAgain() } if (this._dicePet) this._dicePet.run(run); this._dicePanels(run); this._taleRun(run)
    if (run && run.enabled !== false && !this.data.carol && this.data.dice.on && this.data.chapterFull && run.mid && run.mid.final === true) {
      const midKey = JSON.stringify([run.sessionId || '', run.mid.rollCount || '', run.mid.ok, run.mid.die, run.mid.dice || []])
      if (midKey !== this._midRevealKey) {
        this._midRevealKey = midKey
        this._midRevealPending = true
        if (this.data.dice.scene === 'story') this._diceMidReveal()
      }
    }
    if (this.data.chapterFull && lead.active(this.data)) this._leadLay()
    if (this._diceWallet && (run || {}).phase === 'DONE') { this._diceBook(); this._diceWallet.ready() } },
  /** 翻开的护照自己有返回：故事页那颗让开，屏上只有一个 */
  _diceOwnBack(scene) { const s = this._diceStage, d = (s && s.data && s.data.d) || {}, own = scene === 'book' || scene === 'passport' && !!(d['run-passport'] || {}).seen; if (own !== !!this.data.dice.ownBack) this._diceSet({ ownBack: own }) },
  onDiceView(e) {
    frame.view(this, e.detail)
    if (e.detail.scene !== 'quiz' && (this._quizNow || {}).stop || ['back', 'leave', 'ball'].includes(e.detail.step)) stuckClear(this)
    else if (e.detail.scene === 'quiz' && !this._stuckState && this._quizNow && this._quizNow.up) quizEvent(this, 'up')
    this._diceOwnBack(e.detail.scene); const fly = e.detail.scene === 'duel' && e.detail.step === 'leave', c = this._diceStage && this._diceStage.data
    if (fly) { this._taleHold(); this._taleRun(c && c.run) }
    if (e.detail.scene === 'points' && this.data.order === 'dice' && !this.data.carol) setTimeout(() => { if (!this._playDisposed) this._flyHold() }, 0)
    if (e.detail.scene === 'ending' && e.detail.step === 'solo' || e.detail.scene === 'duel' && e.detail.kind === 'end' && e.detail.step === 'leave' && !e.detail.back) this._diceEndAsk().catch(() => {})
    if (this._diceWallet && ['ending', 'passport'].includes(e.detail.scene)) { this._diceWallet.ready(); this._diceRoad() }
    if (this._dice) { this._dice.view(Object.assign({ notice: this._diceStage && this._diceStage.data.notice }, e.detail)); this._quizAgain() } if (e.detail.scene === 'quiz' && e.detail.step === 'back') this._quizFold(true)   // 题自己那颗返回：正文和顶栏同一时候淡回来
    if (this._dicePet) { this._diceHead.view(e.detail.scene, e.detail.step, e.detail.mute); this._dicePet.view(e.detail) } if (this._diceLook) this._diceLook.view(); if (this._bagFail) this._bagFail(c && c.notice)
    if (e.detail.scene === 'story') this._airWake(true); else { clearTimeout(this._airT); this._airRest(true) }   // 题、骰子、护照盖着故事：背后不用动
    if (!this.data.carol && e.detail.scene === 'duel' && e.detail.kind === 'mid' && e.detail.step === 'leave') this._midRevealPending = true
    if (!this.data.carol && e.detail.scene === 'story' && this._midRevealPending) this._diceMidReveal()
    if (!fly) this._taleLet() },
  /** 侧掷结果落定回到故事：没露全就平滑滚到结果行/支线链接露全且不被底栏与宠物遮住；已露全或手指正按着就不抢。 */
  _diceMidReveal() {
    clearTimeout(this._midRevealT)
    this._midRevealT = null
    if (this._playDisposed || this.data.carol || !this.data.chapterFull || !this.data.dice || !this.data.dice.on || this.data.dice.scene !== 'story') return
    if (typeof this.createSelectorQuery !== 'function') return
    const t0 = Date.now(), wait = this.data.reducedMotion ? 0 : 80
    this._midRevealT = setTimeout(() => {
      this._midRevealT = null
      if (this._playDisposed || this.data.carol || !this.data.chapterFull || !this.data.dice || !this.data.dice.on || this.data.dice.scene !== 'story') return
      if (this._storyTouching || (this._storyTouchAt || 0) > t0) return
      let rpx = 0.5
      try { const w = (typeof wx !== 'undefined' && wx && (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync())).windowWidth; if (w > 0) rpx = w / 750 } catch (_) { /* 按 375 宽 */ }
      this.createSelectorQuery()
        .select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true })
        .selectAll('#diceMid >>> .sd__miss').boundingClientRect()
        .select('#diceSide >>> .sd__go').boundingClientRect()
        .select('#diceMid').boundingClientRect()
        .exec((res) => {
          if (this._playDisposed || this.data.carol || this._storyTouching || (this._storyTouchAt || 0) > t0) return
          const box = res && res[0], miss = res && res[1], sideGo = res && res[2], mid = res && res[3]
          if (!box || !box.node || typeof box.node.scrollTo !== 'function' || !(box.height > 0)) return
          let target = null
          if (Array.isArray(miss) && miss.length) {
            target = miss.reduce((acc, r) => (r ? { top: Math.min(acc.top, r.top), bottom: Math.max(acc.bottom, r.bottom) } : acc), { top: Infinity, bottom: -Infinity })
            if (!Number.isFinite(target.top)) target = null
          }
          if (!target) target = sideGo && sideGo.bottom > sideGo.top ? sideGo : mid && mid.bottom > mid.top ? mid : null
          if (!target) return
          this._midRevealPending = false
          const top0 = box.top || 0, top = target.top - top0, bottom = target.bottom - top0
          const edgeBottom = Number(((this.data.dice || {}).edge || {}).bottom) || 0
          const clear = Math.max(edgeBottom + 44, FADE_RPX * rpx) + 8
          const viewBottom = box.height - clear
          let delta = 0
          if (bottom > viewBottom) delta = Math.min(Math.ceil(bottom - viewBottom), Math.max(0, top))
          else if (top < 0) delta = Math.floor(top)
          if (!delta) return
          const opt = { top: Math.max(0, Math.round((box.scrollTop || 0) + delta)), animated: !this.data.reducedMotion }
          if (this._storyTo) this._storyTo(box.node, opt); else box.node.scrollTo(opt)
        })
    }, wait)
  },
  /** 总控的提示条在顶栏下面：页面自己的路线提示和它同一个位置，让它。玩家点了总控那颗「再试一次」，路线也跟着重读，读回来再放开 */
  _diceNote(on) {
    this._diceNoted = on
    const free = () => { if (!this._diceNoted) this._diceSet({ note: false }) }
    if (on) this._diceSet({ note: true })
    else if (/重试/.test(this.data.routeNotice)) this.refreshRouteState().then(free, free)
    else free()
  },
  onDicePage(e) {
    if (e.detail.type === 'pet.take' && (e.detail.payload || {}).lead) return
    if (e.detail.type === 'wallet-again') { this._diceHomeAgain(); return } if (e.detail.type === 'note') { this._diceNote(e.detail.payload.on); return } if (e.detail.type === 'keep') { storyResume.patch(this._runSessionScope(), { points: e.detail.payload.state }); return } if (this._dice) this._dice.page(e.detail.type, e.detail.payload); if (this._dicePet) this._dicePet.page(e.detail.type, e.detail.payload) },
  /** 背后的星星、云：十几秒没人碰就停在那一帧，手一碰接着走。它一直走，整页就每一帧重铺，手机放着发烫（12-28 真机：光停在故事页就占近三个核） */
  _airWake(home) {
    if (!home && this.data.dice && this.data.dice.scene && this.data.dice.scene !== 'story') return
    clearTimeout(this._airT)
    this._airT = this._playDisposed ? null : setTimeout(() => this._airRest(true), AIR_REST)
    this._airRest(false)
  },
  _airRest(on) {
    const d = this.data.dice
    if (this._playDisposed || !d || !d.on || !!d.calm === on) return
    this._diceSet({ calm: on })
    if (this._skyRest) this._skyRest(on)
  },
  /** 手指（touchstart / touchend）和顶栏上的几颗：open 进宠物模式、close 回故事、bag 背包 */
  onDicePet(e) {
    if (e.type === 'touchstart') { this._storyTouching = true; this._storyTouchAt = Date.now(); this._airWake() }
    else if (e.type === 'touchend' || e.type === 'touchcancel') this._storyTouching = false
    if (e.type && e.type.startsWith('touch') && frame.playing(this)) { if (this._stuckState) this._diceStuckTouch(); return }
    const on = this._dicePet, what = e.currentTarget.dataset.do || e.type
    if (what === 'hint' && this._stuckState && this._stuckState.hasHint) { this._diceOpenStuckHint(); return }
    if (what === 'touchstart' && this._stuckState) this._diceStuckTouch()
    if (on && on[what]) on[what](e)
    if (this._next && what === 'touchstart') this._next.touch(e)
    if (this._dice && e.type && e.type.startsWith('touch')) this._dice.hand(e, 'story')   // 往左滑进宠物模式
  },
  // 滚了、走了：原来的照做，再告诉它
  _flowScroll: after('_flowScroll', 'scroll'), _onFlowLocation: after('_onFlowLocation', 'locate'), onWalkVoice: after('onWalkVoice', 'pill'),
  /** 返回：背包、线索开着只收它；宠物模式开着就先回故事，再按一次才问要不要离开 */
  openLeaveConfirm() { if (this._bagBack && this._bagBack()) return; if (this._dicePet && this._dicePet.back()) return; return leave.apply(this, arguments) },
  onDiceAct(e) {
    const { type, payload } = e.detail, d = this.data
    if (type === 'heal-open' && (d.badgeNextHeld || d.medal?.show || d.rewardDrop?.show || d.playKit?.show || d.advancedPlay?.show)) return
    if (this._dice) this._dice.act(type, payload); else if (this._plain) this._plainAct(type, payload)
  },
  onDiceMapPin(e) { this._mapPin(e) }, onDiceMapBlank() { this._mapBlank() },
  onSeatGo(e) { frame.remember(this, e); this._seatGo(e) }, onSeatNav() { this._seatNav() }, onNextTap(e) { this._seatTap(e) }, onNextDown(e) { this._seatTap(e, 'down') },
  onDiceLead(e) { this._leadAct(e) },
  onCardQuizAct(e) {
    const type = e.detail.type
    quizEvent(this, type)
    if ((type === 'ink' || type === 'up') && this._quizNow && !this._quizNow.veil) frame.main(this, '')
    if (type === 'close') frame.main(this, 'back')
    if (type === 'fallback') frame.clear(this)
    return this.onQuizAct(e)
  },
  onCardQuizDone(e) {
    stuckClear(this)
    frame.main(this, 'leave')
    return this.onQuizDone(e)
  },
  _clearCardMotion() {
    endKit(this)
    this._heroShown = ''; this._fromCard = null
    frame.clear(this); hero.clear(this)
  },
  // 2026-12-27 E 五处玩法提升宿主接线(纯逻辑在 dice-upgrades.js)
  _diceLeadProgress(opts) { return diceUpgrades.leadProgress(opts) },
  _diceStuckHint(opts) { return diceUpgrades.stuckHintState(opts) },
  _diceStuckArm(hasHint) {
    stuckClear(this)
    if (!hasHint || !lead.active(this.data) || this.data.diceReview) return
    const q = this._quizNow, key = q && q.nodeId && JSON.stringify([this.data.routeSessionId, q.key || q.nodeId, q.type])
    const counts = this._stuckCounts || (this._stuckCounts = {})
    this._stuckState = { q, key, hasHint: true, askedCount: counts[key] || 0 }
    this._diceStuckTouch()
  },
  _diceStuckTouch() {
    const st = this._stuckState
    if (!st || st.askedCount >= diceUpgrades.STUCK_MAX_ASK) return
    clearTimeout(this._stuckTimer)
    const timer = this._stuckTimer = setTimeout(() => {
      if (this._stuckState !== st || timer !== this._stuckTimer) return
      this._stuckTimer = null
      this._diceStuckFire()
    }, diceUpgrades.STUCK_IDLE_MS)
  },
  _diceStuckClear() { stuckClear(this) },
  _diceStuckFire() {
    const st = this._stuckState, q = this._quizNow
    if (!st || this._playDisposed || this._themeHidden || this.data.diceReview || !lead.active(this.data) ||
      q !== st.q || q && (q.done || q.read || q.fold) || this._quizHintRow && !this._quizHintRow()) return
    const stage = this._diceStage
    const shell = q && q.stop ? stage && stage.selectComponent('#q-shell') : this.selectComponent && this.selectComponent('#qShell')
    if (shell && (shell._ph !== 'play' || (shell.data.st || {}).ask)) return
    const pet = shell ? shell.selectComponent('.qs__pet') : !st.key && stage && stage.selectComponent('#pet')
    if (!pet || pet.tucked && pet.tucked() || pet.data && pet.data.line) return
    const res = this._diceStuckHint({ idleMs: diceUpgrades.STUCK_IDLE_MS, askedCount: st.askedCount, hasHint: st.hasHint })
    if (!res.shouldPrompt) return
    if (pet.bad) pet.bad({ hint: true, line: '要看提示吗？', wait: 0 })
    else if (pet.say) pet.say('要看提示吗？')
    else return
    st.askedCount = res.askedCount
    if (st.key) this._stuckCounts[st.key] = st.askedCount
    this._diceStuckTouch()
  },
  _diceOpenStuckHint() {
    const st = this._stuckState
    if (!st || this._playDisposed || this._themeHidden || st.q !== this._quizNow) return false
    if (st.q) {
      if (!st.askedCount || !this._quizHintRow() || st.q.done || st.q.read || st.q.fold) return false
      this._diceStuckTouch()
      this._quizHint()
      return true
    }
    stuckClear(this)
    if (typeof this.openHelpPanel === 'function') {
      this.openHelpPanel()
      return true
    }
    return false
  },
  _diceLastRollLine(run, authorLines) { return diceUpgrades.lastRollLine(run, authorLines) },
  _diceRoadPickup(event) {
    if (this.data.dice.on && !this.data.carol && this._runSessionScope) return pickup.road(this, event, diceUpgrades.roadPickupState)
    const old = this._roadPickupState || {}
    const picked = new Set([...(old.storyPickedIds || []), ...(this._storyPickedIds || [])])
    const bag = this.data.themeBag || {}
    for (const row of Object.values(bag.items || {}).concat(bag.pendingRows || [])) {
      picked.add(row.id)
      if (row.storyItemId != null) picked.add(row.storyItemId)
    }
    const next = diceUpgrades.roadPickupState({ ...old, storyPickedIds: picked }, event)
    this._roadPickupState = next
    return next
  },
  _diceLostScene(raw) { return diceUpgrades.lostScene(raw) },
  _diceShowLostScene(raw) {
    const out = this._diceLostScene(raw)
    const lostLines = out.lines.map((t, index) => ({ i: index, index, text: storyPrint.text(t) }))
    const lostScene = { ...out, show: !!out.item || !!lostLines.length, lostLines }
    this._diceSet({ lostScene, lostLines: raw.inline ? [] : lostLines })
    if (this._lostEye) this._lostEye.disconnect()
    this._lostEye = null
    if (out.item && !out.seen && this.createIntersectionObserver) this._watchLostItem()
    return out
  },
  _watchLostItem() {
    if (this._lostEye) this._lostEye.disconnect()
    const raw = this.data.dice.lostScene
    const eye = this._lostEye = this.createIntersectionObserver({ thresholds: [.7] })
    eye.relativeToViewport().observe('#lost-item', r => {
      const d = this.data.dice
      if (eye !== this._lostEye || this._playDisposed || this._themeHidden || this._chapterReadCursor || !lead.active(this.data) ||
        (this._isPlayAccountCurrent && !this._isPlayAccountCurrent()) ||
        d.veil || d.lock || this.data.diceReview || !(r.intersectionRatio >= .7)) return
      const run = (this._runPanels || {}).run
      if (!run || String(run.sessionId) !== this._memorySession || diceUpgrades.roadResult(run) !== 'pet_win') return
      // E07 网页 lostWay：露出七成才发起领取。背包和护照只认这一局的服务端回执。
      if (run.lostItem) {
        const { stop } = run.lostItem
        if (!Number.isSafeInteger(stop) || stop < 1 || this._lostClaim === stop || this._diceRecord ||
          !this._dice || !this._diceStage || !diceNext.clear(this.data) || d.scene !== 'story' ||
          !run.mid || run.mid.final !== true || run.mid.ok !== false || stop !== raw.item.stop) return
        this._lostClaim = stop
        eye.disconnect()
        this._lostEye = null
        this._dice.act('item', { do: 'take', from: 'mid', stop })
        return
      }
      if (!(run.items || []).some(i => i.from === 'mid' && i.in === 'bag' && i.id === raw.item.id)) return
      this._diceShowLostScene({ ...raw, inline: !d.lostLines.length, seen: true })
      this._dicePanels(run)
      this._diceSet({ page: { ...d.page, ending: { ...d.page.ending, lostScene: d.lostScene } } })
    })
  },
  _cardKitShown() { if (this._going?.state === 'late') this._goLook(this._going); if (this._kitTurn) kitTurn(this, 'shown'); hero.move(this, false, false) },
  _cardKitLeaving() { endKit(this); hero.move(this, true, !!(this.data.playKit || {}).readyForBase) },
  onCardBack(e) { this._cardKitLeaving(); return this.closePlayKit(e) },
  onCardSystemBack(e) {
    if (!this.data.journeyCheck.show && this.data.playKit.show) {
      if (this.data.playKit.quiz) frame.main(this, 'back')
      else this._cardKitLeaving()
    }
    return this.onGameStageBack(e)
  },
  onCardVerdict(e) {
    if (this.data.playKit.show) this._cardKitLeaving()
    return this.onKitVerdictTap(e)
  },
  onCardKitAction(e) {
    const action = (e.detail || {}).action
    if (e.detail?.type === 'hangman') kitTurn(this, action)
    if (action === 'close' || action === 'requestclose') this._cardKitLeaving()
    return this.onPlayKitAction(e)
  },
  onDiceNext(e) { if (this._next) this._next.act(e.detail.type) },
  onDiceHand(e) { if (this._stuckState) this._diceStuckTouch(); if (this._dice && !frame.playing(this)) this._dice.hand(e, e.currentTarget.dataset.pane) },
  onDiceFeel(e) { if (this._diceKit) this._diceKit.haptic.play(e.detail.name) },
}
  return Object.assign(m, storyTail.methods(), diceMap.methods())
}

/** 章的序号：开了掷骰的照网页写「第一章」（base.html:4683） */
const no = (i, on) => (on ? '第' + ('一二三四五六七八九十'[i] || i + 1) + '章' : '第 ' + (i + 1) + ' 章')

module.exports = { STAGE, ping, heard, no, methods, data: { dice: OFF } }
