'use strict'
// 新题面打开以后的那一半：量正文、送题、听外壳说话、收尾、提示、作者的回复。接不接、什么时候开、退回去在 pages/play/utils/play-quiz.js。
// 跟 q-shell/contract.js 一起取，到了就混进故事页。_quizNow = { key, kit, type, nodeId, stop, at, hints, sent, up, done, tail, more }
const { current: petNow } = require('../../../utils/pet-choice.js')

const DRAW_MS = 2500     // 打开这么久还没画出来，这一局都用现有面板
const BACK_MS = 600      // 按返回：外壳把进来那一段倒着演完
const FLY_MS = 760       // 外壳飞回故事要 620 毫秒，飞完才好打开同一站的下一道
const PALS = /\blook-palette--(red|yellow|blue|white)\b/
const palOf = (cls) => (PALS.exec(cls || '') || [0, 'default'])[1]
const str = (v) => (v == null ? '' : String(v))

/** 参数是故事页那边的 { passed, lookOf, mineMap } */
function methods({ passed, lookOf, mineMap }) {
  const m = {
  /* ---------- 开、换、关 ---------- */
  _quizOpen(key, kit, stop) {
    const node = this.data.advancedPlay.node || {}, q = this._quizNow = { key, kit, type: kit.type, nodeId: str(node.nodeId), stop, at: Date.now(), hints: [] }
    this._quizDid = Object.assign({}, this._quizDid, { [q.nodeId]: true }); this._quizAsk(q.nodeId)
    const go = (from) => {
      if (this._quizNow !== q || q.sent) return
      q.sent = true; q.at = Date.now()
      const d = Object.assign({ kit: this._quizFeed(q, q.kit), node: q.nodeId, name: str(node.name), stem: str(node.question), hints: [], hintOn: this._quizHintOn(), kept: this._quizKept(q) }, from.length ? { from } : null)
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

  /* ---------- 外壳说的 ---------- */
  _quizHear(type, p) {
    const q = this._quizNow
    if (!q || q.done) return
    if (type === 'kitaction') this.onPlayKitAction({ detail: p })
    else if (type === 'up') this._quizUp(q)
    else if (type === 'fallback') this._quizBack(true)
    else if (type === 'close') { if (q.stop) { q.shut = true; this._quizLanded() } else this._quizBackOut() }
    else if (type === 'keep') this._quizKeep(q, p)
    else if (type === 'hint') this._quizHint()
    else if (type === 'done') this._quizDone(q, p)
  },
  /** 按返回、点左上角、左边缘侧滑、安卓返回键都到这里：题收回故事里，不判错，做过的留着。true = 接住了 */
  _quizBackOut() {
    const q = this._quizNow
    if (!q || q.done || !this._quizOn()) return false
    if (this.data.playKit.readyForBase) return false          // 已经过了：照旧，继续往下讲
    if (q.back) return true
    if (!q.sent) { this._quizLanded(); return true }
    q.back = true
    clearTimeout(this._quizW)
    if (q.stop) { if (this._diceStage) this._diceStage.tell('back') }
    else { this.setData({ 'quiz.data.back': true }) }
    this._quizF = setTimeout(() => { if (this._quizNow === q) this._quizLanded() }, q.stop ? BACK_MS + 400 : BACK_MS)   // 总控演完会说 close；没说也不留在半路
    return true
  },
  /** 退场演完了：正文放出来，停在那一站，不重铺、不自动再开 */
  _quizLanded() {
    clearTimeout(this._quizF)
    this.closePlayKit()
  },
  /** 做到一半的样子由外壳交回来，同一份题再打开时还给它 */
  _quizKeep(q, p) { this._quizHalf = Object.assign({}, this._quizHalf, { [q.key]: p.state }) },
  _quizKept(q) { return (this._quizHalf || {})[q.key] || null },
  _quizDone(q, p) {
    q.done = true
    if (this._quizHalf) delete this._quizHalf[q.key]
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
  }
  return m
}

module.exports = { methods }
