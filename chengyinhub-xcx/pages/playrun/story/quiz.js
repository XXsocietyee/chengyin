'use strict'
const { isSkyline } = require('../core/canvas-host.js')
// 新题面打开以后的那一半：量正文、送题、听外壳说话、收尾、提示、作者的回复。接不接、什么时候开、退回去在 pages/play/utils/play-quiz.js。
// 跟 q-shell/contract.js 一起取，到了就混进故事页。_quizNow = { key, kit, type, nodeId, stop, at, hints, sent, up, done, tail, more }
const { current: petNow } = require('../../../utils/pet-choice.js')
const { createStepCheck } = require('../core/step-check.js')
const { edges, pad } = require('./page-edges.js')
const { penX: page } = require('../components/q-story/engine/model.js')
const { kindOf } = require('../components/q-shell/contract.js')
const { trace } = require('../../../utils/quiz-canvas.js')
const viewStall = require('./view-stall.js')
const ahead = require('../components/q-image/engine/ahead.js')

const DRAW_MS = 2500     // 打开这么久还没画出来，本次用现有面板
const BORN_MS = 1000     // 总控里连外壳都没有：不等满，换页面根上那一个。两次加起来不过 3 秒
const TRY_MS = 50, TRIES = 8   // 故事铺好、滚到位要一两拍，量不到就再量
const CALM = 4, LOOKS_MAX = 40   // 新铺的那一行进场时从 .95 放大到 1：连着四次量到一样才算站稳，最多量两秒
const AIM = 520, AIM_DICE = 652   // 这一站最后一行的底停在哪（按 844 高算）。开着掷骰的照网页真停下的地方：正文到这一站就完了，滚到底是 652
const OPEN_MS = 60        // 开着掷骰的，决定开题到量字之间等的，网页 run.js go()
const WATCH_MS = 250      // 落点量稳以后，隔这么久再看一眼
const LEAD_MS = 250, LEADS = 40, LEAD_CALM = 3   // 往下带：每隔这么久量一次，最多几次；连着几次都露全了就收手
const DOT = 12                // 行首小记号的宽，网页 echo.css .ec-m
const FOLD_MS = 900           // 外壳没说收完，最多等这么久
const STEPS = ['match', 'classify', 'sort', 'hangman']   // 服务器一步一判的四种
const ASK_MS = 1200          // 开题前问判到哪了，最多等这么久；没问到这一道整份交
const COME_MS = 1500     // 去到站，这么久还没发出去就算没去成
const NET_MS = 1000, NET_AGAIN = [3000, 6000, 12000]   // 没交上：网刚回来等一秒再交（安卓刚连上那一下常常还不通）；网没说断、就是发不出去的，隔这么久自己再交
const NOT = 5              // 问了这么多次，服务器都明白回了「还不能往下走」：放回没做完，点得动
const FADE_MS = 260, LAND_MS = 640   // 外壳的回复 0.25 秒淡完；写的那句 0.62 秒飞到
const FLY_MS = 760       // 外壳飞回故事要 620 毫秒，飞完才好打开同一站的下一道
const PALS = /\blook-palette--(red|yellow|blue|white)\b/
const palOf = (cls) => (PALS.exec(cls || '') || [0, 'default'])[1]
const str = (v) => (v == null ? '' : String(v))
/** 写下的那句在成品图里从哪一列起 */
const pen = (q, w) => { const s = q && q.read && q.read.said; return s && s[0] && s[0].x || page(w) }

const join = (list) => { let o = ''; for (const t of list.filter(Boolean)) { if ((o + t).length > 30) break; o += (o ? '、' : '') + t } return o || list[0] || '' }
/** 玩家的答案，写在做完那一行（网页 echo.js answer()）：选图题是那张图，别的是字 */
function answerOf(kit, d, word) {
  if (!d) return null
  const arr = (v) => (Array.isArray(v) ? v : []), name = (list, id) => { const x = arr(list).find((y) => str(y.id) === str(id)); return x ? str(x.label) : '' }
  const text = (t) => (t ? { t: t.replace(/[。；]$/, '') } : null)
  if (d.optionId != null) { const o = arr(kit.options).find((x) => str(x.id) === str(d.optionId)); return o && o.img ? { t: '', img: o.img } : o ? text(str(o.t)) : null }
  if (d.pairs) return text(join(d.pairs.map((p) => name(kit.right, p[1]))))
  if (d.placement) { const b = arr(kit.bins)[0]; return b ? text(join(arr(kit.items).filter((x) => str(d.placement[x.id]) === str(b.id)).map((x) => str(x.label)))) : null }
  if (d.order) return text(word || name(kit.items, d.order[d.order.length - 1]))
  if (d.slots) return text(arr(kit.slots).map((s) => d.slots[s.i] || str(s.ch)).join(''))
  return typeof d.input === 'string' ? text(d.input) : null
}

// 同时有多处量字和补拍，退页时一并撤销。
function later(page, fn, ms) {
  if (page._playLeft || page._playDisposed) return
  const timers = page._quizTimers || (page._quizTimers = new Set())
  const id = setTimeout(() => { timers.delete(id); fn() }, ms)
  timers.add(id)
}

// 提示面板挂在页面根上，题壳退场不会带走它。只收当前站的面板，保留提示回执。
function closeHint(page, q) {
  const h = page.data.helpPanel
  if (h?.show && str(h.nodeId) === q.nodeId) page.closeHelpPanel()
}

