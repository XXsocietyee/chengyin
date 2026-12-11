'use strict'
/**
 * STORY-FLOW 1211(业主 12-11):一条连续的故事。
 *   1. 已解锁的前几章(1..当前-1)整章铺在当前章上面,一条滚动、按章名分隔;往上滑回到第 1 章,往下滑回到读到的地方。
 *      前几章是只读、静态的(不进 .chfull__para / .st-line,不打乱 chapterParas 下标,不再显形一遍)。
 *   2. 完成的站就地一张「第 N 站 · 已完成」卡(flowWalk.doneStopCard),点了只出轻提示,不再弹任何窗。
 *   3. 一次性动效(章节门 / 章首入场 / 章末溶解 / 换章转场 / 段落显形):本局本人看过一次就记下(storyResume.fx,
 *      按账号 + 活动 + 主题 + 局号隔离),服务端进度能证明玩家已经过了这一处的也当看过。
 *   4. 远离视口的前几章收成等高占位(parkPlan),长路线也滚得动。
 * 详见 docs/handoff/STORY-FLOW-1211.md。
 */
const storyResume = require('./story-resume.js')
const chapterTrail = require('./chapter-trail.js')
const { doneStopCard } = require('./flow-walk.js')
const { handPara } = require('./story-font.js')
const { keepNumerals } = require('./keep-numerals.js')
const { applyStoryVars } = require('./playkit-view.js')

const sameId = (a, b) => a != null && b != null && String(a) === String(b)
const PARK_SCREENS = 2   // 视口上下各留两屏实渲染,之外的整章收成占位

/** 当前章之前、服务端判为「已完成」的章节卡,按章序。锁着的 / 结局章 / 没有块流的不铺。 */
function priorCards(cards, currentId, nodes, history) {
  const list = Array.isArray(cards) ? cards : []
  const at = list.findIndex((c) => c && sameId(c.id, currentId))
  if (at <= 0) return []
  return list.slice(0, at).filter((c) => c && !c.locked && !c.chapterLocked && !c.ending
    && Array.isArray(c.blocks) && c.blocks.length && chapterTrail.chapterReadState(c, nodes, history) === 'completed')
}

/** 一章只读正文:与 openChapterFull 同一口径(开场白在前、结语在后、站点留完成卡 + 手记),在第一个未完成站处截断。 */
function chapterItems(card, nodes, vars, mine) {
  const items = []
  const list = nodes || []
  const text = (t, who) => String(t || '').split(/\n+/).forEach((x) => {
    const p = handPara(x.trim())
    if (p && p.text) { items.push({ kind: 'text', text: keepNumerals(applyStoryVars(p.text, vars)), hand: p.hand, who: who || '' }); who = '' }
  })
  const blocks = card.blocks || []
  blocks.forEach((b) => { if (b && b.type === 'cap' && b.cap === 'open') text(b.content) })
  let i = 0
  for (; i < blocks.length; i += 1) {
    const b = blocks[i]
    if (!b || b.when) continue   // 条件正文只认服务端本局筛过的当前章;回看不猜
    if (b.type === 'node') {
      const n = list.find((x) => sameId(x.nodeId, b.nodeId))
      if (!n || !n.done) break
      items.push(doneStopCard(n, list, '', (mine || {})[String(n.nodeId)]))   // 完成卡:每个主题都出(业主 12-11 通用规则)
      if (n.story) text(n.story)
    } else if (b.type === 'text' || b.type === 'line') text(b.content, b.who ? String(b.who) : '')
    else if (b.type === 'reveal' || b.type === 'voice') text(b.content, String(b.who || ''))
    else if ((b.type === 'image') && b.url) items.push({ kind: 'image', url: String(b.url), altText: String(b.altText || '') })
    else if (b.type === 'gallery' || b.type === 'dream') (b.images || []).filter((im) => im && im.url).forEach((im) => items.push({ kind: 'image', url: String(im.url), altText: '' }))
    else if (b.type === 'divider') items.push({ kind: 'divider' })
  }
  if (i >= blocks.length) blocks.forEach((b) => { if (b && b.type === 'cap' && b.cap === 'end') text(b.content) })
  return items.map((it, k) => Object.assign({ k }, it))
}

/** 页面 data.chapterPrior:每章 { id, k(眉标), t(章名), items, h(收起时的占位高,0 = 实渲染) } */
function priorView(cards, currentId, nodes, opts) {
  const o = opts || {}
  return priorCards(cards, currentId, nodes, o.history).map((c) => ({
    id: String(c.id), k: c.meta || '', t: c.title || '', h: 0, items: chapterItems(c, nodes, o.vars || null, o.mine),
  }))
}

