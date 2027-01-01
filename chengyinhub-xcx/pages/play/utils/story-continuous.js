'use strict'
/**
 * STORY-FLOW 1211(业主 12-11):一条连续的故事。
 *   1. 已解锁的前几章(1..当前-1)整章铺在当前章上面,一条滚动、按章名分隔;往上滑回到第 1 章,往下滑回到读到的地方。
 *      前几章是只读、静态的(不进 .chfull__para / .st-line,不打乱 chapterParas 下标,不再显形一遍)。
 *   2. 完成的站就地一张「第 N 站 · 已完成」卡(flowWalk.doneStopCard),点了只出轻提示,不再弹任何窗。
 *   3. 一次性动效(章节门 / 章首入场 / 章末溶解 / 换章转场 / 段落显形):本局本人看过一次就记下(storyResume.fx,
 *      按账号 + 活动 + 主题 + 局号隔离),服务端进度能证明玩家已经过了这一处的也当看过。
 *   4. 前几章始终实渲染(静态、不显形、图片懒加载);不做整章占位 —— 1211 DevTools 实测跳回第 1 章时占位不放开,整屏空白。
 * 详见 docs/handoff/STORY-FLOW-1211.md。
 */
const { photos } = require('./story-image-url.js')
const storyGrid = require('./story-grid.js')
const storyResume = require('./story-resume.js')
const storyPrint = require('./story-print.js')
const chapterTrail = require('./chapter-trail.js')
const { active } = require('./dice-lead.js')
const { doneStopCard } = require('./flow-walk.js')
const { handPara } = require('./story-font.js')
const { keepNumerals } = require('./keep-numerals.js')
const { applyStoryVars } = require('./playkit-view.js')

const sameId = (a, b) => a != null && b != null && String(a) === String(b)

/** 当前章之前、服务端判为「已完成」的章节卡,按章序。锁着的 / 结局章 / 没有块流的不铺。 */
function priorCards(cards, currentId, nodes, history, dice) {
  const list = Array.isArray(cards) ? cards : []
  const at = list.findIndex((c) => c && sameId(c.id, currentId))
  if (at <= 0) return []
  return list.slice(0, at).filter((c) => c && !c.locked && !c.chapterLocked && !c.ending
    && (dice || Array.isArray(c.blocks) && c.blocks.length) && chapterTrail.chapterReadState(c, nodes, history) === 'completed')
}

// 相册占一个段落。照片带补到四格供 swiper 循环，打开时只看原图。
function storyAlbum(block, vars) {
  const images = photos(block.images || [])
    .map(im => ({ url: im.url, line: applyStoryVars(im.line || '', vars) }))
  if (!images.length) return null
  const strip = []
  while (strip.length < Math.max(4, images.length)) strip.push({ url: images[strip.length % images.length].url, k: strip.length })
  return { kind: 'dream', title: block.title || '相册', images, strip }
}