/** 参数是故事页那边的。opts 选项里的图变成能显示的地址；resume 本机存的这一局；done(view) 这一站的题都过了没有；isStaleFix、stamp 定位读数过没过期、盖上时刻 */
function methods({ untilLeft = (_, fn) => fn, passed, lookOf, mineMap, req, compassView, opts, resume, isStaleFix, stamp, done }) {
  const m = {
  /* ---------- 照片题的图先取好 ---------- */
  /** node 这一站的图；kit 是开了局以后服务器给的那一份，和 q-image 拿的同一个地址。只有开着掷骰的要 */
  _quizPics(node, kit) {
    if (this._playLeft || this._playDisposed) return
    const o = kit ? kit.options : node && !node.done && opts((((node.advancedConfig || {}).qa || {}).enabled && node.advancedConfig.qa.options) || [])
    if (!this.data.dice.on || !Array.isArray(o) || kit && passed(kit)) return
    const urls = o.map((x) => x.img).filter(Boolean)
    if (urls.length > 1) {
      if (!this._picKey) this._picKey = {}
      ahead.want(urls, this._picKey)
    }
  },
  /** 这一站答完了：下一站要是照片题，趁读回复先取 */
  _quizPicsNext(id) { const L = this.data.nodes || [], at = L.findIndex((n) => str(n.nodeId) === id); this._quizPics(L.slice(at + 1).find((n) => !n.done)) },
  _quizQuit() { this._stopViewCheck?.(); ahead.stop(this._picKey) },
  /* ---------- 开、换、关 ---------- */
  _quizOpen(key, kit, stop) {
    const node = this.data.advancedPlay.node || {}, q = this._quizNow = { key, kit, type: kit.type, nodeId: str(node.nodeId), stop, at: Date.now(), hints: [], top: this._storyTop }
    // 颂歌的分支整屏盖住站卡，正文已挡触摸。WebView 锁滚动或重铺长章都会丢读点。
    q.keepCard = this.data.carol && !this.data.sky && kit.type === 'branch'
    this._quizDid = Object.assign({}, this._quizDid, { [q.nodeId]: true }); this._quizAsk(q.nodeId)
    if (this._quizLaid && this._quizLaid.id === q.nodeId) this._quizLaid = null
    const go = (from) => {
      if (this._quizNow !== q || q.sent) return
      // 滚过了本站正文，没有飞字过场挡住确认键。等原文淡完再挂题。
      if (stop && !from.length && this._quizOrigin?.pinned && !this.data.reducedMotion && !q.veil) {
        this._quizVeil(q)
        later(this, () => go(from), 300)
        return
      }
      q.sent = true; q.at = Date.now(); q.ink = !from.length
      const d = Object.assign({ kit: this._quizFeed(q, q.kit), node: q.nodeId, name: str(node.name), stem: str(node.question), hints: [], hintOn: this._quizHintOn(), hintLeft: !!this._quizHintRow(), dice: /\blook-dice\b/.test(this.data.lookClass || ''), petOff: !this.data.modern && !(this.data.dice || {}).on }, from.length ? { from } : null)
      if (!this.data.carol && !this.data.isPreview && !this.data.isMock && resume && resume.questionKey) {
        d.draftKey = resume.questionKey(this._runSessionScope())
      }
      if (stop && this.data.reducedMotion) this._quizVeil(q)
      if (stop) this._dice.quiz(Object.assign({ stop }, d))
      else this.setData({ quizBoard: this.data.quizBoard || kindOf(d.kit, lookOf(this.data.lookClass)) === 'choice', quiz: { show: true, veil: false, lock: !q.keepCard, lo: 1, hi: 0, ms: this.data.reducedMotion ? 0 : 300, look: lookOf(this.data.lookClass), pal: palOf(this.data.lookClass), pet: petNow(), run: q.run || null, data: d } })
      this._quizWatch(q)
    }
    if (q.keepCard) return this._quizFrom(go)
    this._quizAim(false, (moved) => { if (this._quizNow === q) later(this, () => this._quizAsked(q, () => this._quizFrom(go)), moved ? 60 : (this.data.dice || {}).on ? OPEN_MS : 0) })
  },
  /* ---------- 不掷骰的主题：连线、分类、排序、选字一步一判（掷骰的由总控交） ---------- */
  /** 开题前问一次判到哪了，重进照它摆回来。老后端没有这个接口、没问到：run 是空的，外壳整份交 */
  _quizAsked(q, cb) {
    if (q.stop || STEPS.indexOf(q.type) < 0 || this.data.isPreview) { cb(); return }
    let told = false
    const end = (run) => { if (told) return; told = true; if (this._quizNow !== q) return; q.run = run; cb() }
    q.steps = createStepCheck({ send: (url, method, data) => req(url, method, data, undefined, true), topicId: this.data.topicId, activityId: this.data.activityId || undefined, nodeId: q.nodeId })
    later(this, () => end(null), ASK_MS)
    q.steps.read().then((r) => end(r.run && !r.run.enabled ? r.run : null), () => end(null))
  },
  _quizStep(q, payload) {
    if (!q.steps) return
    q.steps.check(payload).then((r) => {
      if (this._quizNow !== q || q.done || this._playDisposed) return
      const j = r.judge
      if (r.ok) { q.moved = true; q.slip = q.slip || !!j && j.result === 'wrong'; this.setData({ 'quiz.run': r.run }) }
      else { q.lost = (q.lost || 0) + 1; this._quizSync({ checkFail: q.lost, checkErr: r.why === 'slow' ? {} : r.res || {} }) }
      if (r.why === 'ended' || r.ok && j && j.left === 0) this._quizFresh(q)
    })
  },
  /** 每判一步这一局的版本号都涨，交整份以前先读一次，不然撞 409 */
  _quizFresh(q) {
    const g = this._advancedGameComponent()
    q.moved = false
    return g && g.refreshState ? g.refreshState() : Promise.resolve()
  },
  /** 这一站自己的话是第几段到第几段：站卡前面同一块的那几段 */
  _quizOwn() {
    const ps = this.data.chapterParas || [], at = ps.findIndex((p) => (p.kind === 'game' || p.kind === 'kit') && str(p.nodeId) === this._quizNode())
    let hi = (at < 0 && this._seatLate ? ps.length : at) - 1
    while (hi >= 0 && hi > at - 4 && ps[hi].kind !== 'text') hi -= 1
    if (hi < 0 || ps[hi].kind !== 'text') return null
    let lo = hi
    while (lo > 0 && hi - lo < 5 && ps[lo - 1].kind === 'text' && ps[lo - 1].blk === ps[hi].blk) lo -= 1
    return { lo, hi }
  },
  /** 滚动区和几个节点一起量。cb(滚动区, [矩形…])，量不到给 null */
  _quizRects(sels, cb) {
    let told = false
    const end = (box, list) => { if (!told) { told = true; cb(box, list) } }
    later(this, () => end(null, []), 200)
    const q = this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, rect: true, scrollOffset: true })
    sels.forEach((s) => q.select(s).boundingClientRect())
    q.exec(untilLeft(this, (r) => end((r && r[0]) || null, (r || []).slice(1))))
  },
  /** 这一站最后一行的底边放到屏高的 AIM/844，网页 run.js at()。cb(滚没滚)。开着掷骰的只往下走：已经在那条线上面的就地开，不然倒回去，上一章会翻出来半秒（12-24 真机） */
  _quizAim(soft, cb) {
    const own = this.data.chapterFull && typeof this.createSelectorQuery === 'function' && this._quizOwn(), end = (moved) => { if (cb) cb(moved) }
    // 正式开题时锁住列表，和正文范围同一拍送出。提前对齐时不锁。
    const dice = this.data.dice || {}, prev = dice.own, patch = soft ? {} : { 'quiz.lock': true }
    if (own && dice.on && (!prev || prev[0] !== own.lo || prev[1] !== own.hi)) patch['dice.own'] = [own.lo, own.hi]
    if (Object.keys(patch).length) this.setData(patch)
    if (!own) { end(false); return }
    // 保持原站卡读点。入场的字由 _quizFrom 单独量。
    if (dice.on && (this.data.sky || this._quizOrigin?.pinned)) { end(false); return }
    const h = (wx.getWindowInfo ? wx.getWindowInfo() : {}).windowHeight || 667
    this._quizRects(['#chapter-block-' + this.data.chapterParas[own.hi].i], (box, [r]) => {
      const node = box && box.node
      if (!node || typeof node.scrollTo !== 'function' || !r || !(r.height > 0)) { end(false); return }
      const to = Math.max(this.data.dice.on ? box.scrollTop : 0, Math.round(box.scrollTop + r.bottom - h * (this.data.dice.on ? AIM_DICE : AIM) / 844)), far = Math.abs(to - box.scrollTop) > 1
      // 列表在量完后可能已卸载。停止惯性滚动失败也要继续开题，否则还没装上绘制超时就锁住了正文。
      try {
        if (far || !soft) {
          this._p346?.('aim', far ? to : box.scrollTop, +!!soft)
          node.scrollTo({ top: far ? to : box.scrollTop, animated: !!soft && !this.data.reducedMotion })
        }
      } catch (_) { end(false); return }
      if (!soft && this._quizNow) this._quizNow.top = far ? to : box.scrollTop
      end(far)
    })
  },
  /** 屏幕上正在读的那几段在哪、多大的字。量不到就不给，外壳不演进场。
   纸本的正文是手写体：装好的字体名（dice.kai）跟着一起给，过场就用正文那一种字 */
  _quizFrom(cb) {
    let told = false
    const end = (list) => { if (!told) { told = true; cb(list) } }
    if (!this.data.chapterFull || typeof this.createSelectorQuery !== 'function') { end([]); return }
    later(this, () => end([]), 200)
    const h = (wx.getWindowInfo ? wx.getWindowInfo() : {}).windowHeight || 667, paras = this.data.chapterParas || [], own = this._quizOwn(), q = this._quizNow, kai = /\bstory-font--hand\b/.test(this.data.lookClass) && (this.data.dice || {}).kai
    if (!own) { end([]); return }
    this.createSelectorQuery().selectAll('.chfull__para').fields({ rect: true, size: true, dataset: true, computedStyle: ['fontSize', 'lineHeight', 'fontWeight', 'fontFamily', 'color', 'opacity', 'letterSpacing'] }).exec(untilLeft(this, (res) => {
      const rows = (res && res[0]) || []
      if (q && rows.length === paras.length) Object.assign(q, own)
      end(rows.length !== paras.length ? [] : rows.map((r, i) => ({ r, p: paras[i], i }))
        .filter(({ r, p, i }) => i >= own.lo && i <= own.hi && p && p.kind === 'text' && p.text && r && r.height > 0 && r.top < h && r.top + r.height > 0)
        .map(({ r, p }) => { const z = parseFloat(r.fontSize) || 17; return { text: p.text, x: r.left, y: r.top, w: r.width, z, lh: parseFloat(r.lineHeight) || z * 1.8, ls: parseFloat(r.letterSpacing) || 0, weight: r.fontWeight || 400, ...(kai || r.fontFamily ? { f: `${r.fontWeight || 400} ${z}px ${kai || r.fontFamily}` } : null), col: r.color || '', a: r.opacity == null ? 1 : Number(r.opacity) } }))
    }))
  },
  /** 外壳开始画，故事正文就收起；题真的出来（up）才不再等，到点还没有就退回。总控还不转发 up，那边看题组件在不在 */
  _quizWatch(q) {
    viewStall.check(this, q, resume)
    clearTimeout(this._quizW)
    const look = () => {
      if (this._quizNow !== q || q.up || q.fold || this._playDisposed) return
      const c = q.stop ? this._diceStage && this._diceStage.selectComponent('#q-shell') : this.selectComponent('#qShell')
      if (c && c.data && c.data.on === true) {
        if (!q.veil && (q.ink || Date.now() - q.at > 600)) this._quizVeil(q)
        if (q.stop && c.selectComponent('.qs__kid')) { this._quizUp(q); return }
      }
      if (!c && q.stop && Date.now() - q.at >= BORN_MS) { trace('no-shell', q.type); this._quizFall(q); return }
      if (Date.now() - q.at >= DRAW_MS - (this._quizLate === q.key ? BORN_MS / 2 : 0)) { trace(c?.data?.on ? 'piece-timeout' : 'shell-timeout', q.type); this._quizBack(); return }
      this._quizW = setTimeout(look, 60)
    }
    look()
  },
  /** 外壳把会动的字画出来了：正文里那几行同一拍收掉，其余 0.3 秒淡出 */
  _quizVeil(q) { if (q.veil) return; q.veil = true; this.setData(Object.assign({ 'quiz.veil': true, 'quiz.ms': this.data.reducedMotion ? 0 : 300 }, q.lo == null ? null : { 'quiz.lo': q.lo, 'quiz.hi': q.hi })); if (this._seatLate) later(this, () => { if (this._quizNow === q && !q.fold) this._quizSeatNow() }, 340) },
  _quizUp(q) { if (!q || q.up || q.fold) return; q.up = true; clearTimeout(this._quizW); this._quizVeil(q); if (this.data.dice.on) this._quizNet(q) },
  /** 没交上的那一份，网好了自己原样再交，走的就是「再交一次」那颗按钮。每秒看一眼：切后台回来、网断断续续都在这一处。
   只交服务器认同一次的：逐项判靠 seq，整份交靠幂等键（q.same，_quizFail 里认）。还在路上、还在核对的不催 */
  _quizNet(q) {
    clearTimeout(this._quizK)
    if (this._quizNow !== q || q.done || this._playDisposed) return
    const c = q.stop ? this._diceStage && this._diceStage.selectComponent('#q-shell') : this.selectComponent('#qShell'), g = (this._advancedGameComponent() || {}).data || {}
    const off = !!(c && c.data.st && c.data.st.off), sure = q.via !== 'kit' || q.same && !g.acting && !g.readingBack && (!g.unknown || g.originalRetryable), now = Date.now()
    if (q.wait && now >= q.wait && !this.data.netOff) { q.wait = 0; q.went = false; this._quizSend(q) }
    if (this.data.netOff) { q.cut = true; q.offAt = 0; q.tries = 0 }
    else if (!off || !sure) q.offAt = 0
    else if (!q.offAt) q.offAt = now
    if (off && q.offAt && now - q.offAt >= (q.cut ? NET_MS : NET_AGAIN[Math.min(q.tries || 0, NET_AGAIN.length - 1)]) - 20) { q.tries = (q.tries || 0) + 1; q.offAt = 0; q.cut = false; c.onRetry() }
    this._quizK = setTimeout(() => this._quizNet(q), NET_MS)
  },
  /** 页面这边变了的告诉外壳 */
  _quizSync(patch) {
    const q = this._quizNow
    if (!q || q.done) return
    const p = Object.assign({}, patch)
    if ('hintOn' in p) p.hintLeft = !!this._quizHintRow()
    const right = isSkyline(this) && q.sent && p.kit && !passed(q.kit) && passed(p.kit)
    if (p.kit) { q.kit = p.kit; p.kit = this._quizFeed(q, p.kit); this._quizLay(q); this._quizSend(q) }
    if (!q.sent) return
    if (q.stop) { if (this._diceStage) this._diceStage.tell('question-update', p); if (p.kit) this._diceStopped() }
    else this.setData(Object.keys(p).reduce((a, k) => { a['quiz.data.' + k] = p[k]; return a }, {}))
    if (right) viewStall.check(this, q, resume)
  },
  /** 交题没交出去：页面只在 playKit.kit 上加了次数，也要让外壳知道。
   same：断网根本没发，或者 advanced-game 手里还是原来那一份（同一个编号，服务器只算一次），外壳才自己再发一回；别的认不准，等玩家点。
   true = 开着掷骰，外壳自己给「再交一次」，页面不再弹那句话 */
  _quizFail(why) {
    const q = this._quizNow, k = (this.data.playKit || {}).kit, g = this._advancedGameComponent && this._advancedGameComponent()
    if (!q || !k || k.type !== q.type) return false
    q.same = why === 'OFFLINE' || why === 'LOCK_RELEASED' || !!(g && g.data.originalRetryable)   // 编号由局号、版本、动作、答案算出来（play-action-key.js），锁到期以后再交还是同一个
    this._quizSync({ kit: k, same: q.same ? k.failureSeq : null })
    return !!this.data.dice.on && !q.done
  },

  /* ---------- 外壳说的 ---------- */
  _quizHear(type, p) {
    const q = this._quizNow
    if (!q || q.done) return
    if (type === 'kitaction' || type === 'check') { q.via = type === 'check' ? type : 'kit'; q.same = false }
    if (type === 'kitaction') { q.mine = answerOf(q.kit, p.detail, this._quizWord(q)) || q.mine; if (q.moved) this._quizFresh(q).then(() => { if (this._quizNow === q) this.onPlayKitAction({ detail: p }) }); else this.onPlayKitAction({ detail: p }) }
    else if (type === 'check') this._quizStep(q, p.payload)
    else if (type === 'gone') this._quizFolded(q)
    else if (type === 'ink' && !q.fold) { q.ink = true; this._quizVeil(q) }
    else if (type === 'read') { this._quizPicsNext(q.nodeId); q.read = p; if (this._quizWrote(q)) this._dice.act('written', { stop: q.stop, said: this._quizInk(q) }); this._quizLay(q) }
    else if (type === 'up') this._quizUp(q)
    else if (type === 'fallback') { if (p && p.stop) this._quizFall(q); else this._quizBack() }   // 带站号的是总控说的：外壳没起来或坏了；不带的是题自己画不出，换一个壳也一样
    else if (type === 'close') { if (this._landGo) this._landGo(); q.shut = !!q.stop; if (q.fold) return this._quizFolded(q); if (q.stop) q.folded = true; this.closePlayKit() }
    else if (type === 'hint') this._quizHint()
    else if (type === 'done') this._quizDone(q, p)
  },
  _quizWord(q) { const run = q.stop ? this._diceStage && this._diceStage.data.run : this.data.quiz.run; return q.kit.type === 'sort' && this._quizC ? this._quizC.wordOf({ run, stop: q.stop, node: q.nodeId }) : '' },

  /* ---------- 按返回：进来的倒放。题收回成那几行字，位置不动，整章不重铺 ---------- */
  /** true = 正在往回收，收完再真的关。seen：总控已经在收了 */
  _quizFold(seen) {
    const q = this._quizNow
    if (!q || !q.sent || q.done || q.folded || passed(q.kit) || !this._quizOn() || !this.data.chapterFull) return false
    if (q.fold) return true
    q.fold = true
    closeHint(this, q)
    clearTimeout(this._quizW)
    if (q.stop && !seen) this._diceStage && this._diceStage.tell('question-back')
    const from = this._quizOrigin
    const keep = q.veil && from?.pinned && from.id === q.nodeId && this.data.chapter?.id === from.chapter
    if (keep) {
      // 在原本的退场时间里归位。揭幕后不再追着站卡写滚动位置。
      this._quizOrigin = null
      this._storyTop = from.top
      q.placing = true
      this._quizStay(from.top, from, q)
    } else this.setData({ 'quiz.show': false, 'quiz.fold': true })
    viewStall.check(this, q, resume)
    if (!keep && q.veil) this._quizB = setTimeout(() => { if (this._quizNow === q) this.setData({ 'quiz.veil': false }) }, this.data.reducedMotion ? 0 : 300)   // 别的段落先淡回来，会动的那几行还空着
    this._quizW = setTimeout(() => this._quizFolded(q), FOLD_MS)
    return true
  },
  _quizFolded(q) {
    if (this._quizNow !== q || !q.fold || q.folded) return
    if (q.placing) { q.gone = true; return }
    q.folded = true
    this.closePlayKit()
  },
  _quizDone(q, p) {
    if (this.data.dice.on && !q.laid && passed(q.kit)) { q.read = q.read || { text: p.text }; this._quizLay(q, true) }   // 「继续」点得比回执快，做完的样子还没铺：现在铺，不然这一站没有自己的一行
    q.done = true
    closeHint(this, q)
    if (this._quizLaid && this._quizLaid.id === q.nodeId) { clearTimeout(this._quizG); this._quizG = setTimeout(() => this._quizUnlay(q.nodeId), 20000) }   // 读回复用掉的不算：不然等服务器的时候正好到点，做完的样子全退回去一下
    const landed = Date.now(); this._quizLed = null           // 落稳了才有，见 _quizLead
    this._quizFly = landed + FLY_MS                       // 落地以前，下一站的题来了也先等着（play-quiz.js）
    clearTimeout(this._quizW)
    const now = this.data.playKit || {}
    if (passed(q.kit)) {
      this._quizKeep(q, p.text)
      if (p.kind === 'spell' && this._keepSpellReview) this._keepSpellReview(q, p)
      this._quizLast = { nodeId: q.nodeId, at: Date.now() }
    }
    const [lo, hi, ms] = this._quizTwice(q, p.text)
    clearTimeout(this._quizZ)
    if (hi >= lo) this._quizZ = setTimeout(() => this.setData({ 'quiz.lo': 1, 'quiz.hi': 0 }), ms)
    this.setData({ 'quiz.show': false, 'quiz.veil': false, 'quiz.lock': false, 'quiz.lo': lo, 'quiz.hi': hi, 'quiz.ms': 0, ...(this.data.dice.on && passed(q.kit) && !q.more ? { 'playKit.show': false } : null) }, () => { const l = this._quizLaid; if (l && l.id === q.nodeId && l.top == null) this._quizMark(l, TRIES) })   // 故事一下子就在底下，不淡入。show 还开着的话整页算被盖住（is-covered），等服务器那几秒是空的
    if (this._landGo) this._landGo()
    viewStall.check(this, q, resume)
    this._quizUnder(q, landed)
    clearTimeout(this._quizF)
    this._quizF = setTimeout(() => {
      if (this._quizNow === q && q.more && this._quizOn()) { this._quizDrop(); this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain() } else if (!this.data.quiz.show && this.data.quiz.data && (!this._quizNow || this._quizNow === q)) this.setData({ 'quiz.data': null })
      if (!q.more && passed(q.kit) && this.data.dice.on) { this._quizLed = { id: q.nodeId, at: landed }; this._quizLead() }
    }, FLY_MS)
    if (q.more) return
    const go = () => { if (now.readyForBase || this.data.dice.on && passed(q.kit)) { this._quizRest(); this.continueStoryGame(true) } else this._quizBack() }   // 没过又不能往下走：现有的终局和重试接着办
    if (this._quizShow(q)) this._afterR5Verdict = go; else go()
  },

  /** 刚点「继续」，题里那句回复还在淡、写的那句还在飞：故事里同一句先空着，它走完再露，不许同时两份。→ [第几段, 到第几段, 多久] */
  _quizTwice(q, text) {
    const L = this.data.chapterParas || [], at = L.findIndex((x) => x.kind === 'stopdone' && str(x.nodeId) === q.nodeId), bare = (t) => str(t).replace(/\u2060/g, '').trim(), said = str(text).split('\n').map(bare), ink = this._quizWrote(q)
    if (at < 0 || !this.data.dice.on || !passed(q.kit) || this.data.reducedMotion) return [1, 0, 0]
    let hi = at
    while (L[hi + 1] && L[hi + 1].kind === 'text' && said.indexOf(bare(L[hi + 1].text)) >= 0) hi += 1
    return [ink ? at : at + 1, hi, ink ? LAND_MS : FADE_MS]
  },
  /** 剧情选择留在故事里的是写过的那一句，整宽（网页 echo.js settle 的 ec-said）；只有开着掷骰的局有 */
  _quizWrote(q) { return !!(q.stop && q.kit.type === 'branch' && q.read && (q.read.said || []).length) },

  /** 最后写的那句后面接结局的标题和正文：题组件没带就从题里取，不等服务器，不然落地时下面会顶一下 */
  _quizInk(q) {
    const said = q.read.said, last = said[said.length - 1], body = [q.kit.title, q.kit.body].map(str).join('\n').split('\n').map((t) => t.trim()).filter(Boolean)
    return (last.after || []).length || !body.length ? said : said.slice(0, -1).concat(Object.assign({}, last, { after: body }))
  },

  /* ---------- 弹回去：玩家读回复的时候，故事已经在底下摆成做完的样子 ---------- */
  _quizKeep(q, text) {
    const tail = q.tail || {}, cls = this.data.lookClass, was = mineMap(this._runSessionScope())[q.nodeId] || {}, hurt = q.slip || q.kit.attempts || q.hints.length
    const said = { lines: [str(text), str(tail.text)], images: tail.images || [], remember: tail.remember || str(q.kit.remember) }
    this._quizSaid = Object.assign({}, this._quizSaid, { [q.nodeId]: said })
    if (this.data.dice.on) this._noteMine(q.nodeId, Object.assign({}, was, q.mine, { echo: { look: lookOf(cls), pal: palOf(cls), misses: hurt ? null : 0, clean: !hurt || null }, said }))
  },
  /** 外壳开始读回复、这一站也真的过了：故事先摆成做完的样子，滚到位，量出小记号在哪，告诉外壳 */
  _quizLay(q, now1) {
    const r = q.read, at = r && r.at, now = this.data.playKit || {}
    if (!r || q.laid || q.done || q.more || !passed(q.kit) || !this.data.chapterFull || this.data.isPreview) return
    if (!now1 && !now.readyForBase && !(this._quizRaw && this._quizRaw.readyForBase)) return
    q.laid = true
    this._quizKeep(q, r.text)
    this._quizLaid = { id: q.nodeId, ink: this._quizWrote(q), ch: str((this.data.chapter || {}).id), keep: q.top }
    if (this._landHold) this._landHold(q.nodeId)
    if (this._dice) this._dice.paint()   // 顶上的进度、距离先换好：「继续」点得快，题这一刻就开始淡
    clearTimeout(this._quizG)
    this._quizG = setTimeout(() => this._quizUnlay(q.nodeId), 20000)
    if (this.data.dice.on) this.setData({ 'quiz.land': q.nodeId })   // 服务器还没回来，「去下一站」指着的还是这一站，点了会把老卡叫出来：下一站铺出来以前先不出
    this.openChapterFull(); this._quizSpot(q, TRIES)
  },
  /** 一直没过得去（没连上、不在附近）：那一站放回没做完的样子 */
  _quizUnlay(id) {
    if (this._landGo) this._landGo()
    const now = this._quizNow
    const wait = this._quizCame === id || this._quizNode() === id && this._quizWaits() && !(this._quizNot >= NOT)   // 请求还在路上：不算没过去
    if (wait || now && !now.done && now.nodeId === id) { this._quizG = setTimeout(() => this._quizUnlay(id), 20000); return }   // 还在读回复，没点继续：不算
    if (this.data.quiz.land === id) this.setData({ 'quiz.land': '' })
    const l = this._quizLaid, n = (this.data.nodes || []).find((x) => str(x.nodeId) === id)
    if (!l || l.id !== id || n && n.done) return
    this._quizLaid = null
    if (this._dice) this._dice.paint()
    if (!this._playDisposed && this.data.chapterFull && !this._quizNow) this.openChapterFull()
  },
  /** 没开掷骰的主题，做完那张卡照旧：回复已经在题里读过，剩下的图和「会记住」还用原来那一屏。true = 摆出来了，关掉再往下走 */
  _quizShow(q) {
    const t = q.tail
    if (this.data.dice.on || !passed(q.kit) || !t || t.kind !== 'win' || !t.images.length && !t.remember) return false
    this.setData({ r5Verdict: { show: true, kind: 'win', text: '', images: t.images, remember: t.remember, cta: str(t.cta) } })
    return true
  },
  /** 落点：行首那颗小记号的正中，成品图缩到 12 宽，两边中心对中心。这一行放到离顶 276/844（网页卡顶 156，里面空 120）。没开掷骰的主题没有小记号，收进完成卡上那个勾，缩到勾那么宽 */
  _quizHome(cb) {
    const l = this._quizLaid, h = (wx.getWindowInfo ? wx.getWindowInfo() : {}).windowHeight || 667, c = l && this.selectComponent('#echo-' + l.id)
    const end = (r) => this._quizRects([], (box) => cb(box, r, h * 276 / 844))
    if (l && !this.data.dice.on) { this._quizTick(l.id, end); return }
    if (!c || !c.spot) { this._quizRects([], (box) => cb(box, null, h * 276 / 844)); return }   // 列表里不在屏上的行没有组件，量不到
    if (l.ink) { c.where().then(untilLeft(this, (r) => { const w = (wx.getWindowInfo ? wx.getWindowInfo() : {}).windowWidth || 375; end(r && { left: 0, top: r.top, width: w, height: 0, drawn: r.drawn, fly: { x: r.x - pen(this._quizNow, w), y: r.y - 12, w, whole: true } }) })); return }   // 成品图整屏宽，字从写的时候那一列起（短选项往中间挪过）、上面空 12
    c.spot(untilLeft(this, end))
  },
  /** 那一站完成卡上的勾在哪 */
  _quizTick(id, cb) {
    this.createSelectorQuery().selectAll('.nxd').fields({ rect: true, size: true, dataset: true }).selectAll('.nxd__ok').boundingClientRect().exec(untilLeft(this, (res) => {
      const card = ((res && res[0]) || []).find((r) => r && r.dataset && str(r.dataset.nodeid) === id)
      cb(card && ((res && res[1]) || []).find((r) => r && r.width > 0 && r.top >= card.top && r.top < card.top + card.height) || null)
    }))
  },
  _quizSpot(q, left) {
    if (this._quizNow !== q || q.done || !this._quizLaid) return
    this._quizHome((box, r, want) => {
      if (this._quizNow !== q || q.done || !this._quizLaid) return
      const again = () => { if (left > 0) later(this, () => this._quizSpot(q, left - 1), TRY_MS) }
      if (!box || !box.node || !r) { if (box) this._quizLost(box, q.top); again(); return }
      const to = Math.max(0, Math.round(box.scrollTop + r.top - want)), far = Math.abs(to - box.scrollTop) > 1
      if (far && (q.went !== to || Math.abs(box.scrollTop - q.sat) > 1) && left > 0) { q.went = to; q.sat = box.scrollTop; this._storyTo(box.node, { top: to, animated: false }); again(); return }
      Object.assign(this._quizLaid, { top: r.top, scroll: box.scrollTop })
      const at = q.read.at, x = r.fly ? r.fly.x : r.left + r.width / 2, y = r.fly ? r.fly.y : r.top + r.height / 2, was = q.spot, off = was ? Math.max(Math.abs(x - was.x), Math.abs(y - was.y)) : 9
      if (at && at.w > 0 && off > 0.1) { q.spot = { x, y }; const w = this.data.dice.on ? DOT : r.width; this._quizSync({ home: r.fly || { x: x - w / 2, y: y - w * at.h / at.w / 2, w } }) }
      q.calm = off > 0.1 || r.fly && !r.drawn ? 1 : q.calm + 1; q.looks = (q.looks || 0) + 1
      q.sat = box.scrollTop
      if (q.calm < CALM && q.looks < LOOKS_MAX) later(this, () => this._quizSpot(q, left), TRY_MS)
      else if (this.data.dice.on) { clearTimeout(this._quizV); this._quizV = setTimeout(() => this._quizSpot(q, TRIES), WATCH_MS) }   // 量稳了也接着看：读回复的时候整章又铺一遍、滚走了，要重新对上
    })
  },
  /** 章正往下落：告诉外壳的落点不会再变，这时故事要是挪了，就把故事挪回来，让这一站自己那一行正好在章底下。手指碰过就不挪 */
  _quizUnder(q, from) {
    const spot = q.spot
    if (!spot || !this._quizLaid || !this.data.dice.on) return
    const look = () => {
      if (this._playDisposed || Date.now() >= this._quizFly || !this._quizLaid || this._quizLaid.id !== q.nodeId || this._dice && this._dice.touched() > from) return
      this._quizHome((box, r) => {
        if (Date.now() >= this._quizFly + TRY_MS) return
        if (box && box.node && r) {
          const by = (r.fly ? r.fly.y : r.top + r.height / 2) - spot.y
          if (Math.abs(by) > 1) this._storyTo(box.node, { top: Math.max(0, Math.round(box.scrollTop + by)), animated: false })
        }
        later(this, look, TRY_MS)
      })
    }
    look()
  },
  /** 服务器回来、整章又铺了一遍：玩家没动过就还停在原来那个位置。true = 这一站归这里管，不再往下带 */
  _quizPin() {
    const l = this._quizLaid, led = this.data.dice.on && this._quizLed
    if (led && (!l || l.id !== led.id) && this._dice && this._dice.touched() <= led.at) { this._quizLead(); return true }
    if (!l) return false
    if (this.data.dice.on && l.ch !== str((this.data.chapter || {}).id)) return false
    if (l.top == null && this.data.dice.on) { this._quizLater(l); return true }
    if (l.top != null) this._quizHome((box, r) => {
      if (!box || !box.node || this._quizNow && !this._quizNow.done || this._quizLaid !== l) return
      if (this._quizLost(box, l.scroll)) { this._quizLater(l); return }
      if (!r || Math.abs(box.scrollTop - l.scroll) > 2) return
      if (Math.abs(r.top - l.top) > 1) { l.scroll = Math.round(box.scrollTop + r.top - l.top); this._storyTo(box.node, { top: l.scroll, animated: false }) }
    })
    this._quizLead()
    return true
  },

  /* ---------- 落稳以后：正文自己往下带，接下来该点的那一样整个露出来 ---------- */
  /** 接下来该点的是哪一样：{ sel, in: 装它的组件 }。都没有是 null */
  _quizAhead() {
    const d = this.data, x = d.dice, L = d.chapterParas || [], from = L.findIndex((p) => p.kind === 'stopdone' && str(p.nodeId) === this._quizLed.id), last = L[L.length - 1]
    if (from < 0 || !d.chapterFull) return null
    if (x.mid && x.mid.at >= from && x.mid.d.state !== 'done') return { in: ['#diceMid'], sel: '.sd' }
    if (x.side && x.side.at >= from && x.side.d.state !== 'done') return { in: ['#diceSide'], sel: '.sd__go' }
    if (last.nodeId != null && ['game', 'kit', 'journeyCheck'].indexOf(last.kind) >= 0 && !(last.kind === 'game' && x.seat)) return { sel: '#chapter-game-' + last.nodeId }
    if (last.kind === 'choice' && !last.done) return { sel: '#chapter-block-' + last.i }
    if (x.way) return { in: ['#diceWay'], sel: '.sd__next' }
    return x.end ? { in: ['#diceEnd'], sel: '.sd-end__at' } : { sel: x.seat ? '#nextSeat' : '#diceNext' }
  },
  /** 量滚动区、那一样、宠物和它的话、听读。cb(滚动区, 那一样, [底下挡着的…]) */
  _quizAheadAt(to, cb) {
    const kid = (list) => list.reduce((c, s) => c && c.selectComponent && c.selectComponent(s), this)
    const ask = (c, sels) => new Promise((ok) => {
      if (!c || !c.createSelectorQuery) { ok([]); return }
      later(this, () => ok([]), 200)      // Skyline 里不在屏上的行不回话
      const q = c.createSelectorQuery(); sels.forEach((s) => q.select(s).boundingClientRect()); q.exec(untilLeft(this, (r) => ok(r || [])))
    })
    const box = new Promise((ok) => this._quizRects([], ok)), pet = this._diceStage && this._diceStage.selectComponent && this._diceStage.selectComponent('#pet')
    Promise.all([box, ask(kid(to.in || []), [to.sel]), ask(pet, ['.rp__hit', '.rp__fold', '.rp__say']), ask(this.selectComponent('#walkPill'), ['.wp__solid'])]).then(([b, r, p, w]) => cb(b, r[0], p.concat(w)))
  },
  /** 只往下，不往上。手指碰过、又开了一题、离开故事都收手；整章又铺一遍的接着量 */
  _quizLead() {
    const led = this._quizLed, turn = led && (led.turn = (led.turn || 0) + 1)
    if (!led) return
    led.went = 0   // 整章重铺以后位置会被放回做完那一行：带过的也要重新带一次
    let looks = 0, calm = 0
    const off = () => {
      const d = this.data, k = d.playKit || {}
      return this._playDisposed || this._quizLed !== led || led.turn !== turn || !d.dice.on || !d.chapterFull || d.dice.scene !== 'story' && d.dice.scene !== 'quiz' || k.quiz === 'wait' || !!this._quizNow && !this._quizNow.done || !this._dice || this._dice.touched() > led.at
    }
    const look = () => {
      const to = !off() && this._quizAhead()
      if (!to || looks++ >= LEADS) return
      const again = () => { clearTimeout(this._quizE); this._quizE = setTimeout(look, LEAD_MS) }
      this._quizAheadAt(to, (box, r, low) => {
        if (off()) return
        const node = box && box.node
        if (!node || typeof node.scrollTo !== 'function' || !(box.height > 0)) { again(); return }
        const H = box.height, go = (top) => { led.went = top; calm = 0; this._storyTo(node, { top, animated: !this.data.reducedMotion }, 'lead') }
        if (!r || !(r.height > 0)) { if (looks > 2 && looks % 2 && box.scrollTop + H < box.scrollHeight - 1) go(Math.round(box.scrollTop + H / 2)); again(); return }   // 还在很下面，量不到：先往下走半屏
        const floor = H - Math.max(pad(edges({ page: { top: 0, height: H }, bottoms: low })), pad(this.data.dice.edge || { bottom: 0 }))
        const top = Math.round(box.scrollTop + r.bottom - (box.top || 0) - floor)
        if (top > box.scrollTop + 1 && Math.abs(top - (led.went || 0)) > 1) go(top); else calm += 1
        if (calm < LEAD_CALM) again()
      })
    }
    look()
  },
  _quizLater(l) { l.late = (l.late || 0) + 1; if (l.late < 2 * TRIES) later(this, () => { if (this._quizLaid === l && !this._playDisposed) this._quizPin() }, TRY_MS) },
  /** 「继续」点得快，外壳还没量完就收了：现在停在哪、那一行在哪，补记一次 */
  _quizMark(l, left) {
    later(this, () => this._quizHome((box, r) => {
      if (this._quizLaid !== l || l.top != null || this._playDisposed) return
      if (box && r && !this._quizLost(box, l.keep)) Object.assign(l, { top: r.top, scroll: box.scrollTop }); else if (left) this._quizMark(l, left - 1)
    }), TRY_MS)
  },
  /** 滚动区自己回到了最上面（手机上整章重铺以后会）：放回 top。true = 放了 */
  _quizLost(box, top) {
    if (!box || !box.node || !this.data.dice.on || !(top > 2) || box.scrollTop >= 1) return false
    this._storyTo(box.node, { top, animated: false })
    return true
  },
  /** 同一章重铺了一遍，或者题刚收走：还停在 top。Skyline 先放一次；WebView 只处理实测归零 */
  _quizStay(top, restore, fold) {
    if (!this.data.dice.on) return
    const land = this.data.quiz.land, next = this.data.nextNode   // 重读完了、下一站要走过去的：正文里本来就没有它的卡，不等
    if (land && (!this._quizNow || this._quizNow.done) && (this.data.nodes || []).some((x) => x.done && str(x.nodeId) === land)
      && (this._chapterTrailNext || !next || str(next.nodeId) !== land && this._playLoadSettled === this._playLoadStarted && !this._isStoryGame((this.data.nodes || []).find((x) => str(x.nodeId) === str(next.nodeId)) || next) || (this.data.chapterParas || []).some((p) => p.kind === 'game' || p.kind === 'kit'))) this.setData({ 'quiz.land': '' })
    // 退题时前章也可能重排。重铺沿用同一个站卡锚点，手动滚动或换站立即放手。
    if (!restore && (this._quizPlace || this.data.quiz.returning)) return
    const touch = this._storyTouchAt, first = fold || restore?.y != null ? TRIES : 3
    if (!(top > 2) && !restore) return
    const n = this._quizStayN = (this._quizStayN || 0) + 1, ch = str((this.data.chapter || {}).id)
    if (restore) this._quizPlace = restore
    const start = Date.now(), ms = this.data.reducedMotion ? 0 : 300
    const reads = [], lock = () => [!!this.data.quiz.lock, !!this.data.dice.lock, !!this.data.quiz.returning]
    const before = fold && lock()
    let stable = 0
    const reveal = reason => {
      if (this._quizPlace !== restore) return
      this._quizPlace = null
      if (!fold || fold !== this._quizNow) return
      this.setData({ 'quiz.veil': false, 'quiz.ms': ms, 'quiz.lo': 1, 'quiz.hi': 0 })
      // 总控的 close 可能早于淡入，等过渡结束再清掉 quiz.ms。
      later(this, () => {
        fold.placing = false
        if (fold.gone) this._quizFolded(fold)
      }, ms)
      if (wx.getAccountInfoSync?.()?.miniProgram?.envVersion !== 'release') {
        this._quizReturnLog = { before, top, reads, reason, at: Date.now() - start, ms }
        wx.getLogManager?.({ level: 0 })?.info('[quiz-return]', JSON.stringify(this._quizReturnLog))
      }
    }
    const look = (left) => {
      this._quizRects(restore?.y != null ? ['#nextSeat'] : [], (box, [r]) => {
        if (n !== this._quizStayN || this._playDisposed || !restore && !this.data.sky && (this._storyTouching || touch !== this._storyTouchAt)) return
        if (fold && (fold !== this._quizNow || this._quizPlace !== restore)) return
        const moved = restore && (this._quizNow && this._quizNow !== fold || this._quizOrigin || touch !== this._storyTouchAt || restore.id !== str(this.data.nextNode?.nodeId))
        if (moved || ch !== str(this.data.chapter?.id)) { reveal('moved'); return }
        if (box?.node) this._quizBox = box.node
        const dy = restore?.y != null && r?.height ? r.top - restore.y : top - box?.scrollTop
        if (fold) {
          reads.push({ i: first - left + 1, t: Date.now() - start, lock: lock(), scrollTop: box?.scrollTop, dy })
          stable = Number.isFinite(box?.scrollTop) && Math.abs(dy) <= 1 ? stable + 1 : 0
          if (stable >= 2 && Date.now() - start >= ms) return reveal('aligned')
          if (!left) return reveal('limit')
          if (box?.node && typeof box.node.scrollTo !== 'function') return reveal('no-scroll')
        }
        if (restore && box?.node && (fold || r?.height || left === first)) {
          if (Math.abs(dy) > 1) this._storyTo(box.node, { top: Math.max(0, box.scrollTop + dy), animated: false })
        } else if (box) this._quizLost(box, top)
        if (left) later(this, () => look(left - 1), TRY_MS)
        else if (restore) reveal()
      })
    }
    if (fold) {
      // 等题壳撤下、正文能交互后再量。
      later(this, () => reveal('timeout'), FOLD_MS - ms)
      this.setData({ 'quiz.show': false, 'quiz.fold': true, 'quiz.lock': false, 'quiz.returning': true }, () => {
        if (this._quizPlace === restore && this._quizNow === fold) look(first)
      })
      return
    }
    if (!restore && (this.data.sky || this._storyTop === 0 && !this._storyTouching) && typeof this._quizBox?.scrollTo === 'function') this._storyTo(this._quizBox, { top, animated: false })
    look(first)
  },
  /** 掷骰：做完的题去到站，等的时候停在做完那一屏，不出那张老卡。没到成的放回没做完，再点这一站时走现有弹窗（申诉、改去）。true = 接住了 */
  _quizCome(node) {
    const id = str(node.nodeId), job = this._quizJob
    if (this._quizSent === id && job) {   // 判对那一刻已经交了：回来了就照它办，还在路上就等它
      this._quizCame = this.data.dice.on && this.data.chapterFull ? id : ''; job.open = true
      if (job.free) job.free()
      return true
    }
    this._quizJob = null
    if (!this.data.dice.on || !this.data.chapterFull || !(this._quizDid || {})[id]) return false
    this._quizCame = id
    this.onSheetGoTap()
    clearTimeout(this._quizO)
    this._quizO = setTimeout(() => { if (!this._arrivalWriteInFlight) this._quizLand(id) }, COME_MS)   // 没发出去（要先定位、被拦下）；发出去的，回来时 index.js 自己会说
    return true
  },
  _quizLand(nodeId) {
    const id = str(nodeId), n = (this.data.nodes || []).find((x) => str(x.nodeId) === id)
    if (this._quizCame !== id) return
    this._quizCame = ''
    if (!this._playDisposed && n && !n.done) this._quizUnlay(id)
  },
  /** 铺正文时，这一站先算做完 */
  _quizNodes(nodes) {
    this._quizOwe(nodes)
    if (!this._quizNow || this._quizNow.done) this._quizPics(nodes.find((n) => n && !n.done && !(this._quizLaid && str(n.nodeId) === this._quizLaid.id)))   // 正在读的这几页读完就是它：图先取，点开时已经在了
    const l = this._quizLaid
    return l ? nodes.map((n) => (n && !n.done && str(n.nodeId) === l.id ? Object.assign({}, n, { done: true }) : n)) : nodes
  },

  /** 刚做完、服务器还没回话：走过几站、离再下一站多远，先照它写在顶上，不等回来再跳一下。回来了、没走成都是 null */
  _quizHud() {
    const l = this.data.dice.on && this._quizLaid, ns = this.data.nodes || [], i = l ? ns.findIndex((n) => str(n.nodeId) === l.id) : -1
    if (i < 0) return null
    if (ns[i].done) return { id: l.id }
    const to = ns.slice(i + 1).find((n) => !n.done), near = to ? compassView(this._loc, to, 0) : { needle: null, state: '', text: '' }
    if (to && near.state !== 'here') near.text = this._distText(to)
    return { id: l.id, sum: ns.filter((n) => n.done).length + 1, near, to: to && to.nodeId }
  },

  /* ---------- 判对那一刻就在后面把这一站交上，「继续」只管走画面 ---------- */
  /** 这种站是题过了就到站收尾的，和 index.js onAdvancedReady 走 onArriveTap 的那几种一样 */
  _quizArrives(node) {
    return !!node && !node.done && node.hasAdvanced && Number(this.data.mode) === 1 && [0, 5, 8, 9, 10].indexOf(Number(node.vm)) >= 0 && this.data.dice.on && !this.data.isPreview && !this.data.isMock
      && this._themeChallengeNodeId !== Number(node.nodeId) && !this._hasGenericProofFlow()
  },
  /** 这一站最后一道也过了。owe 先记在本机：没交成就退出的，再进来照它补 */
  _quizSend(q) {
    const node = this.data.advancedPlay.node, raw = this._quizRaw
    if (q.went || q.more || !passed(q.kit) || !raw || !raw.readyForBase || !this._quizArrives(node)) return
    q.went = true
    const scope = this._runSessionScope()
    this._keepStart(); resume.patch(scope, { owe: q.nodeId })
    if (!q.laid) this._quizKeep(q, this._quizFeed(q, q.kit).feedback)
    const miss = () => { const n = q.missed || 0; q.missed = n + 1; q.wait = Date.now() + NET_AGAIN[Math.min(n, NET_AGAIN.length - 1)] }   // 还在读回复，网好了自己再交（_quizNet 里看着）
    this._quizPost(node, () => this.data.nodes.some(n => str(n.nodeId) === q.nodeId && !n.done), null, miss)
  },
  /** 交上去：到没到场、路线版本都照原来的先核，核不过就不交，留给「继续」走原来的路。owe(后来怎样) 是重进时补交的：'back' 没连上，'no' 不能替玩家交 */
  _quizPost(node, live, owe, miss) {
    const id = str(node.nodeId), key = this._sessionKey(), run = this._runSessionScope().routeSessionId
    const old = this._quizJob
    if (old && old.id === id && old.key === key && old.run === run) return
    if (old) { this._quizSent = ''; this._quizCame = '' }
    const job = this._quizJob = { id, key, run, owe, miss }
    const current = () => !this._playDisposed && key === this._sessionKey() && this._isPlayAccountCurrent() &&
      run === this._runSessionScope().routeSessionId && live()
    const ok = () => this._quizJob === job && current() && !this._arrivalWriteInFlight && !this._arrivalWriteUnknown
    const stop = (why) => {
      if (this._quizJob !== job) return
      this._quizJob = null
      if (this._quizSent === id) this._quizSent = ''
      if (job.open && current()) {
        if (why === 'location') this._quizCome(node)
        else this._quizLand(id)
      }
      if (owe && !this._playDisposed) owe(why)
      if (miss && why === 'back') miss()
    }
    if (!ok()) { stop('no'); return }
    if (this.data.netOff) { stop('back'); return }
    // 定位和读路线也归本局这次到站。先登记，手快点「继续」只打开回执，不另起一次写入。
    this._quizSent = id
    this._quizHere(node, async (here) => {
      if (!ok()) { stop('no'); return }
      if (!here) { stop('location'); return }
      let fresh
      try { fresh = await this.refreshRouteState() } catch (e) { stop('back'); return }
      if (!fresh || !ok()) { stop(fresh ? 'no' : 'back'); return }
      clearTimeout(this._diceT)
      this.arrive(node.nodeId, 'arrive')
      if (!this._arrivalWriteInFlight) stop('no')
    })
  },
  /** 开局那一站到没到场，不问玩家：选过桌面完成的、开题前核过定位的（再取一次新读数）才算。没确认过的一律 false */
  _quizHere(node, cb) {
    this._savedStart()
    const id = str(node.nodeId), key = this._sessionKey(), saved = resume.read(this._runSessionScope())
    if (this._freeStart() || this._isStoryGame(node) || this._deskStart() || !(node.lat && node.lng ? this._startAskNeeded() : this._startLocationNeeded())) { cb(true); return }
    if (this._startPassed !== key + ':' + id && str(saved.placed) !== id || this._playLocationDeclined || saved.locationDeclined) { cb(false); return }
    const near = () => cb(!!this._loc && (!!this._chosenStartMode() || !this._startTooFar(node)))
    if (this._loc && !isStaleFix(this._loc, Date.now(), this._staleFixFailedAt)) { near(); return }
    wx.getSetting({ fail: () => cb(false), success: (s) => {
      if (!(s && s.authSetting && s.authSetting['scope.userLocation'])) { cb(false); return }
      wx.getLocation({ type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 8000, fail: () => cb(false), success: (l) => {
        if (this._playDisposed || key !== this._sessionKey()) return
        this._loc = stamp({ longitude: l.longitude, latitude: l.latitude, accuracy: l.accuracy }); near()
      } })
    } })
  },
  /** 到站的回话。玩家还在读回复就先收着，点了「继续」才照原来的办；没送到、没确认的不出声，「继续」再交，还是同一个编号 */
  _quizTook(r) {
    const id = this._quizSent, job = this._quizJob || { open: true }, good = !!r && Number(r.code) === 200, sure = good || !!r && r.intentTerminal && !r.httpFail && !r.netFail
    const end = (v) => { this._quizSent = ''; if (this._quizJob === job) this._quizJob = null; if (good) this._diceArrived(); else this._diceStopped(); return v }
    if (good) { this._resolveRouteAction('arrive', id); resume.patch(this._runSessionScope(), { owe: '' }) }
    if (job.open) return end(r)
    if (job.owe && !good) { if (sure) this._resolveRouteAction('arrive', id); end(); job.owe(sure ? 'no' : 'back'); return { obsolete: true } }
    if (job.owe) return end(r)
    if (!sure) { if (job.miss) job.miss(); return end({ obsolete: true }) }
    return new Promise((ok) => { job.free = () => ok(end(r)) })
  },
  /** 重进以后第一次铺正文：上次这一站的题都过了、站没交成的，先铺成做完的样子，再问服务器、补交。没记过、但开过这一站的，问了服务器再说 */
  _quizOwe(nodes) {
    const run = this._quizRun(), node = nodes.find((n) => n && !n.done), d = this.data
    if (this._quizOwed === run || !d.dice.on || d.isPreview || d.isMock || this._chapterReadCursor) return
    this._quizOwed = run
    if (this._quizNow || this._quizLaid || d.advancedPlay.show || !this._quizArrives(node) || !this._quizWill(node)) return
    const id = str(node.nodeId), saved = resume.read(this._runSessionScope()), sure = str(saved.owe) === id
    if (!sure && str(saved.openNodeId) !== id) return
    if (sure) { this._quizLaid = { id, ch: str((d.chapter || {}).id) }; this.setData({ 'quiz.land': id }) }
    later(this, () => this._quizPay(node, sure, 0), 0)
  },
  _quizPay(node, sure, n) {
    const id = str(node.nodeId), run = this._quizRun(), game = this._advancedGameComponent()
    const live = () => !this._playDisposed && run === this._quizRun() && !this.data.advancedPlay.show && !(this.data.nodes || []).some((x) => x.done && str(x.nodeId) === id)
    const end = (why) => {
      if (why === 'back' && sure && n < NET_AGAIN.length && live()) { clearTimeout(this._quizP2); this._quizP2 = setTimeout(() => this._quizPay(node, sure, n + 1), NET_AGAIN[n]) } else if (sure) this._quizUnlay(id)
    }
    if (!live() || !game) { end('no'); return }
    game.peek(node).then((view) => { if (live() && view && done(view)) this._quizPost(node, live, end); else end(view ? 'no' : 'back') })
  },

  /* ---------- 作者的回复、配图、会记住 ---------- */
  /** 判完那一下的回复：新题面开着就不弹，先收着。true = 收下了 */
  _quizTail(v) {
    const q = this._quizNow, last = this._quizLast
    if (this._quizOn() && q && !q.done) {
      q.tail = { kind: v.kind, text: str(v.text), images: (v.images || []).slice(0, 3), remember: str(v.remember), cta: str(v.cta) }
      this._quizSync({ kit: q.kit })
      return true
    }
    if (v.kind !== 'win' || !last || Date.now() - last.at > 8000 || last.current && !last.current()) return false
    const s = this._quizSaid[last.nodeId]                     // 回执比「继续」还晚：补在那一站后面
    if (!this.data.dice.on) { if (s.lines.indexOf(str(v.text)) >= 0) v.text = ''; return !v.text && !(v.images || []).length && !v.remember }   // 没开掷骰的主题照旧弹那一屏，题里读过的那句不再说
    s.lines.push(str(v.text)); s.images = (v.images || []).slice(0, 3); s.remember = str(v.remember) || s.remember
    this._noteMine(last.nodeId, Object.assign({}, mineMap(this._runSessionScope())[last.nodeId], { said: s }))
    if (this.data.chapterFull) this.openChapterFull()
    return true
  },
  /** kit 自己没有那句话，用结果反馈里的 */
  _quizFeed(q, was) {
    const kit = q.stop ? this._quizMore(was) : was
    const t = q.tail, win = passed(kit), at = kit.type === 'hangman' && !win ? 'wrongFeedback' : 'feedback'
    if (!t || !t.text || (t.kind === 'win') !== win || kit.type === 'branch' || kit[at]) return kit
    return Object.assign({}, kit, { [at]: t.text })
  },
  /** 服务器给了、现有的 kit 没带过来的两样（playkit-questo.js、playkit-view.js），从原始那份里取：选字缺口外露着的那几笔，排序有没有大词。只有掷骰的局要 */
  _quizMore(kit) {
    const g = this._advancedGameComponent(), raw = ((g && g.data.state) || {}).playKit || {}
    if (kit.type === 'sort') return (raw.sort || {}).hasWord === true ? Object.assign({}, kit, { hasWord: true }) : kit
    if (kit.type !== 'hangman') return kit
    const of = {}; ((raw.hangman || {}).slots || []).forEach((s, i) => { if (s && s.kind === 'BLANK' && s.stub) of[s.i == null ? i : s.i] = s.stub })
    return Object.keys(of).length ? Object.assign({}, kit, { slots: (kit.slots || []).map((s) => (s.kind === 'BLANK' && of[s.i] ? Object.assign({}, s, { stub: of[s.i] }) : s)) }) : kit
  },

  /* ---------- 提示：按现有阶梯看下一条，不弹面板 ---------- */
  _quizHintRow() {
    const h = this._helpLate || this.data.helpPanel || {}   // 刚打开时面板还没写到页面上，先看手里那份
    if (!h.enabled || str(h.nodeId) !== this._quizNode()) return null
    return (h.rows || []).find((r) => r.pending || (r.state === 'review' && !r.content) || r.state === 'free' || r.state === 'cost') || null
  },
  /** 「提示」在不在：看过了也一直在，再点重看最后一条（网页 core.js:63）。还有没有下一条另看 _quizHintRow */
  _quizHintOn() { const h = this._helpLate || this.data.helpPanel || {}; return !!this._quizHintRow() || !!(h.enabled && str(h.nodeId) === this._quizNode() && (h.rows || []).some((r) => r.content)) },
  _quizSay(text) { const q = this._quizNow; if (q && text) { q.hints = q.hints.concat(text); this._quizSync({ hints: q.hints, hintOn: this._quizHintOn() }) } },
  _quizHint() {
    const q = this._quizNow, row = this._quizHintRow()
    if (q && !row) {   // 全看过了：字的那句外壳自己重说；图的再打开一次
      const last = ((this.data.helpPanel || {}).rows || []).filter((r) => r.content).pop()
      if (last && last.contentType === 'IMAGE') wx.previewImage({ urls: [last.content] })
      else if (last && !q.hints.length) this._quizSay(last.content)
      return Promise.resolve()
    }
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