/** 远离视口的整章收起:spans = 每章 { top, h }(相对滚动内容),返回每章占位高(0 = 照常渲染)。 */
function parkPlan(spans, scrollTop, viewH) {
  const v = Math.max(1, Number(viewH) || 0)
  const lo = (Number(scrollTop) || 0) - PARK_SCREENS * v
  const hi = (Number(scrollTop) || 0) + (PARK_SCREENS + 1) * v
  return (spans || []).map((s) => (s && s.h > 0 && (s.top + s.h < lo || s.top > hi) ? Math.round(s.h) : 0))
}

/** 服务端进度:本章已经有完成的站 ⇒ 玩家早就过了这一章的门与章首。 */
function chapterStarted(nodes, chapterId) {
  return (nodes || []).some((n) => n && n.done && sameId(n.chapterId, chapterId))
}

/** 本局看过的一次性动效(本地)。key 例:gate:3 / enter:3 / dissolve:2 / look:3 */
function seen(scope, key) { return !!((storyResume.read(scope).fx || {})[key]) }
function markSeen(scope, key) {
  const fx = Object.assign({}, storyResume.read(scope).fx)
  if (fx[key]) return
  fx[key] = 1
  const keys = Object.keys(fx)
  if (keys.length > 160) keys.slice(0, keys.length - 160).forEach((k) => { delete fx[k] })
  storyResume.patch(scope, { fx })
}
/** 本章读到过的最远一段(之前的段落重进时直接落定,不再显形) */
function readMax(scope, chapterId) { const r = (storyResume.read(scope).readMax || {})[String(chapterId)]; return Number.isFinite(r) ? r : -1 }
function noteRead(scope, chapterId, i) {
  const all = Object.assign({}, storyResume.read(scope).readMax)
  const key = String(chapterId)
  if (!key || !(i > (Number.isFinite(all[key]) ? all[key] : -1))) return
  all[key] = i
  storyResume.patch(scope, { readMax: all })
}

/** 玩家自己的答案(本机,提交那一刻记;同局同站一份,后一次覆盖前一次)。服务端只回揭晓的答案,换设备就只显示那一句。 */
function mineMap(scope) { const m = storyResume.read(scope).mine; return m && typeof m === 'object' ? m : {} }
function noteMine(scope, nodeId, v) {
  const t = String((v && v.t) || '').trim().slice(0, 120)
  const img = String((v && v.img) || '')
  if (nodeId == null || nodeId === '' || (!t && !img)) return
  const all = Object.assign({}, mineMap(scope))
  delete all[String(nodeId)]
  all[String(nodeId)] = img ? { t, img } : { t }
  const keys = Object.keys(all)
  if (keys.length > 200) keys.slice(0, keys.length - 200).forEach((k) => { delete all[k] })
  storyResume.patch(scope, { mine: all })
}
const optLabel = (o) => (o ? String(o.t || o.label || o.text || o.v || '') : '')
/** 玩法组件的提交 → 玩家看得懂的那一句:选项取选项文字,打字取原文,估数取数字 */
function kitMine(kit, action, detail) {
  const k = kit || {}
  const d = detail || {}
  const opts = Array.isArray(k.options) ? k.options : []
  const pick = (id) => opts.find((o) => o && (sameId(o.id, id) || sameId(o.key, id)))
  if (d.optionIds) { const hit = d.optionIds.map(pick).filter(Boolean); return { t: hit.map(optLabel).join('、'), img: hit.length === 1 && !optLabel(hit[0]) ? hit[0].img || '' : '' } }
  const id = d.optionId != null ? d.optionId : (d.key != null ? d.key : d.pickId)
  if (id != null) { const o = pick(id); return o ? { t: optLabel(o), img: optLabel(o) ? '' : o.img || '' } : null }
  if (typeof d.input === 'string') return { t: d.input }
  if (Array.isArray(d.slots)) return { t: d.slots.join('') }
  if (d.guess != null && action === 'submit') return { t: String(d.guess) }
  return null
}