/** 一章只读正文:与 openChapterFull 同一口径(开场白在前、结语在后、站点留完成卡 + 手记),在第一个未完成站处截断。 */
function chapterItems(card, nodes, vars, mine, bk, after, dice, castOn, carol) {
  const items = []
  const list = nodes || []
  const text = (t, who, key) => String(t || '').split(/\n+/).forEach((x) => {
    const p = handPara(x.trim())
    if (p && p.text) { items.push(Object.assign({ kind: 'text', text: keepNumerals(applyStoryVars(p.text, vars)), hand: p.hand, who: who || '' }, bk && key ? { bk: key } : null)); who = '' }
  })
  const blocks = card.blocks || []
  if (dice && !blocks.length) {
    text(card.description || card.sub)
    list.forEach(n => {
      if (!n.done || n.locked || !sameId(n.chapterId, card.id)) return
      items.push(doneStopCard(n, list, '', (mine || {})[String(n.nodeId)]))
      text(n.story)
    })
  }
  blocks.forEach((b) => { if (b && b.type === 'cap' && b.cap === 'open') text(b.content, '', b.key) })
  let i = 0
  for (; i < blocks.length; i += 1) {
    const b = blocks[i]
    // 条件正文:这里的章节卡来自 /api/play/nodes,服务端已按本局标签筛过(没满足的根本不下发),留下的就是本局该读的(幽灵提前的幽灵句);
    // 形状不对的条件(不是 HAS_TAG)仍然不猜
    if (!b || (b.when && !after && !(b.when.op === 'HAS_TAG' && b.when.value))) continue
    if (b.type === 'node') {
      const n = list.find((x) => sameId(x.nodeId, b.nodeId))
      if (!n || !n.done) break
      items.push(doneStopCard(n, list, '', (mine || {})[String(n.nodeId)]))   // 完成卡:每个主题都出(业主 12-11 通用规则)
      const from = items.length
      const said = mine?.[String(n.nodeId)]?.said
      if (bk || dice && said?.told) saidParas(said, n.story, after && after(n.nodeId), (p) => { if (p.kind === 'text') text(p.text); else items.push({ kind: 'image', url: p.url, altText: '', said: true }) })
      for (let k = from; k < items.length; k += 1) items[k].say = true
      if (n.story) text(n.story)
    } else if (b.type === 'text' || (b.type === 'line' && !castOn)) text(b.content, b.who ? String(b.who) : '', b.key)
    else if (after && (b.type === 'voice' || b.type === 'thought')) items.push({ kind: b.type, src: b, who: b.who, text: applyStoryVars(b.content || '', vars) })   // 掷骰：playrun/story/voice.js 接着摆
    else if (b.type === 'reveal' || b.type === 'voice') text(b.content, String(b.who || ''))
    else if ((b.type === 'image') && b.url) items.push({ kind: 'image', url: String(b.url), altText: String(b.altText || '') })
    else if (!carol && b.type === 'gallery' && b.layout === 9) {
      const grid = storyGrid(b)
      if (grid) items.push(grid)
    } else if (!carol && b.type === 'dream') {
      const album = storyAlbum(b, vars)
      if (album) items.push(album)
    } else if (b.type === 'gallery' || b.type === 'dream') {
      const alt = !carol && typeof b.altText === 'string' ? b.altText.trim() : ''
      ;(b.images || []).filter(im => im && im.url).forEach((im, j) => items.push({ kind: 'image', url: String(im.url), altText: j ? '' : alt }))
    } else if (b.type === 'divider') items.push({ kind: 'divider' })
  }
  if (i >= blocks.length) blocks.forEach((b) => { if (b && b.type === 'cap' && b.cap === 'end') text(b.content, '', b.key) })
  sayOnce(items)
  return items.map((it, k) => Object.assign({ k }, it))
}

/** r17-L07(c5 P0-3):当前章之上只完整铺最近这么多章;更早的只留章名一行「已完成 · 点开回看」,点开才铺。
 *  原来每一章的正文、配图、图集、完成卡都留在同一条列表里,走完整条路线内存线性涨;每完成一站还整份 JSON.stringify 比对重发。
 *  官方内存指引:及时释放可重建的图片等资源(developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_memory.html)。 */
const PRIOR_FULL = 2

/** r17-L07 自检(评审):章里还有任何没完成的站 → 这一章永远不收起(否则那一站的卡被藏在「已完成 · 点开回看」后面)。
 *  口径从严:块流里的站在本局节点 / 历史里查不到或没完成、或本局节点里归这一章的站没完成,都算没完成。 */
function hasUnfinishedStop(card, nodes, history) {
  const byId = new Map()
  ;(history || []).forEach((n) => { if (n && n.done === true) byId.set(String(n.nodeId), n) })
  ;(nodes || []).forEach((n) => { if (n) byId.set(String(n.nodeId), n) })
  const blocks = (card && card.blocks) || []
  if (blocks.some((b) => b && b.type === 'node' && !(byId.has(String(b.nodeId)) && byId.get(String(b.nodeId)).done === true))) return true
  return (nodes || []).some((n) => n && n.done !== true && card && card.id != null && String(n.chapterId) === String(card.id))
}

