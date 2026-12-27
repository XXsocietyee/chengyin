'use strict'
// 任何主题的一站都走新题面（playrun/components/q-shell）：选择、选图、选字、排序、连线、分类、剧情选择。
// 这一半定接不接、什么时候开、退回去；打开以后的事在分包 playrun/story/quiz.js，跟题壳一起取（pages/play 快满了）。
// 只换画面：作答仍经 onPlayKitAction，判题和接口不变。新题面起不来就把同一个 kit 还给现有面板。
//   playKit.quiz  'on' 新题面接着 | 'wait' 先不出（取分包、等玩家读完、等骰子那一场演完）| 空 = 现有面板
//   quiz          { show 页面根上那一个开着, lock 正文不让滚, veil 正文收起（ms 毫秒淡掉，第 lo 到 hi 段一下子收）, fold 正往回收, kept 收回去过、外壳留着, data 给外壳的 }
const { TYPE_OF, pickPlayKit } = require('./playkit-view.js')
const { qaOptions } = require('./playkit-questo.js')
const { mineMap, saidParas } = require('./story-continuous.js')
const { doneStopCard, compassView } = require('./flow-walk.js')
const entry = require('./dice-question-entry.js')
const storyResume = require('./story-resume.js')
const cyModal = require('../../../utils/modal.js')
const cyToast = require('../../../utils/toast.js')
const { canContinue } = require('./playkit-r5-segments.js')
const { isStaleFix } = require('./play-location-once.js')
const { stamp } = require('./arrival-reading.js')

const TYPES = ['qa', 'hangman', 'sort', 'match', 'classify', 'branch']   // 主包先挡一道：别的玩法不取分包
const PACK_MS = 2500     // 分包这么久没到，这一站用现有面板
const LEFT_MS = 4000     // 点了继续、这么久还停在这一站：把现有面板放出来，不留空白
const LOOKS = /\blook--(stardust|paper|survival|cyber)\b/
const SEAT_MS = 8000     // 玩法这么久没消息，把它自己那张带重试的面板放出来
const SOON_MS = 50       // 等到了，马上接着走
const CARD_MS = 600, CARD_TRIES = 20   // 去到站，隔这么久看一眼发没发出去；重取定位最多 8 秒
const DEAF_MS = 500      // 刚走到这一站的半秒不收点击，防误触
const OFF = { show: false, veil: false, run: null, data: null }

const str = (v) => (v == null ? '' : String(v))
const passed = (k) => !!k && (k.type === 'hangman' ? !!k.solved : k.type === 'branch' ? !!k.ended : !!k.passed)
const lookOf = (cls) => (LOOKS.exec(cls || '') || [0, 'stardust'])[1]
const readMs = (n) => Math.min(9000, 1200 + n * 62)   // 网页 proto/run/src/run.js 的读完时间

/** 这些站里有没有新题面可能接的 */
function hasQuiz(nodes) {
  return (nodes || []).some((n) => {
    if (!n || n.done || !n.advancedConfigJson) return false
    let c = null
    try { c = JSON.parse(n.advancedConfigJson) } catch (e) { return false }
    return !!c && TYPES.some((t) => c[t] && c[t].enabled !== false)
  })
}
/** 站前面那几段正文：题从最后一段里长出来，等多久看它们有多少字 */
function ownWords(paras, nodeId, late) {
  let at = (paras || []).findIndex((p) => (p.kind === 'game' || p.kind === 'kit') && str(p.nodeId) === str(nodeId))
  if (at < 0 && late) at = paras.length   // 那一格还没补上：就在最后
  let i = at - 1, n = 0
  while (i >= 0 && paras[i].kind === 'text' && (n === 0 || paras[i].blk === paras[at - 1].blk)) { n += Array.from(paras[i].text || '').length; i -= 1 }
  return n
}
/** 同一站里还有下一个玩法时，服务端直接给下一个；刚做完的这一道从同一份视图里取回来 */
function finished(view, kit) {
  const seg = Object.keys(TYPE_OF).find((k) => TYPE_OF[k] === kit.type)
  if (!view || !view.playKit || !seg || !view.playKit[seg]) return null
  const k = pickPlayKit(Object.assign({}, view, { playKit: { [seg]: view.playKit[seg] } }), new Date())
  return k && k.type === kit.type ? k : null
}