/** 页面混入:index.js 只留单行挂钩。 */
const methods = {
  /** 提交那一刻记下玩家自己的答案(试玩 / 演示不记) */
  _noteMine(nodeId, v) { if (!this.data.isPreview && !this.data.isMock && v) noteMine(this._runSessionScope(), nodeId, v) },
  _noteKitMine(kit, action, detail) { if (action === 'submit' || action === 'choose') this._noteMine((this.data.advancedPlay && this.data.advancedPlay.node || {}).nodeId, kitMine(kit, action, detail)) },
  /** 旧题卡:选项题记选项文字,填空记原文 */
  _legacyMine(g, answer) { const o = Number(g && g.vm) === 3 && ((g && g.opts) || []).find((x) => x && sameId(x.k, answer)); return o ? { t: String(o.v || o.k || ''), img: o.v ? '' : o.img || '' } : { t: String(answer || '') } },
  _mineFor(nodeId) { return this.data.isPreview ? null : mineMap(this._runSessionScope())[String(nodeId)] || null },
  /** 当前章之上要铺的前几章(只读回看 / 试玩 / 结局章不铺) */
  _priorChapters(readOnly) {
    const d = this.data
    const chap = d.chapter || {}
    if (readOnly || d.isPreview || chap.ending || chap.id == null || chap.id === '') return []
    return priorView(d.chapterCards, chap.id, d.nodes, { history: this._historyNodes, vars: this._storyVars || null, mine: mineMap(this._runSessionScope()) })
  },
  /** 只在前几章真变了才下发(每完成一站都会重铺当前章;前几章不变就不重传、不打乱收起状态) */
  _syncPrior(readOnly) {
    const next = this._priorChapters(readOnly)
    const sig = JSON.stringify(next)
    if (sig === this._priorSig && (this.data.chapterPrior || []).length === next.length) return false
    this._priorSig = sig
    this.setData({ chapterPrior: next })
    return true
  },
  /** 一次性:没看过 → 记下并返回 true(该播);看过 / 服务端证明已过 → false。试玩每次都播。 */
  _fxFirst(key, passed) {
    if (this.data.isPreview || this.data.isMock) return true
    const scope = this._runSessionScope()
    if (passed || seen(scope, key)) { markSeen(scope, key); return false }
    markSeen(scope, key)
    return true
  },
  /** chapterDissolve.run 的钩子:这一章的章末溶解(和随后的换章转场)本局放过一次就不再放,直接换章 */
  _dissolveSeen() {
    const chap = this.data.chapter || {}
    return chap.id != null && chap.id !== '' && !this._fxFirst('dissolve:' + chap.id)
  },
  /** 切换章节:已经铺在这条流里的章(前几章 / 当前章)直接滚过去,不重开 */
  _scrollToChapter(card) {
    if (!card || this._chapterReadCursor || !this.data.chapterFull) return false
    const cur = sameId(card.id, (this.data.chapter || {}).id)
    if (!cur && !(this.data.chapterPrior || []).some((c) => sameId(c.id, card.id))) return false
    const anchor = cur ? 'chapter-cur' : 'chapter-prior-' + card.id
    this.setData({ 'chapterPick.show': false, chapterGameAnchor: '' }, () => this.setData({ chapterGameAnchor: anchor }))
    return true
  },
  /** 落到当前章章名(前几章铺在上面时,开页 / 换章不能停在第 1 章) */
  _landCurrent() {
    if (!(this.data.chapterPrior || []).length) return
    this.setData({ chapterGameAnchor: '' }, () => this.setData({ chapterGameAnchor: 'chapter-cur' }))
  },
  /** 量一次前几章的高度,之后滚动时按 parkPlan 收起 / 放开 */
  _measurePrior() {
    this._priorSpans = null
    if (!(this.data.chapterPrior || []).length || typeof this.createSelectorQuery !== 'function') return
    this.createSelectorQuery().select('.chfull__scroll').fields({ rect: true, scrollOffset: true }).selectAll('.chprior').boundingClientRect().exec((res) => {
      const box = res && res[0]
      const list = (res && res[1]) || []
      if (!box || !list.length) return
      this._priorSpans = list.map((r) => ({ top: r.top - box.top + (box.scrollTop || 0), h: r.height }))
      this._priorViewH = box.height
    })
  },
  _parkPrior(scrollTop) {
    const spans = this._priorSpans
    const prior = this.data.chapterPrior || []
    if (!spans || spans.length !== prior.length) return
    const plan = parkPlan(spans, scrollTop, this._priorViewH)
    const patch = {}
    plan.forEach((h, i) => { if (prior[i].h !== h) patch['chapterPrior[' + i + '].h'] = h })
    if (Object.keys(patch).length) this.setData(patch)
  },
}

module.exports = { mineMap, noteMine, kitMine, priorCards, chapterItems, priorView, parkPlan, chapterStarted, seen, markSeen, readMax, noteRead, methods }