/** 页面 data.chapterPrior:每章 { id, k(眉标), t(章名), items };收起的章 items 为空、fold = 原条目数 */
function priorView(cards, currentId, nodes, opts) {
  const o = opts || {}
  const list = priorCards(cards, currentId, nodes, o.history, o.dice)
  const rows = o.dice && o.history ? nodes.concat(o.history.filter(h => h.done && !nodes.some(n => sameId(n.nodeId, h.nodeId)))) : nodes
  const open = o.open || {}
  return list.map((c, i) => {
    const id = String(c.id)
    const head = { id, k: c.meta || '', t: c.title || '' }
    const frozen = o.frozen && o.frozen.chapters.find(ch => sameId(ch.id, id))
    const items = frozen ? chapterItems(frozen, o.frozen.nodes, null, null, false, null, true, o.castOn, o.carol)
      : chapterItems(c, rows, o.vars || null, o.mine, o.bk, o.after, o.dice, o.castOn, o.carol)
    if (i >= list.length - PRIOR_FULL || open[id] || hasUnfinishedStop(c, nodes, o.history)) return Object.assign(head, { items })
    return Object.assign(head, { items: [], fold: items.length || 1 })
  })
}

/** 落点:目标顶边对到顶栏下沿再空一档(48px),最少 170px(= .chfull 渐隐终点 340rpx 的 375 宽折算) */
function landTop(box, el, contentTop) {
  const gap = Math.max(170, (Number(contentTop) || 0) + 48)
  return Math.max(0, Math.round((box.scrollTop || 0) + (el.top - box.top) - gap))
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
/** 掷骰的主题：揭过的图。单独记，图多的路线不挤掉上面那些 */
function picSeen(scope, id) { return !!((storyResume.read(scope).pics || {})[id]) || seen(scope, 'pic:' + id) }
function markPic(scope, id) {
  if (picSeen(scope, id)) return
  const keys = Object.keys(storyResume.read(scope).pics || {}).slice(-399).concat(id)
  storyResume.patch(scope, { pics: Object.fromEntries(keys.map((k) => [k, 1])) })
}
/** chapterParas[3] / chapterPrior[0].items[2] → 此刻那一段，没有就是空 */
function itemAt(data, path) {
  const m = /^chapter(?:Paras\[(\d+)\]|Prior\[(\d+)\]\.items\[(\d+)\])$/.exec(path || '')
  if (!m) return null
  const list = m[1] != null ? data.chapterParas : ((data.chapterPrior || [])[+m[2]] || {}).items
  return (Array.isArray(list) && list[+(m[1] != null ? m[1] : m[3])]) || null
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

const bare = (t) => String(t || '').replace(/\u2060/g, '').trim(), END = /[\s。．.！!？?…；;，,、~～]+$/, same = (t) => bare(t).replace(END, '') || bare(t)
/** 正文 → 每一行、每一句，去掉首尾空白和句末标点 */
const sentences = (t) => String(t || '').split(/\n+/).reduce((a, l) => a.concat(l, l.split(/[。！？!?…]+/)), []).map(same).filter(Boolean)
const NEXT = ['stopdone', 'game', 'kit', 'journeyCheck']
/** 那一站的回应（say）和紧跟着的正文里某一句一样：只留正文那句 */
function sayOnce(items) {
  let body = null
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const it = items[i]
    if (NEXT.indexOf(it.kind) >= 0) { body = null; continue }
    if (!it.say) { if (it.text || it.lines) body = (body || []).concat(sentences(it.text), sentences((it.lines || []).join('\n'))); continue }
    delete it.say
    if (it.kind === 'text' && body && body.indexOf(same(it.text)) >= 0) items.splice(i, 1)
  }
}
/** 答完那一站留在故事里的话：剧情题的结局（end）→ 回复 → 作者的图 → 会记住。s = { lines, images, remember }，手记里已经有的不重复 */
function saidParas(s, story, end, add) {
  s = s || {}
  const seen = sentences(story)   // 数字里防断行的那个看不见的字不算（carol-items.js keepNumerals），不然同一句认成两句
  const put = (x) => { const l = String(x || '').trim(); if (l && seen.indexOf(same(l)) < 0) { seen.push(same(l)); add({ kind: 'text', text: l }) } }
  const list = (v) => (Array.isArray(v) ? v : [])
  const split = (v) => list(v).reduce((a, t) => a.concat(String(t || '').split(/\n+/)), [])
  // 结局只给正文，答复里连标题也有：全在答复里就照答复的先后写，不把后一句提到前面
  const lines = split(s.lines), ends = split(end), all = lines.map(same)
  ;(ends.every((t) => all.indexOf(same(t)) >= 0) ? lines : ends.concat(lines)).forEach(put)
  list(s.images).forEach((url) => add({ kind: 'image', text: '', url, altText: '', said: true }))
  put(s.remember)
}
/** 玩家自己的答案(本机,提交那一刻记;同局同站一份,后一次覆盖前一次)。服务端只回揭晓的答案,换设备就只显示那一句。 */
function mineMap(scope) { const m = storyResume.read(scope).mine; return m && typeof m === 'object' ? m : {} }
function noteMine(scope, nodeId, v) {
  const t = String((v && v.t) || '').trim().slice(0, 120)
  const img = String((v && v.img) || ''), echo = v && v.echo, said = (echo || v?.said?.told) && v.said   // echo 新题面做完的：这一行只留小记号和答案；said 那一站答完的回复（服务器做完就不再给，存手机里，跟着这一局）
  if (nodeId == null || nodeId === '' || (!t && !img && !echo && !said)) return
  const all = Object.assign({}, mineMap(scope))
  delete all[String(nodeId)]
  all[String(nodeId)] = Object.assign(img ? { t, img } : { t }, echo ? { echo } : null, said ? { said } : null)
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
  if (action === 'textconfirm') return { t: '', noPhoto: true }   // 真机 z45 Q98a:拍照站「不拍照，继续」—— 完成卡不再写作者那句拍了照的揭示
  return null
}

/** 页面混入:index.js 只留单行挂钩。 */
const methods = {
  /** 提交那一刻记下玩家自己的答案(试玩 / 演示不记) */
  _noteMine(nodeId, v) { if (!this.data.isPreview && !this.data.isMock && v) noteMine(this._runSessionScope(), nodeId, v) },
  _noteKitMine(kit, action, detail) {
    if (action === 'choose' && this.data.playKit?.told) return
    if (action === 'textconfirm' && kit) this._noPhotoSession = String(kit.sessionId)
    if (action === 'submit' || action === 'choose' || action === 'textconfirm') this._noteMine((this.data.advancedPlay && this.data.advancedPlay.node || {}).nodeId, kitMine(kit, action, detail))
  },
  /** 旧题卡:选项题记选项文字,填空记原文 */
  _legacyMine(g, answer) { const o = Number(g && g.vm) === 3 && ((g && g.opts) || []).find((x) => x && sameId(x.k, answer)); return o ? { t: String(o.v || o.k || ''), img: o.v ? '' : o.img || '' } : { t: String(answer || '') } },
  _mineFor(nodeId) { return this.data.isPreview ? null : mineMap(this._runSessionScope())[String(nodeId)] || null },
  /** 当前章之上要铺的前几章(只读回看 / 试玩 / 结局章不铺) */
  _priorChapters(readOnly) {
    const d = this.data
    const chap = d.chapter || {}
    if (readOnly || d.isPreview || chap.ending || chap.id == null || chap.id === '') return []
    const dice = active(d), frozen = dice && this._currentCompletedHistory && this._currentCompletedHistory()
    const castOn = !d.carol && !!(this._cast || d.cast?.on)
    const list = priorView(d.chapterCards, chap.id, d.nodes, { dice, frozen, castOn, carol: d.carol, history: dice && this._historyReadAttempted ? frozen && frozen.nodes : this._historyNodes, vars: this._storyVars || null, mine: mineMap(this._runSessionScope()), open: this._priorOpen || null, bk: d.dice && d.dice.on, after: this._dice && this._dice.after })
    list.forEach(c => {
      if (d.dice && d.dice.on) this._dicePics(c.items, c.id)
      if (storyPrint.enabled(d)) c.t = storyPrint.text(c.t)
      if (!d.carol) c.items = c.items.map(p => storyPrint.row(p, d, true))
    })
    return list
  },
  /** routes16 perf 第六轮:离开本页(去结算 / 报告 / 商家页,页还在栈里)正文图全卸,回来再装 */
  _imgSleep(on) { if (!!this.data.imgOff !== !!on) this.setData({ imgOff: !!on }) },
  /** routes16 perf 第六轮:story-lines.wxs 报来某张正文图离屏远 / 回来了 → 卸 / 装(far);量到的高度留作框的最小高(卸图 / 离页时版面不塌) */
  //   WXS 缓存的节点和它的 data-p 可能比数据旧(站完成后整章重铺、条目变少 / 换位):路径上此刻不是同一张图就不写。
  //   z22 回归:旧路径写到数组末尾之外,setData 会补出 undefined 空位,别处 find((p) => p.kind …) 读空位就抛。
  _imgFar(o, batch) {
    if (Array.isArray(o)) {
      const patch = {}
      o.forEach(x => this._imgFar(x, patch))
      if (Object.keys(patch).length) this.setData(patch)
      return
    }
    const p = o && o.p, wait = this._farWait || (this._farWait = {})
    delete wait[p]
    if (o && o.far && Date.now() - (this._storyAt || 0) < 120) {   // 还在滑:卸图等停下来一起做;要用的图照旧马上装,不留空位
      wait[p] = o
      if (this._farT) return
      this._farT = setTimeout(() => {
        this._farT = 0
        if (this._playDisposed) return
        if (this.data.dice?.on && !this.data.carol) this._imgFar(Object.values(wait))
        else Object.values(wait).forEach(x => this._imgFar(x))
      }, 160)
      if (this._farT.unref) this._farT.unref()
      return
    }
    const it = itemAt(this.data, p)
    const url = it && (it.kind === 'grid' ? it.urls[0] : it.kind === 'image' && it.url)
    if (!url || url !== o.u) return
    if (batch) {
      if (it.far !== !!o.far) batch[p + '.far'] = !!o.far
      if (o.h > 0 && it.h !== o.h) batch[p + '.h'] = o.h
      return
    }
    const d = { [p + '.far']: !!o.far }
    if (o.h > 0) d[p + '.h'] = o.h
    this.setData(d)
  },
  /** 只在前几章真变了才下发(每完成一站都会重铺当前章;前几章不变就不重传、不打乱收起状态) */
  _syncPrior(readOnly) {
    const modern = active(this.data)
    if (modern !== !!this.data.modern) this.setData({ modern })
    const next = this._priorChapters(readOnly)
    const sig = JSON.stringify(next, (k, v) => (k === 'pic' ? undefined : v))   // 图看没看过不算变
    if (sig === this._priorSig && (this.data.chapterPrior || []).length === next.length) return false
    this._priorSig = sig
    this.setData({ chapterPrior: next })
    return true
  },
  /** r17-L07:点收起的前几章章名下「已完成 · 点开回看」→ 这一章铺开(本页内保持铺开) */
  onPriorUnfold(e) {
    const id = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id) || '')
    if (!id) return
    this._priorOpen = Object.assign({}, this._priorOpen, { [id]: 1 })
    this._syncPrior(false); if (this._dice) this._dice.paint()
    if (this._leadLay) this._leadLay()
  },
  /** 一次性:没看过 → 记下并返回 true(该播);看过 / 服务端证明已过 → false。试玩每次都播。 */
  _fxFirst(key, passed) {
    if (this.data.isPreview || this.data.isMock) return true
    if (this._fxAgain === key) { this._fxAgain = ''; return true }   // 掷骰的主题重进，章名再出一次场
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
    const dice = this.data.dice?.on && !this.data.carol
    if (cur) {
      if (dice && this._readBack) {
        require('../../../utils/play-reading').leave(this)
        return true
      }
      const clearBar = this.data.storyBarTitle ? { storyBarTitle: '' } : {}
      if (this._readBack) this.setData({ 'chapterPick.show': false, chapterGameAnchor: '', ...clearBar }, () => this.setData({ chapterGameAnchor: 'chapter-cur' }))
      else this.setData({ 'chapterPick.show': false, ...clearBar })   // 就在这一章里：只关弹窗，不跳回章首（业主 1.06）
      this._readBack = false
      return true
    }
    const folded = (this.data.chapterPrior || []).find((c) => sameId(c.id, card.id) && c.fold)
    if (folded) { this._priorOpen = Object.assign({}, this._priorOpen, { [String(card.id)]: 1 }); this._syncPrior(false); if (this._dice) this._dice.paint(); if (this._leadLay) this._leadLay() }   // r17-L07:从章节目录跳回收起的章 = 先铺开
    this._readPoint = null
    this._pickId = card.id
    this._pickTouch = this._storyTouchAt
    this._readBack = true   // 从列表去看了前面的章：再点正在走的这章就带回来
    const barPatch = dice ? { storyBarTitle: storyPrint.text(card.title || card.name || '') } : {}
    this.setData({ 'chapterPick.show': false, chapterGameAnchor: '', ...barPatch }, () => this._landAt('chapter-prior-' + card.id))   // 前几章:章名落在顶栏下
    return true
  },
  /** 落到当前章章名(前几章铺在上面时,开页 / 换章不能停在第 1 章) */
  _landCurrent() {
    if (!(this.data.chapterPrior || []).length) return
    const aim = (id) => this.setData({ chapterGameAnchor: '' }, () => this.setData({ chapterGameAnchor: id })), go = (id) => (this._storySlip ? this._storySlip(() => aim(id), 300) : aim(id))   // 掷完接着换章：列表还锁着，不放开对不准
    go('chapter-cur')
    if (!this.data.sky || !(this.data.dice || {}).on) return
    // Skyline 的列表不排屏外的行，里层那个锚点找不到就原地不动：没动过就先滚到那一行，再对准；玩家碰过就不抢
    const t0 = Date.now(), id = String((this.data.chapter || {}).id), tries = ['chapter-cur-li', 'chapter-cur', 'chapter-cur-li', 'chapter-cur']
    clearTimeout(this._landT)
    let moved = false
    const again = () => {
      if (this._playDisposed || !tries.length || (this._storyTouchAt || 0) > t0 || String((this.data.chapter || {}).id) !== id) return
      if ((this._storyTop || 0) > 40) { if (!moved) return; go('chapter-cur'); return }
      const at = tries.shift(); moved = at === 'chapter-cur-li'
      go(at); this._landT = setTimeout(again, 320)
    }
    this._landT = setTimeout(again, 320)
  },
  /** 滚到某一段:让它落在顶栏 / 罗盘之下(chrome.contentTop + 一档),量不到就退回 scroll-into-view */
  _landAt(anchor, landed) {
    const fallback = () => this.setData({ chapterGameAnchor: anchor }, landed)
    if (typeof this.createSelectorQuery !== 'function') { fallback(); return }
    // Skyline:故事流 type="list" 里不在屏的段不渲染,boundingClientRect 永不回调(真机 z30/z31「不能立即回调」)→ 直接 scroll-into-view。
    // 玩法正开着时不抢:内嵌玩法自己对准 chapter-kit-<id>(kit-aim 换了锚点就放弃,这里再设续读锚点会把玩家带回原段落)
    if (this.data.sky) { if (!(this.data.advancedPlay && this.data.advancedPlay.show)) this.setData({ landFor: anchor, landTop: this.data.modern && !this.data.carol ? Math.round(wx.getWindowInfo().windowWidth * 315.38 / 750) : 0, chapterGameAnchor: anchor }, landed); return }   // 让出顶栏交给 scroll-into-view-offset；掷骰样式多一行 2/7 和背包，让到 .chfull__pad 那么高，章名才不被渐隐盖住
    this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, scrollOffset: true }).select('#' + anchor).boundingClientRect().exec((res) => {
      const box = res && res[0]
      const el = res && res[1]
      if (!box || !el || !box.node || typeof box.node.scrollTo !== 'function') { fallback(); return }
      this._p346?.('land',box.scrollTop,el.top)
      box.node.scrollTo({ top: landTop(box, el, (this.data.chrome || {}).contentTop), animated: false })
      if (landed) landed()
    })
  },
}

module.exports = { storyGrid, storyAlbum, saidParas, sayOnce, mineMap, noteMine, kitMine, priorCards, chapterItems, priorView, hasUnfinishedStop, landTop, chapterStarted, seen, markSeen, picSeen, markPic, itemAt, readMax, noteRead, methods }
