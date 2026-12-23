'use strict'
// 任何主题的一站都走新题面（playrun/components/q-shell）：选择、选图、选字、排序、连线、分类、剧情选择。
// 只换画面：作答仍经 onPlayKitAction，判题和接口不变。新题面起不来就把同一个 kit 还给现有面板。
//   playKit.quiz  'on' 新题面接着 | 'wait' 先不出（取分包、等玩家读完、等骰子那一场演完）| 空 = 现有面板
//   quiz          { show 页面根上那一个开着, veil 故事正文收起, data 给外壳的 }
const { TYPE_OF, pickPlayKit } = require('./playkit-view.js')
const { mineMap } = require('./story-continuous.js')
const { current: petNow } = require('../../../utils/pet-choice.js')

const TYPES = ['qa', 'hangman', 'sort', 'match', 'classify', 'branch']   // 主包先挡一道：别的玩法不取分包
const PACK_MS = 2500     // 分包这么久没到，这一站用现有面板
const DRAW_MS = 2500     // 打开这么久还没画出来，这一局都用现有面板
const LEFT_MS = 4000     // 点了继续、这么久还停在这一站：把现有面板放出来，不留空白
const FLY_MS = 760       // 外壳飞回故事要 620 毫秒，飞完才好打开同一站的下一道
const LOOKS = /\blook--(stardust|paper|survival|cyber)\b/
const PALS = /\blook-palette--(red|yellow|blue|white)\b/
const OFF = { show: false, veil: false, data: null }