// 写成 const 对象再返回：台账、处理器门禁只扫 `const X = {` 的键
function methods(req) {
  const m = {
  /* ---------- 分包 ---------- */
  _quizBoot(nodes) { if (!this.data.isMock && hasQuiz(nodes)) this._quizFetch() },
  /** false = 这台手机取不了分包，马上用现有面板 */
  _quizFetch() {
    if (this._quizC || this._quizP) return true
    const fail = () => { this._quizP = null; if (this._quizHeld && !this._playDisposed) { this._quizOld = this._quizHeld; this._quizAgain() } }   // 正等着它的那一站马上用现有面板
    try {
      this._quizP = Promise.all([require.async('../../playrun/components/q-shell/contract.js'), require.async('../../playrun/story/quiz.js')]).then(([c, live]) => {
        Object.assign(this, entry.bind(live.methods({ passed, lookOf, mineMap, req, compassView, opts: qaOptions, resume: storyResume, isStaleFix, stamp, done: (view) => canContinue(view) && passed(pickPlayKit(view, new Date())) }), req)); this._quizC = c; this._quizP = null; if (this.data.chapterFull) this._quizPics((this.data.nodes || []).find((n) => n && !n.done)); this._quizAgain()
      }).catch(fail)
      require.async('../../playrun/core/haptic.js').then((h) => { this._quizFeel = h }, () => {})
      return true
    } catch (e) { return false }
  },

  /** 页面写 playKit 的那一处从这里过 */

  /* ---------- 开了掷骰的：点一站就开这一站，站点卡一次都不出 ---------- */
  /** 站点卡原来的入口都到这里：章末那一行、搜到的站、延伸任务、改去的站。同步中、本场结束、没解锁在 openSheet 里先判过。true = 接住了 */
  _quizTap(node) {
    if (!(this.data.dice || {}).on) return false
    if (node.done) { const c = doneStopCard(node, this.data.nodes, '', null); this.diegetic(c.name + ' · ' + c.result); return true }
    const { ahead } = this._sheetFacts(node)
    if (ahead) { cyToast('先完成：' + ahead); return true }
    if (this._quizAppeal(node)) return true
    this._quizAsk(node.nodeId)
    return this._quizGo(node, true)
  },
  /** 到站被拦、能申诉的：原来写在站点卡上的「申诉」「重新确认」，再点这一站时问 */
  _quizAppeal(node) {
    const id = str(node.nodeId), v = this.data.guardAppealView, g = this.data.arrivalGuard || {}
    if (v && v.state === 'FOUND' && v.result && v.result.canReverify && str((v.reference || {}).nodeId) === id) { this.reverifyGuardArrival(); return true }
    if (!g.appealable && str(g.nodeId) === id) {   // 作者批准的替代站，原来写在站点卡上的「改去」。关掉弹窗算「我已到达」：再核一次，不会替玩家换站
      const to = (g.fallbacks || []).find((r) => { const n = (this.data.nodes || []).find((x) => str(x.nodeId) === str(r.nodeId)); return n && !n.done })
      if (!to) return false
      cyModal.show({ title: '本次到达未记录', content: g.message || '', confirmText: '改去「' + to.name + '」', cancelText: '我已到达', success: (r) => { if (this._playDisposed) return; if (r && r.confirm) this.openArrivalFallback({ currentTarget: { dataset: { nodeid: to.nodeId } } }); else this._quizGo(node) } })
      return true
    }
    if (!g.appealable || str(g.nodeId) !== id || v && v.command) return false
    cyModal.show({ title: '本次到达未记录', content: g.message || '', confirmText: '我已到达', cancelText: '申诉', success: (r) => { if (this._playDisposed) return; if (r && r.confirm) this._quizGo(node); else this.appealArrivalFromSheet() } })
    return true
  },
  /** 开这一站：有玩法就开，只要到达的直接走到达。定位那一问在 startGame 的 _startGate，问完才开 */
  _quizGo(node, tapped) {
    const id = str(node.nodeId), now = this.data.advancedPlay || {}
    if (!(this.data.dice || {}).on) return false
    if (now.show && now.node && str(now.node.nodeId) === id) { if (now.err) this.retryAdvancedStart(); else if (this._quizWaits()) this._quizPush(); return true }   // 快点两下
    if (this._leadHolds(node.chapterId)) {
      if (this._autoInlined) delete this._autoInlined[id]
      this.diegetic('本章还没开启，等队长放行')
      return true
    }
    if (!node.hasTemplate && (this._quizAuto || {})[id]) return true   // 读到就开的只开玩法，不替玩家到站
    if (this.data.storyMap) this.setData({ storyMap: false })
    if (!this.data.chapterFull) this.openChapterFull()
    this.setData({ 'sheet.node': node })
    if (node.hasTemplate && !(this._quizAuto || {})[id] && this._runSessionScope) {
      const saved = storyResume.read(this._runSessionScope())
      const pending = Array.isArray(saved.questionEntries) && saved.questionEntries.some(e => str(e.nodeId) === id)
      const explicit = tapped && (pending || node.diceAttempts)
      if (explicit || node.diceAttempts && !pending && str(saved.openNodeId) !== id) this._entryReopen = id
    }
    if (node.hasTemplate) this.startGame(); else this.onSheetGoTap()
    return true
  },
  /** 关都过了，马上开题：正文里没有这一站的，在最后补上这一站，题从它前面那段话里长出来；没打开的提示和重试也在这一行 */
  _quizSeat(node) {
    const id = str(node.nodeId), top = this._storyTop
    storyResume.patch(this._runSessionScope(), { openNodeId: id, placed: this._startPassed === this._sessionKey() + ':' + id ? id : '' })   // placed：这一站是定位核过才开的
    this._storyOpenNode = true
    if (!this.data.chapterFull) return
    this._flowInlineOpen = id
    clearTimeout(this._quizN)
    this._quizN = setTimeout(() => { const a = this.data.advancedPlay || {}; if (!this._playDisposed && a.show && !a.err && str((a.node || {}).nodeId) === id && !(this.data.playKit || {}).kit) this._quizPanel() }, SEAT_MS)
    this._seatLate = null
    const put = () => {
      const ps = this.data.chapterParas || [], n = ps.length
      if (this._playDisposed || ps.some((p) => (p.kind === 'game' || p.kind === 'kit') && str(p.nodeId) === id)) return
      this.setData({ ['chapterParas[' + n + ']']: { i: n, kind: 'game', seat: 1, nodeId: node.nodeId, text: node.name || '', url: '', audioKey: 'ch' + n, in: true, dir: 'up', d: 0 }, paraLimit: Math.max(this.data.paraLimit || 0, n + 1) }, () => this._quizStay(top))
    }
    // 手机上正文一接长，列表自己弹回最上面，上一章会翻出来半秒：新题面接的，等它把正文盖住了再补（quiz.js _quizVeil）
    if (this.data.sky && this.data.dice.on && this._quizWill(node)) this._seatLate = put; else put()
  },
  _quizSeatNow() { const put = this._seatLate; this._seatLate = null; if (put) put() },
  /** 玩法自己画的那张面板（留言这类没有题面的、一直没消息的）放出来 */
  _quizPanel() { this._quizSeatNow(); this._startOpened(); if ((this.data.dice || {}).on && (this.data.advancedPlay || {}).inline) this.setData({ 'advancedPlay.inline': false }) },

  /* ---------- 该不该接 ---------- */
  _quizKey(kit) { return [(this.data.advancedPlay.node || {}).nodeId, kit && kit.sessionId].map(str).join('|') },
  _quizRun() { return str((this._routeState || {}).sessionId) || 'one' },
  /** 这一站会由新题面接：它自己从正文里长出来，前面不盖外观转场（不然正读着就黑一下） */
  _quizWill(node) { return !!this._quizC && this._quizBad !== this._quizRun() && !!node && !!node.advancedConfig && TYPES.some((t) => (node.advancedConfig[t] || {}).enabled) },
  _quizNode() { return str((this.data.advancedPlay.node || {}).nodeId) },
  _quizOn() { return !!(this.data.playKit || {}).quiz },
  /** 开了掷骰、题已经过了，只差服务器让往下走：停在做完那一屏等，多久都不出老面板 */
  _quizWaits() { const k = this.data.playKit || {}; return this._quizMine() && passed(k.kit) },
  /** playKit 的新状态从这里过一遍：接的话改成整屏、旧面板都不出；不接就原样 */
  _quizTake(state) {
    const kit = state && state.kit, q = this._quizNow
    this._quizRaw = state
    if (!kit) return state
    if (!q && kit.type === 'qa') this._quizPics(null, kit)
    const key = this._quizKey(kit), on = Object.assign({}, state, { quiz: 'on', show: true, card: false, pop: false })
    if (q && q.key === key && this.data.playKit.quiz === 'on') {
      if (q.done) { if (state.readyForBase && !this.data.playKit.readyForBase && this.data.dice.on) this._quizRest(key, SOON_MS); return this.data.dice.on ? Object.assign(on, { show: false }) : on }
      const same = kit.type === q.type, shown = same ? kit : finished((this._advancedGameComponent() || { data: {} }).data.state, q) || Object.assign({}, q.kit, { passed: true, solved: true, ended: true })
      q.more = !same && !state.readyForBase   // 全做完时服务端给的又是第一道，不算还有
      this._quizSync({ kit: shown })
      return on
    }
    if (q) this._quizDrop()
    const idle = this.data.dice.on && this.data.chapterFull && !this.data.isPreview && passed(kit) && this._quizIdle === key
    if (idle && this._quizOld !== key) { if (state.readyForBase) this._quizRest(key, SOON_MS); return Object.assign({}, state, { quiz: 'wait', show: false, card: false, pop: false }) }   // 过了、正停在做完那一屏等：不再开题，也不出老面板
    if (TYPES.indexOf(kit.type) < 0 || this._quizOld === key || this._quizBad === this._quizRun()) return this._quizPlain(state)
    if (!passed(kit) && (kit.terminal || kit.finished)) return state
    const wait = Object.assign({}, state, { quiz: 'wait', show: !this.data.chapterFull && state.show, card: false, pop: false })
    // 早就做完、只差继续的：页面马上接着走，不把题再打开一遍
    if (state.readyForBase && passed(kit) && !this.data.isPreview) { if (this.data.chapterFull && this.data.dice.on) { this._quizRest(key); return wait } return this.data.chapterFull ? this._quizHold(key, LEFT_MS, wait) : state }
    if (!this._quizC && passed(kit) && this.data.dice.on && this.data.chapterFull && !this.data.isPreview) { this._quizFetch(); this._quizRest(key); return wait }
    if (!this._quizC) return this._quizFetch() ? this._quizHold(key, PACK_MS, wait) : state
    if (!this._quizC.kindOf(kit, lookOf(this.data.lookClass))) return state
    const left = Math.max(this._quizLeft(kit), (this._quizFly || 0) - Date.now())
    if (left > 0) { const a = (this._quizAuto || {})[this._quizNode()]; if (a && !a.aimed) { a.aimed = true; this._quizAim(true) } this._quizSoon(left); return wait }
    const d = this.data.dice, stage = !!(d && d.on && this._dice && this._dice.ready())
    if (stage && d.scene !== 'story' && ['boot', 'read', 'off'].indexOf(d.scene) < 0) return wait   // 骰子那一场演完再开
    const stop = stage && d.scene === 'story' && this._quizLate !== key ? this._dice.stopOf(this._quizNode()) : 0
    if (stage && d.scene === 'story' && !stop && this._quizLate !== key) return this._quizHold(key, PACK_MS, wait, 1)   // 这一局还没重读到这一站
    clearTimeout(this._quizT); this._quizHeld = ''
    if (this.data.dice.on) entry.bind(this, req)
    this._quizOpen(key, kit, stop)
    return on
  },
  /** 先都不出，过了 ms 还没等到就放手：late = 骰子没认出这一站，改用页面根上那一个；不然用现有面板 */
  _quizHold(key, ms, wait, late) {
    if (this._quizHeld !== key) {
      this._quizHeld = key
      clearTimeout(this._quizT)
      this._quizT = setTimeout(() => { this._quizHeld = ''; if (late) this._quizLate = key; else this._quizOld = key; this._quizAgain() }, ms)
    }
    return wait
  },
  _quizSoon(ms) { clearTimeout(this._quizS); this._quizS = setTimeout(() => this._quizAgain(), ms) },
  /** 等的东西到了：同一份再过一遍 */
  _quizAgain() {
    const now = this.data.playKit || {}
    if (this._playDisposed || now.quiz !== 'wait' || !now.kit || !this._quizRaw) return
    this.setData({ playKit: this._quizTake(Object.assign({}, this._quizRaw, { kit: now.kit, readyForBase: now.readyForBase })) }, () => entry.panel(this, req))
  },

  /* ---------- 什么时候打开：自动开的先让玩家把这一站的话读完 ---------- */
  _quizRead(nodeId) { this._quizAuto = Object.assign({}, this._quizAuto, { [str(nodeId)]: { at: Date.now() } }) },
  _quizAsk(nodeId) { if (this._quizAuto) delete this._quizAuto[str(nodeId)] },
  _quizLeft() {
    const a = (this._quizAuto || {})[this._quizNode()]
    if (!a || this.data.isPreview && !this.data.chapterFull) return 0
    if (a.ms == null) a.ms = readMs(ownWords(this.data.chapterParas, this._quizNode(), !!this._seatLate))
    return a.at + a.ms - Date.now()
  },
  /** 点一下屏幕就不等了。true = 这一下用掉了 */
  _quizSkip() {
    if ((this.data.playKit || {}).quiz !== 'wait' || !(this._quizAuto || {})[this._quizNode()]) return false
    if (Date.now() - this._quizAuto[this._quizNode()].at < DEAF_MS) return true
    this._quizAsk(this._quizNode()); clearTimeout(this._quizS); this._quizAgain()
    return true
  },
  /** 这一站开过新题面：再点卡直接开，不弹开始弹窗。开了掷骰的从来不弹 */
  _quizSeen(nodeId) { return !!(this.data.dice || {}).on || !!(this._quizDid || {})[str(nodeId)] },

  /* ---------- 关 ---------- */
  _quizDrop() {
    const q = this._quizNow
    this._quizSeatNow()
    this._quizNow = null
    clearTimeout(this._quizW); clearTimeout(this._quizT); clearTimeout(this._quizS); this._quizHeld = ''
    if (q && q.stop && q.sent && !q.done && !q.shut && this._diceStage) this._diceStage.tell('question-close')
    if (q && q.done && this._quizFly > Date.now()) return   // 成品图还在飞：外壳留到落地，_quizDone 的定时器收
    if (this.data.quiz.show || this.data.quiz.lock || this.data.quiz.veil || this.data.quiz.data) this.setData({ quiz: Object.assign(q && q.folded && !q.stop ? { kept: true } : {}, OFF) })   // 每次给一份新的：后面按路径改 quiz.veil 会改到它身上
  },
  /** 开了掷骰的，正文里没有内嵌玩法那张卡：老面板接手就盖整屏，不然屏上什么都没有 */
  _quizPlain(state) {
    if (!(this.data.dice || {}).on || !this.data.chapterFull || !state.kit || state.show || TYPES.indexOf(state.kit.type) < 0) return state
    this._kitStartFull = this._quizNode()
    return Object.assign({}, state, { show: true, card: false, pop: false })
  },
  /** 总控里那个外壳没起来：换页面根上那一个再试一次，还不行才退回老面板 */
  _quizFall(q) {
    if (!q.stop || this._quizLate === q.key || !this._quizOn()) { this._quizBack(true); return }
    this._quizLate = q.key
    this._quizDrop()
    this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain()
  },
  /** 退回现有面板，接着同一个 kit 做。bad = 新题面在这一局里起不来，后面的站也不再试 */
  _quizBack(bad) {
    const now = this.data.playKit || {}, raw = this._quizRaw
    if (bad) this._quizBad = this._quizRun()
    if (this._quizWaits()) { this._quizPark(); return }
    this._quizDrop()
    if (!now.quiz || !raw) return
    this._quizOld = now.kit && !(now.kit.terminal || now.kit.finished && !passed(now.kit)) ? this._quizKey(now.kit) : ''   // 终局的不记：重试是同一个局号，重开还走新题面
    this.setData({ playKit: this._quizPlain(Object.assign({}, raw, { kit: now.kit, readyForBase: now.readyForBase, quiz: '' })) })
  },
  /** closePlayKit 的前置：收掉新题面。过了的留着不出旧面板，页面马上接着走 */
  _quizShut() {
    if (this._entryPanel && this._entryPanel.up) this._entryReopen = this._entryPanel.nodeId
    entry.hide(this)
    if (!this._quizOn()) return
    if (this._quizNow && this._quizNow.up && !this._quizNow.done && (this._entryPlain || (this.data.dice || {}).on)) this._entryReopen = this._quizNow.nodeId
    this._kitStartFull = ''
    const ready = this.data.playKit.readyForBase
    if (!ready && this.data.chapterFull && this._quizWaits()) { this._quizPark(); return }
    this._quizDrop()
    if (ready) this._quizRest(); else if (!(this.data.dice.on && this.data.chapterFull && this.data.advancedPlay.node)) this.setData({ 'playKit.quiz': '' })   // 开了掷骰的：页面接着就把 kit 收掉，中间不露老面板
  },
  /** 题过了，外壳收掉（按了返回、画不出来）：故事摆成做完的样子，接着等 */
  _quizPark() {
    const q = this._quizNow
    if (q && !q.done && this._quizLay) { q.read = q.read || { text: '' }; this._quizLay(q, true) }   // 外壳还没报「读到回复了」就收的：也要铺，不然站卡一直露着
    this._quizDrop(); this._quizRest()
    this.setData({ 'playKit.show': false })   // 还开着的话整页算被盖住，等的那几秒是空的
  },
  /** 点了继续还没走成。开了掷骰的：题已经过了，老面板不出，停在做完那一屏接着等；上一次没成就自己再走一次 */
  _quizRest(id, ms) {
    const key = id || this._quizKey(this.data.playKit.kit)
    if (this._quizIdle !== key) { this._quizIdle = key; this._quizNot = 0 }
    clearTimeout(this._quizL)
    this._quizL = setTimeout(() => {
      const k = this.data.playKit || {}
      if (this._playDisposed || !k.quiz || !k.kit || this._quizKey(k.kit) !== key) return
      if (!this._quizWaits()) { this._quizIdle = ''; this._quizBack(false); return }
      this._quizRest(key)
      this._quizPush()
    }, ms == null ? LEFT_MS : ms)
  },
  /** 再走一次；服务器还没说能往下走的，再问一次。上一次还在路上就不重发 */
  _quizPush() {
    if (this._advancedReadyIntent) return
    if (this.data.playKit.readyForBase) { this.continueStoryGame(); return }
    const g = this._advancedGameComponent()
    if (this._quizAsks || !g || !g.refreshState) return
    this._quizAsks = true
    Promise.resolve(g.refreshState()).catch(() => false).then((ok) => { this._quizAsks = false; if (ok && !(this.data.playKit || {}).readyForBase) this._quizNot = (this._quizNot || 0) + 1 })
  },
  /** 骰子收起来了，题还开着：换成页面根上那一个 */
  _quizMove() {
    const q = this._quizNow
    if (!q || !q.stop || q.done || !this._quizOn()) return
    q.shut = true
    this._quizDrop()
    this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain()
  },
  _quizFree() { ['_quizW', '_quizT', '_quizS', '_quizL', '_quizF', '_quizG', '_quizB', '_quizN', '_quizK', '_quizV', '_quizO', '_quizD', '_quizP2', '_quizZ'].forEach((k) => { if (this[k]) clearTimeout(this[k]) }); this._quizNow = null; this._quizQuit() },

  /** 掷骰主题的新题面开着：断网、没交上都由它自己说 */
  _quizMine() { return !!(this.data.dice || {}).on && this._quizOn() },
  /** 报了断网就不发，直接告诉题面没交上。true = 接住了 */
  _quizCut() {
    if (!this.data.netOff || !this._quizMine()) return false
    this.setData({ 'playKit.kit.failureSeq': (this.data.playKit.kit.failureSeq || 0) + 1 }); this._quizFail('OFFLINE')
    return true
  },

  /* ---------- 没开掷骰的：玩法过了去到站，站点卡先不出 ---------- */
  /** 到成了就直接回故事。没到成的（没定位、太远、要申诉、断网）再把站点卡放出来，上面有「申诉」「改去」。true = 接住了 */
  _cardLate(node) {
    if ((this.data.dice || {}).on) return false
    this._cardOf = str(node.nodeId)
    this.onSheetGoTap()
    this._cardLook(0)
    return true
  },
  /** 请求在路上、正在重取定位的接着等；没发出去的（弹窗问着、被拦下）放出来 */
  _cardLook(n) {
    clearTimeout(this._quizD)
    const id = this._cardOf
    if (id) this._quizD = setTimeout(() => { if (this._arrivalWriteInFlight || (this._fixing || this._locationRequesting) && n < CARD_TRIES) this._cardLook(n + 1); else this._cardBack(id) }, CARD_MS)
  },
  _cardBack(nodeId) {
    const id = str(nodeId), d = this.data, n = (d.nodes || []).find((x) => str(x.nodeId) === id)
    if (!id || this._cardOf !== id) return
    this._cardOf = ''; clearTimeout(this._quizD)
    if (!this._playDisposed && n && !n.done && !d.sheet.show && str((d.sheet.node || {}).nodeId) === id && !d.advancedPlay.show && !d.themeBackpackOpen) this.setData({ 'sheet.show': true, sheetOut: false })
  },

  /* ---------- 外壳说的 ---------- */
  onQuizAct(e) { this._quizHear(e.detail.type, e.detail.payload || {}) },
  onQuizDone(e) { this._quizHear('done', e.detail || {}) },
  _quizHear() {},
  /** 后补的几下轻震只在开了掷骰的主题里：没开的，走完和句号胀破不震，末世写完那下照旧一下 */
  onQuizFeel(e) { const n = e.detail.name, plain = !(this.data.dice || {}).on; if (this._quizFeel && !(plain && (n === 'end' || n === 'heal'))) this._quizFeel.play(plain && n === 'burn' ? 'snap' : n); if (this._quizSound) this._quizSound.hear(e.detail) },
  /* 下面几个分包到了就换成真的：没开过新题面，也就没有要接的 */
  _quizFail() {},
  _quizPics() {},
  _quizQuit() {},
  _quizTail() { return false },
  /** 完成卡后面接着那一站的回复。这一次进来答的在内存里，退出过的从手机里取；读不到就不显示 */
  _quizParas(nodeId, story, add) {
    if (!(this.data.dice || {}).on) return
    saidParas((this._quizSaid || {})[str(nodeId)] || (this._mineFor && this._mineFor(nodeId) || {}).said, story, this._dice && this._dice.after && this._dice.after(nodeId), add)
  },
  _quizNodes(nodes) { return nodes },
  _quizHud() { return null },
  _quizPin() { return false },
  _quizStay() {},
  _quizCome() { return false },
  _quizLand() {},
  _quizFold() { return false },
  /** 提示阶梯读回来了 */
  _quizLadder(p) { if (p && p.then) p.then(() => { if (this._quizNow) this._quizSync({ hintOn: this._quizHintOn() }) }, () => {}) },
  }
  return m
}

module.exports = { methods, data: { quiz: OFF }, hasQuiz, ownWords, readMs }