const str = (v) => (v == null ? '' : String(v))
const passed = (k) => !!k && (k.type === 'hangman' ? !!k.solved : k.type === 'branch' ? !!k.ended : !!k.passed)
const lookOf = (cls) => (LOOKS.exec(cls || '') || [0, 'stardust'])[1]
const palOf = (cls) => (PALS.exec(cls || '') || [0, 'default'])[1]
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
function ownWords(paras, nodeId) {
  const at = (paras || []).findIndex((p) => (p.kind === 'game' || p.kind === 'kit') && str(p.nodeId) === str(nodeId))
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

const methods = () => ({
  /* ---------- 分包 ---------- */
  _quizBoot(nodes) { if (!this.data.isMock && hasQuiz(nodes)) this._quizFetch() },
  _quizFetch() {
    if (this._quizC || this._quizP) return
    const fail = () => { this._quizP = null; if (this._quizHeld && !this._playDisposed) { this._quizOld = this._quizHeld; this._quizAgain() } }   // 正等着它的那一站马上用现有面板
    try {
      this._quizP = require.async('../../playrun/components/q-shell/contract.js').then((c) => { this._quizC = c; this._quizP = null; this._quizAgain() }, fail)
      require.async('../../playrun/core/haptic.js').then((h) => { this._quizFeel = h }, () => {})
    } catch (e) { fail() }
  },

  /* ---------- 该不该接 ---------- */
  _quizKey(kit) { return [(this.data.advancedPlay.node || {}).nodeId, kit && kit.sessionId].map(str).join('|') },
  _quizRun() { return str((this._routeState || {}).sessionId) || 'one' },
  _quizNode() { return str((this.data.advancedPlay.node || {}).nodeId) },
  _quizOn() { return !!(this.data.playKit || {}).quiz },
  /** playKit 的新状态从这里过一遍：接的话改成整屏、旧面板都不出；不接就原样 */
  _quizTake(state) {
    const kit = state && state.kit, q = this._quizNow
    this._quizRaw = state
    if (!kit) return state
    const key = this._quizKey(kit), on = Object.assign({}, state, { quiz: 'on', show: true, card: false, pop: false })
    if (q && q.key === key && this.data.playKit.quiz === 'on') {
      if (q.done) return on
      const same = kit.type === q.type, shown = same ? kit : finished((this._advancedGameComponent() || { data: {} }).data.state, q) || Object.assign({}, q.kit, { passed: true, solved: true, ended: true })
      q.more = !same && !state.readyForBase   // 全做完时服务端给的又是第一道，不算还有
      this._quizSync({ kit: shown })
      return on
    }
    if (q) this._quizDrop()
    if (TYPES.indexOf(kit.type) < 0 || this._quizOld === key || this._quizBad === this._quizRun()) return state
    if (!passed(kit) && (kit.terminal || kit.finished)) return state
    const wait = Object.assign({}, state, { quiz: 'wait', show: !this.data.chapterFull && state.show, card: false, pop: false })
    // 早就做完、只差继续的：页面马上接着走，不把题再打开一遍
    if (state.readyForBase && passed(kit) && !this.data.isPreview) return this.data.chapterFull ? this._quizHold(key, LEFT_MS, wait) : state
    if (!this._quizC) { this._quizFetch(); return this._quizHold(key, PACK_MS, wait) }
    if (!this._quizC.kindOf(kit, lookOf(this.data.lookClass))) return state
    const left = this._quizLeft(kit)
    if (left > 0) { this._quizSoon(left); return wait }
    const d = this.data.dice, stage = !!(d && d.on && this._dice && this._dice.ready())
    if (stage && d.scene !== 'story' && ['boot', 'read', 'off'].indexOf(d.scene) < 0) return wait   // 骰子那一场演完再开
    const stop = stage && d.scene === 'story' ? this._dice.stopOf(this._quizNode()) : 0
    if (stage && d.scene === 'story' && !stop && this._quizLate !== key) return this._quizHold(key, PACK_MS, wait, 1)   // 这一局还没重读到这一站
    clearTimeout(this._quizT); this._quizHeld = ''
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
    this.setData({ playKit: this._quizTake(Object.assign({}, this._quizRaw, { kit: now.kit, readyForBase: now.readyForBase })) })
  },

  /* ---------- 什么时候打开：自动开的先让玩家把这一站的话读完 ---------- */
  _quizRead(nodeId) { this._quizAuto = Object.assign({}, this._quizAuto, { [str(nodeId)]: { at: Date.now() } }) },
  _quizAsk(nodeId) { if (this._quizAuto) delete this._quizAuto[str(nodeId)] },
  _quizLeft() {
    const a = (this._quizAuto || {})[this._quizNode()]
    if (!a || this.data.isPreview && !this.data.chapterFull) return 0
    if (a.ms == null) a.ms = readMs(ownWords(this.data.chapterParas, this._quizNode()))
    return a.at + a.ms - Date.now()
  },
  /** 点一下屏幕就不等了。true = 这一下用掉了 */
  _quizSkip() {
    if ((this.data.playKit || {}).quiz !== 'wait' || !(this._quizAuto || {})[this._quizNode()]) return false
    this._quizAsk(this._quizNode()); clearTimeout(this._quizS); this._quizAgain()
    return true
  },
  /** 这一站开过新题面：再点卡直接开，不弹开始弹窗 */
  _quizSeen(nodeId) { return !!(this._quizDid || {})[str(nodeId)] },

  /* ---------- 开、换、关 ---------- */
  _quizOpen(key, kit, stop) {
    const node = this.data.advancedPlay.node || {}, q = this._quizNow = { key, kit, type: kit.type, nodeId: str(node.nodeId), stop, at: Date.now(), hints: [] }
    this._quizDid = Object.assign({}, this._quizDid, { [q.nodeId]: true }); this._quizAsk(q.nodeId)
    const go = (from) => {
      if (this._quizNow !== q || q.sent) return
      q.sent = true; q.at = Date.now()
      const d = Object.assign({ kit: this._quizFeed(q, q.kit), node: q.nodeId, name: str(node.name), stem: str(node.question), hints: [], hintOn: this._quizHintOn() }, from.length ? { from } : null)
      if (stop) this._dice.quiz(Object.assign({ stop }, d))
      else this.setData({ quiz: { show: true, veil: false, look: lookOf(this.data.lookClass), pal: palOf(this.data.lookClass), pet: petNow(), data: d } })
      this._quizWatch(q)
    }
    this._quizFrom(go)
  },
  /** 屏幕上正在读的那几段在哪、多大的字。量不到就不给，外壳不演进场 */
  _quizFrom(cb) {
    let told = false
    const end = (list) => { if (!told) { told = true; cb(list) } }
    if (!this.data.chapterFull || typeof this.createSelectorQuery !== 'function') { end([]); return }
    setTimeout(() => end([]), 200)
    const h = (wx.getWindowInfo ? wx.getWindowInfo() : {}).windowHeight || 667, paras = this.data.chapterParas || []
    this.createSelectorQuery().selectAll('.chfull__para').fields({ rect: true, size: true, dataset: true, computedStyle: ['fontSize', 'lineHeight', 'fontWeight', 'color', 'opacity'] }).exec((res) => {
      const rows = (res && res[0]) || []
      end(rows.length !== paras.length ? [] : rows.map((r, i) => ({ r, p: paras[i] }))
        .filter(({ r, p }) => p && p.kind === 'text' && p.text && r && r.height > 0 && r.top < h && r.top + r.height > 0).slice(-6)
        .map(({ r, p }) => { const z = parseFloat(r.fontSize) || 17; return { text: p.text, x: r.left, y: r.top, w: r.width, z, lh: parseFloat(r.lineHeight) || z * 1.8, weight: r.fontWeight || 400, col: r.color || '', a: r.opacity == null ? 1 : Number(r.opacity) } }))
    })
  },
  /** 外壳开始画，故事正文就收起；题真的出来（up）才不再等，到点还没有就退回。总控还不转发 up，那边看题组件在不在 */
  _quizWatch(q) {
    clearTimeout(this._quizW)
    const look = () => {
      if (this._quizNow !== q || q.up || this._playDisposed) return
      const c = q.stop ? this._diceStage && this._diceStage.selectComponent('#q-shell') : this.selectComponent('#qShell')
      if (c && c.data && c.data.on === true) {
        if (!q.veil) { q.veil = true; this.setData({ 'quiz.veil': true }) }
        if (q.stop && c.selectComponent('.qs__kid')) { this._quizUp(q); return }
      }
      if (Date.now() - q.at >= DRAW_MS) { this._quizBack(true); return }
      this._quizW = setTimeout(look, 60)
    }
    look()
  },
  _quizUp(q) { if (!q || q.up) return; q.up = q.veil = true; clearTimeout(this._quizW); this.setData({ 'quiz.veil': true }) },
  /** 页面这边变了的告诉外壳 */
  _quizSync(patch) {
    const q = this._quizNow
    if (!q || q.done) return
    const p = Object.assign({}, patch)
    if (p.kit) { q.kit = p.kit; p.kit = this._quizFeed(q, p.kit) }
    if (!q.sent) return
    if (q.stop) { if (this._diceStage) this._diceStage.tell('question-update', p); if (p.kit) this._diceStopped(); return }
    this.setData(Object.keys(p).reduce((a, k) => { a['quiz.data.' + k] = p[k]; return a }, {}))
  },
  /** 交题没交出去：页面只在 playKit.kit 上加了次数，也要让外壳知道 */
  _quizFail() { const k = (this.data.playKit || {}).kit; if (this._quizNow && k && k.type === this._quizNow.type) this._quizSync({ kit: k }) },
  _quizDrop() {
    const q = this._quizNow
    this._quizNow = null
    clearTimeout(this._quizW); clearTimeout(this._quizT); clearTimeout(this._quizS); this._quizHeld = ''
    if (q && q.stop && q.sent && !q.done && !q.shut && this._diceStage) this._diceStage.tell('question-close')
    if (this.data.quiz.show || this.data.quiz.veil || this.data.quiz.data) this.setData({ quiz: OFF })
  },
  /** 退回现有面板，接着同一个 kit 做。bad = 新题面在这一局里起不来，后面的站也不再试 */
  _quizBack(bad) {
    const now = this.data.playKit || {}, raw = this._quizRaw
    if (bad) this._quizBad = this._quizRun()
    this._quizDrop()
    if (!now.quiz || !raw) return
    this._quizOld = now.kit && !(now.kit.terminal || now.kit.finished && !passed(now.kit)) ? this._quizKey(now.kit) : ''   // 终局的不记：重试是同一个局号，重开还走新题面
    this.setData({ playKit: Object.assign({}, raw, { kit: now.kit, readyForBase: now.readyForBase, quiz: '' }) })
  },
  /** closePlayKit 的前置：收掉新题面。过了的留着不出旧面板，页面马上接着走 */
  _quizShut() {
    if (!this._quizOn()) return
    this._kitStartFull = ''
    const ready = this.data.playKit.readyForBase
    this._quizDrop()
    if (ready) this._quizRest(); else this.setData({ 'playKit.quiz': '' })
  },
  _quizRest() {
    const key = this._quizKey(this.data.playKit.kit)
    clearTimeout(this._quizL)
    this._quizL = setTimeout(() => { const n = this.data.playKit || {}; if (!this._playDisposed && n.quiz && n.kit && this._quizKey(n.kit) === key) this._quizBack(false) }, LEFT_MS)
  },
  /** 骰子收起来了，题还开着：换成页面根上那一个 */
  _quizMove() {
    const q = this._quizNow
    if (!q || !q.stop || q.done || !this._quizOn()) return
    q.shut = true
    this._quizDrop()
    this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain()
  },
  _quizFree() { ['_quizW', '_quizT', '_quizS', '_quizL', '_quizF'].forEach((k) => clearTimeout(this[k])); this._quizNow = null },

  /* ---------- 外壳说的 ---------- */
  onQuizAct(e) { this._quizHear(e.detail.type, e.detail.payload || {}) },
  onQuizDone(e) { this._quizHear('done', e.detail || {}) },
  onQuizFeel(e) { if (this._quizFeel) this._quizFeel.play(e.detail.name) },
  _quizHear(type, p) {
    const q = this._quizNow
    if (!q || q.done) return
    if (type === 'kitaction') this.onPlayKitAction({ detail: p })
    else if (type === 'up') this._quizUp(q)
    else if (type === 'fallback') this._quizBack(true)
    else if (type === 'close') { q.shut = !!q.stop; this.closePlayKit() }
    else if (type === 'hint') this._quizHint()
    else if (type === 'done') this._quizDone(q, p)
  },
  _quizDone(q, p) {
    q.done = true
    clearTimeout(this._quizW)
    const now = this.data.playKit || {}, tail = q.tail || {}, ok = passed(q.kit)
    if (ok) {
      if (p.image) this._noteMine(q.nodeId, Object.assign({}, mineMap(this._runSessionScope())[q.nodeId], { img: p.image }))
      this._quizSaid = Object.assign({}, this._quizSaid, { [q.nodeId]: { lines: [str(p.text), str(tail.text)], images: tail.images || [], remember: tail.remember || str(q.kit.remember) } })
      this._quizLast = { nodeId: q.nodeId, at: Date.now() }
    }
    this.setData({ 'quiz.show': false, 'quiz.veil': false })
    clearTimeout(this._quizF)
    this._quizF = setTimeout(() => {
      if (this._quizNow === q && q.more && this._quizOn()) { this._quizDrop(); this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain() } else if (!this.data.quiz.show && this.data.quiz.data && (!this._quizNow || this._quizNow === q)) this.setData({ 'quiz.data': null })
    }, FLY_MS)
    if (q.more) return
    if (now.readyForBase) { this._quizRest(); this.continueStoryGame() } else this._quizBack(false)   // 没过又不能往下走：现有的终局和重试接着办
  },

  /* ---------- 作者的回复、配图、会记住 ---------- */
  /** 判完那一下的回复：新题面开着就不弹，先收着。true = 收下了 */
  _quizTail(v) {
    const q = this._quizNow, last = this._quizLast
    if (this._quizOn() && q && !q.done) {
      q.tail = { kind: v.kind, text: str(v.text), images: (v.images || []).slice(0, 3), remember: str(v.remember) }
      this._quizSync({ kit: q.kit })
      return true
    }
    if (v.kind !== 'win' || !last || Date.now() - last.at > 8000) return false
    const s = this._quizSaid[last.nodeId]                     // 回执比「继续」还晚：补在那一站后面
    s.lines.push(str(v.text)); s.images = (v.images || []).slice(0, 3); s.remember = str(v.remember) || s.remember
    if (this.data.chapterFull) this.openChapterFull()
    return true
  },
  /** kit 自己没有那句话，用结果反馈里的 */
  _quizFeed(q, kit) {
    const t = q.tail, win = passed(kit), at = kit.type === 'hangman' && !win ? 'wrongFeedback' : 'feedback'
    if (!t || !t.text || (t.kind === 'win') !== win || kit.type === 'branch' || kit[at]) return kit
    return Object.assign({}, kit, { [at]: t.text })
  },
  /** 完成卡后面接着：回复 → 作者的图 → 会记住。已经在这一站手记里的那句不重复 */
  _quizParas(nodeId, story, add) {
    const s = (this._quizSaid || {})[str(nodeId)]
    if (!s) return
    const seen = str(story).split(/\n+/).map((x) => x.trim())
    s.lines.forEach((t) => t.split(/\n+/).forEach((x) => { const l = x.trim(); if (l && seen.indexOf(l) < 0) { seen.push(l); add({ kind: 'text', text: l }) } }))
    s.images.forEach((url) => add({ kind: 'image', text: '', url, altText: '' }))
    if (s.remember && seen.indexOf(s.remember) < 0) add({ kind: 'text', text: s.remember })
  },

  /* ---------- 提示：按现有阶梯看下一条，不弹面板 ---------- */
  _quizHintRow() {
    const h = this.data.helpPanel || {}
    if (!h.enabled || str(h.nodeId) !== this._quizNode()) return null
    return (h.rows || []).find((r) => r.pending || (r.state === 'review' && !r.content) || r.state === 'free' || r.state === 'cost') || null
  },
  _quizHintOn() { return !!this._quizHintRow() },
  /** 阶梯读回来了 */
  _quizLadder(p) { if (p && p.then) p.then(() => this._quizSync({ hintOn: this._quizHintOn() }), () => {}) },
  _quizSay(text) { const q = this._quizNow; if (q && text) { q.hints = q.hints.concat(text); this._quizSync({ hints: q.hints, hintOn: this._quizHintOn() }) } },
  _quizHint() {
    const q = this._quizNow, row = this._quizHintRow()
    if (!q || !row || this.data.helpPanel.busy) return Promise.resolve()
    // 点一下直接给下一条，不标价格（业主 12-23）；扣不扣、扣多少都由服务器办。看答案会让这一站记 0 分，服务器要玩家认过才给：先说一句，再点一下就是认了
    if (row.answer && row.state !== 'review' && !row.pending && q.warned !== row.level) { q.warned = row.level; this._quizSay('再点一下看答案，这一站记 0 分。'); return Promise.resolve() }
    return Promise.resolve(this._helpUse(row, !!row.pending)).then(() => {
      if (this._quizNow !== q) return
      const r = ((this.data.helpPanel || {}).rows || []).find((x) => x.level === row.level) || {}
      if (r.content && r.contentType === 'IMAGE') { wx.previewImage({ urls: [r.content] }); this._quizSync({ hintOn: this._quizHintOn() }) }
      else if (r.content) this._quizSay(r.content)
      else this._quizSay(r.pending ? '网络不好，提示没拿到。再点一下。' : r.error || (this.data.helpPanel || {}).notice)
      if (q.stop) this._diceStopped()
    })
  },
})

module.exports = { methods, data: { quiz: OFF }, hasQuiz, ownWords, readMs }
