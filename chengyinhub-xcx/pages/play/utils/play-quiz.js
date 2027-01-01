'use strict'
// 新版剧情选择留在正文（quiz: 'told'），其余题面走 playrun/components/q-shell。
// 这一半定接不接、什么时候开、退回去；打开以后的事在分包 playrun/story/quiz.js，跟题壳一起取（pages/play 快满了）。
// 只换画面：作答仍经 onPlayKitAction，判题和接口不变。新题面起不来就把同一个 kit 还给现有面板。
//   playKit.quiz  'on' 新题面接着 | 'wait' 先不出（取分包、等玩家读完、等骰子那一场演完）| 空 = 现有面板
//   quiz          { show 页面根上那一个开着, lock 正文不让滚, veil 正文收起（ms 毫秒淡掉，第 lo 到 hi 段一下子收）, fold 正往回收, kept 收回去过、外壳留着, data 给外壳的 }
const { TYPE_OF, pickPlayKit } = require('./playkit-view.js')
const { qaOptions, stripLeadingHandMark } = require('./playkit-questo.js')
const { mineMap, saidParas } = require('./story-continuous.js')
const { doneStopCard, compassView } = require('./flow-walk.js')
const entry = require('./dice-question-entry.js')
const { untilLeft } = require('./play-boot.js')
const storyResume = require('./story-resume.js')
const cyModal = require('../../../utils/modal.js')
const cyToast = require('../../../utils/toast.js')
const { canContinue, feedbackWritable } = require('./playkit-r5-segments.js')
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

const { key: historyKey, scope: historyScope } = require('./play-history.js')
const { id: exactId, integer } = require('./orient-score-view.js')
const { toTimestamp } = require('../../../utils/datetime.js')
const { onIdentityChange, isLocalFile } = require('../../../utils/identity-sync.js')
const { normalizeRouteState, ROUTE_MODE_BRANCH } = require('./play-route-state.js')
const record = (o, keys) => o && Object.getPrototypeOf(o) === Object.prototype && Object.keys(o).every(k => keys.includes(k))
const list = a => Array.isArray(a) && a.length > 0 && Object.keys(a).length === a.length
const text = v => typeof v === 'string' && v.trim().length > 0
const distinct = ids => list(ids) && ids.every(text) && new Set(ids).size === ids.length
// 仅使用已授权的选项图。沿用原题的地址解析和资源域名检查，不预取或缓存。
function reviewImage(image) {
  if (!text(image) || /[\\\s#]|\.\.|%(?:2e|5c)/i.test(image) || /%2f/i.test(image.split('?')[0])) return ''
  const profile = /^\/profile\/upload\/\d{4}\/\d\d\/\d\d\/[\w-]+\.(?:png|jpe?g)$/
  const config = require('../../../utils/config.js')
  const local = profile.test(image)
  if (!local) {
    const oss = /^https:\/\/[\w.-]+\/upload\/[a-f0-9]{32}\.(?:png|jpe?g)(?:\?[\w%+&=./~-]+)?$/
    if (!config.isTrustedAssetUrl(image)) return ''
    if (image.startsWith(config.apiBaseUrl + '/')) {
      if (!profile.test(image.slice(config.apiBaseUrl.length))) return ''
    } else if (!oss.test(image) || !/\.oss-[\w-]+\.aliyuncs\.com\//.test(image)) return ''
  }
  try {
    const app = typeof getApp === 'function' && getApp()
    const resolve = app && typeof app.getImgUrl === 'function' && app.getImgUrl.bind(app)
    if (!local && !resolve) return ''
    return qaOptions([{ img: image }], resolve || null)[0].img === image ? image : ''
  } catch (_) { return '' }
}
const fields = {
  choice: ['options'], image: ['options'], spell: ['slots', 'candidates'], order: ['items'],
  match: ['left', 'right'], sorting: ['bins', 'items'], story: ['step', 'options', 'steps'],
}

// 只投影屏幕上的字和位置。快照中的字符串不参与样式、事件名或更新路径。
function finalFrame(review, look) {
  if (!record(review, ['kind', 'resultText', 'question', 'selection'])) return
  const { kind, resultText, question: q, selection: s } = review
  if (!text(resultText) || !text(kind) || !Object.prototype.hasOwnProperty.call(fields, kind) || !q) return
  const extra = kind === 'choice' && q.variant === 'table' ? ['columns', 'rows'] : []
  if (kind === 'choice' || kind === 'image') extra.push('image')
  if (!record(q, ['text', 'variant', ...fields[kind], ...extra]) || !text(q.text)) return
  const type = kind === 'choice' ? (q.variant === 'table' ? 'table' : 'image' in q ? 'choice' : ['stardust', 'survival'].includes(look) ? 'choice-dot' : 'choice') : kind
  if ('variant' in q && q.variant !== type) return
  const used = new Set()
  function rows(a, slot, photo) {
    return list(a) && a.every(x => {
      if (!record(x, photo ? ['id', 'text', 'image'] : ['id', 'text']) || !text(x.id) || used.has(x.id)) return false
      used.add(x.id)
      return (text(x.text) || (slot || photo) && x.text === '') && (!photo || text(x.image))
    })
  }
  const find = (a, id) => a.find(x => x.id === id)
  const subset = (a, ids) => distinct(ids) && ids.every(id => find(a, id))
  const out = { type, text: q.text }
  if (kind === 'choice' || kind === 'image') {
    const photo = kind === 'image'
    if ('image' in q) {
      out.image = reviewImage(q.image)
      if (!out.image) return
    }
    if (!rows(q.options, false, photo) || q.options.length < 2 || photo && q.options.length > 4
      || !record(s, ['ids']) || !subset(q.options, s.ids)) return
    out.rows = q.options.map(x => ({ id: x.id, text: x.text, on: s.ids.includes(x.id), image: photo ? reviewImage(x.image) : '' }))
    if (photo && out.rows.some(x => !x.image)) return
    if (type === 'table') {
      const { columns, rows } = q
      if (s.ids.length !== 1 || !list(columns) || columns.length < 2 || !columns.every(text)
        || !list(rows) || rows.length !== out.rows.length) return
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        if (!record(r, ['id', 'cells']) || r.id !== out.rows[i].id || !list(r.cells)
          || r.cells.length !== columns.length || !r.cells.every(c => typeof c === 'string')) return
        out.rows[i].cells = r.cells.slice()
      }
      out.columns = columns.slice()
    }
  } else if (kind === 'spell') {
    if (!rows(q.slots, true) || !rows(q.candidates) || !record(s, ['picks']) || !subset(q.candidates, s.picks)
      || q.slots.filter(x => x.text === '').length !== s.picks.length) return
    let i = 0
    out.rows = q.slots.map(x => {
      const pick = x.text ? null : find(q.candidates, s.picks[i++])
      return { id: x.id, text: x.text || pick.text, pick: pick && pick.id, on: !!pick }
    })
    out.text = ''
    out.rtl = /从右[往向]左/.test(q.text) && !out.rows.some(x => /^[\x21-\x7e]+$/.test(x.text))
  } else if (kind === 'order') {
    if (!rows(q.items) || q.items.length < 2 || !record(s, ['order']) || !subset(q.items, s.order) || s.order.length !== q.items.length) return
    out.rows = s.order.map(id => find(q.items, id))
  } else if (kind === 'match') {
    if (!rows(q.left) || q.left.length < 2 || !rows(q.right) || !record(s, ['pairs']) || !list(s.pairs)
      || s.pairs.length !== q.left.length || !s.pairs.every(p => list(p) && p.length === 2)
      || !subset(q.left, s.pairs.map(p => p[0])) || !subset(q.right, s.pairs.map(p => p[1]))) return
    out.rows = q.left.map(x => {
      const right = find(q.right, s.pairs.find(p => p[0] === x.id)[1])
      return { id: x.id, text: x.text, right: right.text, rightId: right.id }
    })
    out.extra = q.right.filter(x => !s.pairs.some(p => p[1] === x.id))
  } else if (kind === 'sorting') {
    if (!rows(q.bins) || q.bins.length < 2 || !rows(q.items) || !record(s, ['placement']) || !list(s.placement)
      || !s.placement.every(p => record(p, ['binId', 'ids']) && Array.isArray(p.ids))
      || !subset(q.bins, s.placement.map(p => p.binId)) || s.placement.length !== q.bins.length) return
    const ids = [].concat(...s.placement.map(p => p.ids))
    if (!subset(q.items, ids) || ids.length !== q.items.length) return
    if (q.bins.length === 2) out.sequence = q.items.map(x => x.id)
    out.rows = q.bins.map(b => ({ id: b.id, text: b.text, items: s.placement.find(p => p.binId === b.id).ids.map(id => find(q.items, id)) }))
  } else {
    const multi = 'steps' in q, steps = multi ? q.steps : [{ step: q.step, text: q.text, options: q.options }]
    if (!record(s, ['ids']) || !list(s.ids) || !list(steps) || steps.length !== s.ids.length
      || !steps.every((x, i) => record(x, ['step', 'text', 'options']) && text(x.step) && text(x.text) && rows(x.options) && find(x.options, s.ids[i]))
      || !distinct(steps.map(x => x.step))) return
    if (multi && ('step' in q || 'options' in q)) {
      const current = steps.find(x => x.step === q.step)
      if (!current || JSON.stringify(q.options) !== JSON.stringify(current.options)) return
    }
    out.rows = steps.map((x, i) => ({ id: x.step, text: multi ? x.text : '',
      options: x.options.map(o => ({ id: o.id, text: o.text, on: o.id === s.ids[i] })) }))
  }
  return out
}

// 正文保持挂载和原滚动位置。回看内容自适应高度，返回始终在滚动区外。
// 普通主题没有骰局。只认本次在线外观与宿主解析的一致结果，不能靠默认星尘放行。
function reviewTheme(page, response) {
  const { dice, lookOn } = page.data, current = page._look
  if (!dice || typeof dice.on !== 'boolean' || current?.legacy || lookOn === false || lookOn && !current) return
  const on = dice.on
  if (!on && (!current || lookOn !== true || page._plain || page._diceStage)) return
  const look = on ? dice.look : str(current.style).toLowerCase()
  const pal = on ? dice.pal : str(current.palette || 'default').toLowerCase()
  if (!['paper', 'cyber', 'survival', 'stardust'].includes(look) || !['default', 'blue', 'white', 'yellow', 'red'].includes(pal)) return
  if (current && (!!current.dice !== on || current.style !== look.toUpperCase()
    || (current.palette || 'DEFAULT') !== pal.toUpperCase())) return
  if (response) {
    if (on ? response.diceRun?.enabled !== true : response.diceRun != null) return
    let raw = response.look
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw) } catch (_) { return }
    }
    if (current || 'look' in response) {
      const palette = raw?.palette ?? 'default'
      if (!text(raw?.style) || raw.style.toLowerCase() !== look || !text(palette) || palette.toLowerCase() !== pal) return
    }
  }
  return { look, pal, dice: on }
}

// 选字的 resultText 是卡片上的答案。只从同一份已核验节点取作者完成句。
function spellFeedback(n) {
  if (n.diceReview.kind !== 'spell') return ''
  const line = [n.feedbackText, n._heldPass, n.passText].find(text)
  return line ? stripLeadingHandMark(line.trim()) : ''
}

// 临时成品跟随这次答对的回复，不写入页面节点、历史或缓存。
const spellPrints = new WeakMap()
function spellKey(page) {
  const pin = page._historyConfigPin, theme = reviewTheme(page)
  if (pin && theme && page._playLoginContext && pin.key && pin.version) {
    return JSON.stringify([pin.key, pin.version, page._playLoginContext.generation, theme])
  }
}

function fitFrame(f, d, theme) {
  const win = wx.getWindowInfo()
  const top = Number((d.chrome || {}).backMid) + (theme.dice ? Number(d.dice.row || 0) : 0)
  const height = Math.min(win.windowHeight, (win.safeArea || {}).bottom || win.windowHeight) - top - 32
  if (!(height > 0 && win.windowWidth > 0 && top >= 22)) return false
  f.top = top
  f.width = win.windowWidth
  f.height = height
  Object.assign(f, theme)
  f.box = 'position:absolute;left:0;right:0;top:' + (top + 32) + 'px;height:' + height + 'px;word-break:break-all;'
  return true
}

function reviewScope(page, topic, route, runKey, theme = reviewTheme(page)) {
  const d = page.data, login = page._playLoginContext
  if (!theme || page._revokedReviewLoad === page._playLoadEpoch
    || require('../../../utils/xmas-gate.js').isCarol(topic)
    || d.isMock || d.isPreview || d.carol || page._playDisposed || page._themeHidden || page._routeOfflineCopy
    || d.routeCopy || d.netOff || page._netTypeOff || !exactId(page._playOwner) || !login || !text(login.generation)
    || typeof page._isPlayAccountCurrent !== 'function' || !page._isPlayAccountCurrent()
    || typeof page._capturePlayLoginContext !== 'function' || login.generation !== (page._capturePlayLoginContext() || {}).generation
    || !exactId(topic) || !route || !exactId(route.sessionId) || exactId(runKey) !== exactId(route.sessionId)
    || !['ACTIVE', 'COMPLETED'].includes(route.status) || !Number.isSafeInteger(route.version)
    || route.version < 0 || !page._playLoadEpoch) return ''
  return JSON.stringify([page._playOwner, login.generation, page._playLoadEpoch, str(d.activityId), str(topic),
    str(route.sessionId), route.version, route.status, theme])
}

const reading = d => d && ['story', 'read', 'off'].includes(d.scene)
function reviewRun(page) {
  return page._plain ? page._plain.run : page._diceStage?.data?.run
}
function currentReview(page, binding = false) {
  const d = page.data, route = page._routeState, scope = page._reviewScope
  const run = reviewRun(page)
  return scope && scope.key === reviewScope(page, d.topicId, route, page._serverRunKey)
    && (!('configVersion' in route) || route.configVersion === scope.config)
    && page._offlineReviewLoad !== page._playLoadEpoch
    && page._historyConfigPin === scope.pin && scope.pin.loadEpoch === page._playLoadEpoch
    && scope.pin.key === scope.historyKey && scope.pin.version === scope.config
    && exactId(d.routeSessionId) === exactId(route.sessionId)
    && (!scope.stage || scope.stage === (page._plain || page._diceStage))
    && (!scope.theme.dice || (run ? run.enabled === true && exactId(run.sessionId) === exactId(route.sessionId)
      && Number.isSafeInteger(run.stateVersion) && run.stateVersion === route.version
      : binding && !scope.stage))
    && !d.storyOffline && !d.storyExpired && page._playable !== false && Date.now() < scope.until
    && (!scope.pass || scope.pass === toTimestamp(page._passExpiresAt))
    && (!page._passExpiresAt || toTimestamp(page._passExpiresAt) >= scope.until)
}
function canShowReview(page) {
  const d = page.data, quiz = d.quiz || {}, kit = d.playKit || {}
  return d.chapterFull && !d.storyMap && (!d.dice.on || reading(d.dice)) && !d.dice.lost && !d.dice.veil && !d.dice.slip
    && !page._quizNow && !quiz.data && !quiz.kept && !quiz.show && !quiz.fold && !quiz.lock
    && !kit.show && !kit.quiz && !(d.advancedPlay || {}).show && !(d.chapterGate || {}).show
}
function eligible(n) {
  return n && exactId(n.nodeId) && n.done === true && n.locked === false && toTimestamp(n.doneAt) > 0
    && !n.skipped && !n.revealed && !n.exhausted && !n.expired && !n.visitedByTeam && !n.completedByTeam
    && !n.history && !n.paused && (n.completionMode == null || n.completionMode === '' || n.completionMode === 'SOLVED')
}
function completedHere(route, id) {
  const state = (route.nodeStates || {})[id]
  return state === 'COMPLETED' || state == null && route.routeMode !== ROUTE_MODE_BRANCH
}
// 原引用仍可能被原地改写。只在原凭据里保留内容摘要。
function reviewDigest(review) {
  try { return require('../../../utils/verification-readback.js').sha256(JSON.stringify(review)) }
  catch (_) { return '' }
}
function acceptsKind(n, kind) {
  const qa = n.advancedConfig?.qa
  if (qa?.enabled && qa.judge !== false && String(qa.mode).toUpperCase() === 'PICK') {
    return kind === 'choice' || kind === 'image'
  }
  return true
}
function liveReviewNode(page, id) {
  const d = page.data, route = page._routeState
  const all = (d.nodes || []).filter(n => n && exactId(n.nodeId) === id), n = all[0]
  if (all.length !== 1 || !eligible(n) || n.routeNodeState && n.routeNodeState !== 'COMPLETED'
    || !completedHere(route, id)) return
  const catalog = (page._routeNodeCatalog || []).filter(x => x && exactId(x.nodeId) === id)
  const original = catalog[0], summary = n.diceReview
  const proof = original && page._reviewScope.proofs.get(original.diceReview)
  if (!proof || proof.id !== id || proof.at !== toTimestamp(n.doneAt) || !eligible(original) || original.doneAt !== n.doneAt
    || catalog.length !== 1 || proof.chapter !== exactId(n.chapterId) || proof.chapter !== exactId(original.chapterId)
    || !record(summary, ['kind', 'resultText']) || summary.kind !== original.diceReview.kind
    || summary.resultText !== original.diceReview.resultText || !acceptsKind(original, summary.kind)
    || proof.digest !== reviewDigest(original.diceReview)) return
  return original
}
// 旧章只认本次在线返回并已投影的那一个对象，不能用旧章的故事覆盖本题。
function reviewNode(page, id) {
  const scope = page._reviewScope, live = liveReviewNode(page, id)
  if (live) return live
  const h = scope.history
  if (!h || h.configVersion !== scope.config || !pinned(page, h) || h !== page._currentCompletedHistory() || h.nodes !== page._historyNodes
    || scope.read !== page._historyReadGeneration || !completedHere(page._routeState, id)) return
  const current = (page.data.nodes || []).filter(n => n && exactId(n.nodeId) === id)
  const catalog = (page._routeNodeCatalog || []).filter(n => n && exactId(n.nodeId) === id)
  const node = h.nodes.find(n => exactId(n.nodeId) === id)
  const proof = node && scope.earned.get(node.diceReview)
  if (!proof || proof.id !== id || proof.chapter !== exactId(node.chapterId)
    || node.readOnly !== true || node.history !== true || node.done !== true) return
  // 同站先选剧情再答题时，旧剧情不能替后题作证。
  if (current.length > 1 || catalog.length > 1 || current.concat(catalog).some(n =>
    n.diceReview || !eligible(n) || exactId(n.chapterId) !== proof.chapter || !acceptsKind(n, node.diceReview.kind))) return
  if (proof.digest === reviewDigest(node.diceReview)) return node
}

function online(d, options) {
  return record(options, ['trusted']) && options.trusted === true && d && typeof d === 'object'
    && !('savedAt' in d) && !d.offlineCopy && !d.routeCopy && !d._routeOfflineCopy
}

function pinned(page, h) {
  const pin = page._historyConfigPin
  return pin && pin.key === historyKey(h) && pin.version === h.configVersion && !!exactId(h.configVersion)
}

function bindHistory(page, d, h, options) {
  page._clearDiceHistoryReview()
  const scope = page._reviewScope
  if (!online(d, options) || !scope || !h || !Array.isArray(d.nodes) || !Array.isArray(h.nodes)
    || !Number.isSafeInteger(page._historyReadGeneration) || !page._historyReadGeneration
    || d.readOnly !== true || !pinned(page, h) || h.configVersion !== d.configVersion
    || ![d.routeSessionId, d.activityId, d.topicId, d.configVersion].every(text)
    || scope.config !== h.configVersion || d.status === 'ENDED' || d.status === 'STATUS_ENDED'
    || h.owner !== exactId(page._playOwner) || h.routeSessionId !== exactId(d.routeSessionId)
    || h.routeSessionId !== exactId(page._serverRunKey) || h.topicId !== exactId(d.topicId)
    || h.topicId !== exactId(page.data.topicId) || h.activityId !== integer(d.activityId)
    || h.activityId !== integer(page.data.activityId || 0) || page._historyNodes !== h.nodes
    || typeof page._currentCompletedHistory !== 'function' || page._currentCompletedHistory() !== h
    || !currentReview(page, true)) return false
  const earned = new WeakMap()
  let hasHistory = false
  for (const raw of d.nodes) {
    const id = raw && exactId(raw.nodeId)
    if (!id || !raw.diceReview || raw.history !== true || raw.done !== true || raw.locked
      || raw.skipped || raw.exhausted || raw.revealed || raw.completedByTeam || raw.visitedByTeam || raw.expired
      || raw.completionMode && raw.completionMode !== 'SOLVED'
      || d.nodes.filter(n => n && exactId(n.nodeId) === id).length !== 1
      || !finalFrame(raw.diceReview, scope.theme.look)) continue
    const node = h.nodes.find(n => n.nodeId === id)
    if (node && node.diceReview === raw.diceReview && exactId(raw.chapterId) && node.chapterId === exactId(raw.chapterId)) {
      const digest = reviewDigest(raw.diceReview)
      if (!digest) continue
      earned.set(node.diceReview, { id, chapter: node.chapterId, digest, feedback: spellFeedback(raw) })
      hasHistory = true
    }
  }
  scope.history = h
  scope.read = page._historyReadGeneration
  scope.earned = earned
  scope.hasHistory = hasHistory
  if (hasHistory && typeof page._refreshDiceReviewCards === 'function') armExpiry(page, scope)
  return true
}

// 先验原回包，映射后才核页面的场次字段。弱引用只绑定原对象与完成记录，不另存题面。
function projectReviews(page, nodes, d, options) {
  page._clearDiceReview()
  if (!online(d, options) || nodes !== d.nodes || !Array.isArray(nodes)
    || d.leadSpectator || d.registered !== true || d.playable !== true
    || typeof page._routeStateVersionKnown !== 'function' || typeof page._acceptRouteStateProjection !== 'function'
    || !page._routeStateVersionKnown(d.routeState) || !page._acceptRouteStateProjection(d.routeState)) return
  const theme = reviewTheme(page, d)
  if (!theme) return
  const route = normalizeRouteState(d.routeState), key = reviewScope(page, d.topicId, route, d.runKey, theme)
  const pass = d.selfPlay ? toTimestamp(d.expiresAt) : 0
  const until = Math.min(d.selfPlay ? pass : toTimestamp(d.playUntil),
    ...[d.expiresAt, d.playUntil].filter(v => v != null).map(toTimestamp))
  if (!key || !Number.isSafeInteger(until) || until <= Date.now()) return
  let input = d.routeState
  if (typeof input === 'string') {
    try { input = JSON.parse(input) } catch (_) { return }
  }
  if (!input || integer(input.version) !== String(route.version)
    || d.activityId != null && integer(d.activityId) !== integer(page.data.activityId || 0)) return
  const config = input.configVersion
  const pin = page._historyConfigPin
  const binding = historyKey(historyScope(page._playOwner, page.data.activityId, d.topicId, route.sessionId))
  if (!text(config) || !exactId(config) || !pin || !binding || pin.key !== binding || pin.version !== config
    || pin.loadEpoch !== page._playLoadEpoch || page._offlineReviewLoad === page._playLoadEpoch) return
  let any = false
  const proofs = new WeakMap()
  for (const n of nodes) {
    if (!eligible(n) || !completedHere(route, n.nodeId) || !Object.prototype.hasOwnProperty.call(n, 'diceReview')
      || !finalFrame(n.diceReview, theme.look)
      || nodes.filter(x => x && str(x.nodeId) === str(n.nodeId)).length !== 1) continue
    const chapter = exactId(n.chapterId)
    const digest = reviewDigest(n.diceReview)
    if (!chapter || !digest) continue
    proofs.set(n.diceReview, { id: exactId(n.nodeId), chapter, at: toTimestamp(n.doneAt), digest, feedback: spellFeedback(n) })
    any = true
  }
  if (!any && nodes.some(n => n && n.diceReview)) return
  page._reviewScope = { key, theme, proofs, until, pass, config, pin, historyKey: binding, any, off: onIdentityChange(event => {
    if (event.scope === 'session-cleared') page._clearDiceReview()
    else page._checkDiceReview()
  }) }
  if (any && typeof page._refreshDiceReviewCards === 'function') armExpiry(page, page._reviewScope)
}

function refreshCards(page) {
  if (page._playDisposed || page._refreshingReviews || typeof page._refreshDiceReviewCards !== 'function') return
  page._refreshingReviews = true
  // 权限和画面已同步撤下。同一轮只重绘一次，等 onUnload 标明页面已卸载。
  Promise.resolve().then(() => {
    try {
      if (!page._playDisposed) page._refreshDiceReviewCards()
    } finally { page._refreshingReviews = false }
  })
}

// 同一份授权只留一个回调。长于平台上限时，到段末再按原期限计算。
function armExpiry(page, scope) {
  if (scope.revoke) return
  const revoke = () => {
    if (scope !== page._reviewScope || scope.revoke !== revoke) return
    const left = scope.until - Date.now()
    if (left <= 0 || !currentReview(page, true)) return page._clearDiceReview()
    scope.expiry = setTimeout(revoke, Math.min(left, 2147483647))
  }
  scope.revoke = revoke
  scope.expiry = setTimeout(revoke, Math.min(scope.until - Date.now(), 2147483647))
}

// 迟到的点击和淡出回调不能跨章、换局或替别人落笔。
// 短暂切后台只作废在途请求，没有重载这一章；真正重新加载时才换选择的归属。
function toldKey(page, id, load = page._playLoadStarted ?? page._playLoadEpoch) {
  const d = page.data
  return JSON.stringify([load, page._playOwner, page._playLoginContext?.generation,
    d.topicId, d.activityId, d.routeSessionId, d.chapter?.id, id])
}
function toldScope(page, id, hold = false) {
  const d = page.data, r = page._routeState, n = d.nodes?.find(x => str(x.nodeId) === id)
  if (!d.modern || d.carol || d.isPreview || d.isMock ||
      !d.chapterFull || d.storyMap || d.chapterGate?.show || d.lead?.ended || d.leadSpectator || page._playDisposed || page._themeHidden ||
      page._chapterReadCursor || page._chapterTrailNext || page._routeOfflineCopy || d.routeCopy ||
      d.storyExpired || d.storyOffline || !hold && (d.netOff || page._netTypeOff) || page._playable === false ||
      page._passExpiresAt && toTimestamp(page._passExpiresAt) <= Date.now() ||
      !n || n.done || n.locked || n.playable === false || n.history || n.readOnly || n.paused || n.skipped || n.expired || n.ahead ||
      str(n.chapterId) !== str(d.chapter?.id) || str(d.nextNode?.nodeId) !== id ||
      !r || r.status !== 'ACTIVE' || !exactId(r.sessionId) || str(r.sessionId) !== str(d.routeSessionId) ||
      page._routeInteractionBlocked() || page._leadHolds(n.chapterId) || page._sheetFacts(n).ahead || !page._isPlayAccountCurrent()) return ''
  return toldKey(page, id)
}

function reviewReady(page) {
  return !!page._reviewScope && currentReview(page) && canShowReview(page)
    && !page.data.diceReview && !page.data.dice.lock && !page._reviewScope.pending
}

// 写成 const 对象再返回：台账、处理器门禁只扫 `const X = {` 的键
function methods(req) {
  const m = {
  /* ---------- 分包 ---------- */
  _quizBoot(nodes, response, options) {
    projectReviews(this, nodes, response, options)
    const fetch = !this.data.isMock && hasQuiz(nodes)
    // 回看权限当场核；题面预取让给第一屏。真要开题时 _quizFetch 仍可直接取。
    this._quizAfterRead = fetch && this.data.dice?.on && this.data.order !== 'read'
    if (fetch && !this._quizAfterRead) this._quizFetch()
  },
  _bindDiceHistoryReview(raw, history, options) {
    return bindHistory(this, raw, history, options)
  },
  _clearDiceHistoryReview() {
    const scope = this._reviewScope
    if (!scope || !scope.history) return
    const changed = scope.hasHistory
    scope.hasHistory = false
    scope.history = scope.earned = null
    if (scope.fromHistory) this.onCloseDiceReview()
    if (!scope.any) { clearTimeout(scope.expiry); scope.expiry = scope.revoke = null }
    if (changed) refreshCards(this)
  },
  _clearDiceReview() {
    const scope = this._reviewScope
    this._reviewScope = null
    if (scope) { scope.pending = null; clearTimeout(scope.expiry); if (scope.off) scope.off() }
    if (this.data.diceReview) this.onCloseDiceReview()
    if (scope && (scope.any || scope.hasHistory)) refreshCards(this)
  },
  _checkDiceReview() {
    const frame = this.data.diceReview
    const scope = this._reviewScope
    if (!scope) return false
    // 首包先于场景挂载。没有场次可核时不能开，已展示或已绑定的场景消失时立即撤。
    if (scope.theme.dice && !scope.stage && !frame && !scope.pending && !reviewRun(this) && currentReview(this, true)) return false
    if (!currentReview(this) || frame && reviewNode(this, frame.nodeId)?.diceReview !== scope.shown) {
      this._clearDiceReview()
      return false
    }
    scope.stage = this._plain || this._diceStage
    if (frame && !canShowReview(this)) this.onCloseDiceReview()
    return true
  },
  _keepSpellReview(q, p) {
    if (p.kind !== 'spell' || !passed(q.kit) || this.data.carol || this.data.isPreview || this.data.isMock) return
    const key = spellKey(this), said = this._quizSaid?.[q.nodeId]
    if (!key || !said) return
    const at = q.read?.at
    const shot = text(p.image) && isLocalFile(p.image) && Number.isFinite(at?.w) && at.w > 0 && Number.isFinite(at.h) && at.h > 0
      ? { src: p.image, w: at.w, h: at.h } : null
    spellPrints.set(said, { key, shot, feedback: text(p.text) ? p.text : '' })
  },
  _canDiceReview(nodeId) {
    const id = exactId(nodeId)
    if (!id || !reviewReady(this)) return false
    const n = reviewNode(this, id)
    const theme = this._reviewScope.theme
    const frame = n && finalFrame(n.diceReview, theme.look)
    return !!frame && fitFrame(frame, this.data, theme)
  },
  _openDiceReview(nodeId) {
    const d = this.data, id = exactId(nodeId)
    if (!id || !this._checkDiceReview() || !reviewReady(this)) return false
    const scope = this._reviewScope, n = reviewNode(this, id)
    if (!n) return false
    const frame = finalFrame(n.diceReview, scope.theme.look)
    if (!frame || !fitFrame(frame, d, scope.theme)) return false
    scope.fromHistory = n.history === true
    frame.nodeId = id
    if (frame.type === 'spell') {
      const proof = (scope.fromHistory ? scope.earned : scope.proofs).get(n.diceReview)
      const saved = spellPrints.get(this._quizSaid?.[id])
      const live = saved && saved.key === spellKey(this) ? saved : null
      frame.text = live?.feedback || proof.feedback
      if (live?.shot) frame.shot = live.shot
    }
    // 下一拍显示前重验，期间换号、切后台、换局或开题都不能把旧画面带回来。
    const show = () => {
      if (scope !== this._reviewScope || scope.pending !== show) return
      scope.pending = null
      if (!this._checkDiceReview() || !canShowReview(this) || this.data.dice.lock) return
      const now = reviewNode(this, id)
      if (!now || now.diceReview !== n.diceReview) return
      scope.shown = now.diceReview
      armExpiry(this, scope)
      if (frame.dice) require('./dice-frame.js').clear(this)
      this.setData(frame.dice ? { diceReview: frame, 'dice.lock': true } : { diceReview: frame })
    }
    scope.pending = show
    wx.nextTick(show)
    return true
  },
  onCloseDiceReview(event) {
    if (event && event.detail && event.detail.hidden === true) return this._clearDiceReview()
    const scope = this._reviewScope
    if (!this.data.diceReview && !scope?.pending) return
    if (scope) {
      clearTimeout(scope.expiry)
      scope.expiry = scope.pending = scope.revoke = scope.shown = null
      scope.fromHistory = false
    }
    const closing = this.data.diceReview
    if (closing) {
      const d = this.data.dice
      this.setData(Object.assign({ diceReview: null }, closing.dice && reading(d) && d.on && !d.veil && !this._quizNow ? { 'dice.lock': false } : {}), () => this._returnQuizPet())
    }
    if (!scope) return
    if (!currentReview(this, true)) return this._clearDiceReview()
    if ((scope.any || scope.hasHistory) && typeof this._refreshDiceReviewCards === 'function') armExpiry(this, scope)
    // 回看期间旧章可能已重铺，解锁后按最新资格合并刷新。
    if (closing && reviewReady(this)) refreshCards(this)
  },
  /** false = 这台手机取不了分包，马上用现有面板 */
  _quizFetch() {
    if (this._quizC || this._quizP) return true
    const fail = () => { this._quizP = null; if (this._quizHeld && !this._playDisposed) { this._quizOld = this._quizHeld; this._quizAgain() } }   // 正等着它的那一站马上用现有面板
    try {
      this._quizP = Promise.all([require.async('../../playrun/components/q-shell/contract.js'), require.async('../../playrun/story/quiz.js')]).then(([c, live]) => {
        Object.assign(this, entry.bind(live.methods({ untilLeft, passed, lookOf, mineMap, req, compassView, opts: qaOptions, resume: storyResume, isStaleFix, stamp, done: (view) => canContinue(view) && passed(pickPlayKit(view, new Date())) }), req)); this._quizC = c; this._quizP = null
        if (this._playDisposed || this._playLeft) return
        // 正文先铺时用的是占位方法。分包到后按当前局重新核对欠交站，再预取题图。
        if (this.data.chapterFull) this._quizNodes(this.data.nodes || [])
        this._quizAgain()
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
    if (this._reviewScope) this.onCloseDiceReview()
    const id = str(node.nodeId), now = this.data.advancedPlay || {}
    if (this.data.chapterParas?.some(p => p.told && str(p.nodeId) === id)) {
      if (!toldScope(this, id)) return true
      if (now.show) return true
      if (!this.data.dice.on) this._flowInlineOpen = id
    }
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
    // WebView 插入玩法、锁滚动后可能报 0。未答返回用插入前的读点。
    if (!this.data.sky) {
      const dice = this.data.dice
      const from = this._quizOrigin = { id, top, chapter: this.data.chapter?.id, pinned: dice.on && dice.seat?.see && dice.cards?.[id]?.goMap }
      if (this.createSelectorQuery) this._quizRects?.(['#nextSeat'], (box, [r]) => {
        if (from === this._quizOrigin && box) {
          // 查询迟于锁滚动时，用卡在正文里的位置换回点按时的屏幕坐标。
          if (!(from.top > 2)) from.top = box.scrollTop
          if (r?.height) from.y = r.top + box.scrollTop - from.top
        }
      })
    }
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
    if ((this.data.sky && this.data.dice.on || this._quizOrigin?.pinned) && this._quizWill(node)) this._seatLate = put; else put()
  },
  _quizSeatNow() { const put = this._seatLate; this._seatLate = null; if (put) put() },
  /** 玩法自己画的那张面板（留言这类没有题面的、一直没消息的）放出来 */
  _quizPanel() { this._quizSeatNow(); this._startOpened(); if ((this.data.dice || {}).on && (this.data.advancedPlay || {}).inline) this.setData({ 'advancedPlay.inline': false }) },

  /* ---------- 该不该接 ---------- */
  _quizKey(kit) { return [(this.data.advancedPlay.node || {}).nodeId, kit && kit.sessionId].map(str).join('|') },
  _quizRun() { return str((this._routeState || {}).sessionId) || 'one' },
  /** 这一站会由新题面接：它自己从正文里长出来，前面不盖外观转场（不然正读着就黑一下） */
  _quizWill(node) {
    if (node && this.data.chapterParas?.some(p => p.told && str(p.nodeId) === str(node.nodeId))) return true
    return !!this._quizC && !!node && !!node.advancedConfig && TYPES.some((t) => (node.advancedConfig[t] || {}).enabled)
  },
  _quizNode() { return str((this.data.advancedPlay.node || {}).nodeId) },
  _quizOn() { return !!(this.data.playKit || {}).quiz },
  /** 开了掷骰、题已经过了，只差服务器让往下走：停在做完那一屏等，多久都不出老面板 */
  _quizWaits() { const k = this.data.playKit || {}; return this._quizMine() && passed(k.kit) },
  // 剧情选择只换正文这一段。提交、幂等重发和未知结果回读都留给 advanced-game。
  onToldPick(e) {
    const { token, index } = e.currentTarget.dataset, p = this.data.playKit, k = p.kit, t = p.told
    if (!t || token !== t.token || !this.data.advancedPlay.show || this._quizNode() !== t.node ||
        this._toldScope !== toldScope(this, t.node, true) || k.type !== 'branch') return
    // 连点同一组选项也会触发 scroll-view 的 touchend，仍算这次选择。手滑没有 tap，照旧让给读者。
    this._toldTouch = this._storyTouchAt
    const game = this._advancedGameComponent(), g = game?.data, v = g?.state
    if (!v || !exactId(k.sessionId) || v.sessionId !== k.sessionId || integer(k.version) === '' ||
        v.nodeId != null && str(v.nodeId) !== t.node || g.loading || g.acting || g.readingBack ||
        g.unknown && !g.originalRetryable) return
    // 切到后台时淡出作废。回到原站再点，只回读已前进的会话，不重交。
    if (v.version !== k.version) {
      if (t.pick != null && Number(v.version) > Number(k.version)) game.refreshState()
      return
    }
    if (k.terminal) {
      if (k.canRetry && toldScope(this, t.node)) this.onPlayKitAction({ detail: { type: 'branch', action: 'retry' } })
      return
    }
    const o = k.options[index]
    if (!Number.isInteger(index) || !o?.id || t.pick != null && t.fail === k.failureSeq) return
    const writable = (kit, view) => {
      const branch = kit.feedback ? view.branch : view.playKit?.branch, step = branch?.currentStep
      return !kit.ended && kit.writable && !kit.terminal && kit.stepId === k.stepId &&
        (kit.feedback ? feedbackWritable(view, kit) : view.status === 'RUNNING') &&
        !(view.deadlineAt && Number(view.deadlineAt) <= Date.now() + (game._clockOffset || 0)) &&
        step && !branch.ended && branch.writable !== false && !step.terminal && step.id === kit.stepId &&
        kit.options?.[index]?.id === o.id && step.options?.[index]?.id === o.id
    }
    if (!writable(k, v)) return
    const ms = this.data.reducedMotion ? 0 : 380
    this.setData({ ...this._diceLook?.floor?.(), 'playKit.told': { ...t, pick: index, fail: k.failureSeq, until: Date.now() + ms, cut: !ms } })
    clearTimeout(this._quizT)
    if (ms) this._quizT = setTimeout(() => {
      const now = this.data.playKit
      if (now.told?.token === token && now.told.fail === now.kit.failureSeq && this._toldScope === toldScope(this, t.node))
        this.setData({ 'playKit.told.cut': true })
    }, ms)
    // 断网时只记本次点击。恢复后重验站点、会话和选项，发过的只能按原请求重交。
    clearTimeout(this._toldRetry)
    const active = this.data.advancedPlay, version = k.version
    const session = toldKey(this, t.node, this._playLoadStarted)
    const send = (sent, delay) => {
      const { told, kit } = this.data.playKit
      if (this._playDisposed || told?.token !== token || told.pick !== index || !this.data.advancedPlay.show ||
          active !== this.data.advancedPlay || session !== toldKey(this, t.node, this._playLoadStarted) ||
          game !== this._advancedGameComponent() ||
          kit.sessionId !== k.sessionId || kit.version !== version || kit.type !== 'branch') return
      const retry = () => { this._toldRetry = setTimeout(() => send(sent, Math.min(delay * 2, 4000)), delay) }
      if (this._themeHidden || this.data.netOff || this._netTypeOff) return retry()
      const live = g.state
      const scope = toldScope(this, t.node)
      if (!scope || live?.sessionId !== k.sessionId || live.version !== version ||
          live.nodeId != null && str(live.nodeId) !== t.node || !writable(kit, live)) return
      // 暂停会作废旧回调。只在原页面、原加载、原步仍有效时续交手里的这一笔。
      this._toldScope = scope
      if (g.acting || g.readingBack || g.loading) return retry()
      if (sent) {
        const command = game._replayCommand
        if (!g.originalRetryable || !game.canReplayOriginal() || command?.action !== 'CHOOSE' ||
            command.sessionId !== kit.sessionId || command.version !== version || command.payload.optionId !== o.id) return
        this.setData({ 'playKit.told.fail': kit.failureSeq })
        game.resubmitOriginal()
      } else {
        if (told.fail !== kit.failureSeq || g.unknown && !g.originalRetryable) return
        this.onPlayKitAction({ detail: { type: 'branch', action: 'choose', detail: { index, optionId: o.id } } })
      }
      this._toldRetry = setTimeout(() => send(true, Math.min(delay * 2, 4000)), sent ? delay : 800)
    }
    send(false, 300)
  },
  _toldTake(state, settled) {
    const k = state.kit, d = this.data, p = d.playKit, node = this._quizNode()
    const scope = toldKey(this, node)
    const old = p.told && p.kit.sessionId === k.sessionId && this._toldScope === scope && p.told
    const moved = old && (k.type !== 'branch' || k.stepId !== p.kit.stepId || k.ended !== p.kit.ended)
    const picked = old && old.pick != null && old.fail === p.kit.failureSeq
    // 409 会先同步新视图再报失败。下一拍重验回执，且不早于淡出结束。
    if (moved && picked && !settled && !k.terminal) {
      clearTimeout(this._quizT)
      const context = this._advancedSessionContext
      const settle = () => {
        if (this._playDisposed || context !== this._advancedSessionContext || !d.advancedPlay.show ||
            this._quizNode() !== node || d.playKit.told?.token !== old.token || this._quizRaw !== state) return
        // 后台收到的回执等原章回到前台再落笔，不重发选择。
        if (this._themeHidden) { this._resumeTold = settle; return }
        if (scope !== toldKey(this, node) || !this._isPlayAccountCurrent() || d.lead?.ended) return
        // 队长临时收回这一章时保留已经收到的回执，重新放行后再验整套条件。
        if (this._leadHolds(d.chapter?.id) || d.netOff || this._netTypeOff) {
          clearTimeout(this._toldRetry)
          this._toldRetry = setTimeout(settle, 800)
          return
        }
        if (scope !== toldScope(this, node)) return
        this.setData({ playKit: this._quizTake(state, true) })
      }
      this._quizT = setTimeout(settle, Math.max(0, old.until - Date.now()))
      return p
    }
    if (k.type !== 'branch') return
    this._quizSeatNow()
    this._quizAsk(node)
    // 定位站可能没有 game 行。让原章节编排在已解锁处补上 kit 行。
    if (k.present !== 'inline' && !d.chapterParas.some(x => (x.kind === 'game' || x.kind === 'kit') && str(x.nodeId) === node)) {
      wx.nextTick(() => {
        if (d.playKit.told?.node === node && d.advancedPlay.show && scope === toldScope(this, node)) this.openChapterFull()
      })
    }
    this._toldScope = scope
    const prev = old && !p.kit.terminal ? old.prev.slice() : []
    if (moved && picked && !k.terminal && Number(k.version) > Number(p.kit.version)) prev.push({ step: p.kit.stepId, text: old.text, line: p.kit.options[old.pick].t })
    const words = [k.title || (!k.ended && d.advancedPlay.node.question), k.body, k.remember].filter(Boolean).join('\n')
    const text = k.terminal ? k.terminalFeedback || k.retryWho : require('./story-print.js').text(words)
    const token = old && !moved && k.version === p.kit.version ? old.token : (this._toldToken || 0) + 1
    this._toldToken = token
    const told = { node, text, prev, token }
    if (picked && !moved && k.version === p.kit.version) Object.assign(told, { pick: old.pick, fail: k.failureSeq, until: old.until, cut: old.cut })
    const ended = !k.terminal && k.ended && scope === toldScope(this, node)
    if (ended) this._quizRest(this._quizKey(k))
    if (ended && state.readyForBase && (!old || !p.readyForBase)) {
      const stop = d.dice.on && this._dice?.stopOf(node)
      if (stop && prev.length) {
        const said = prev.map(({ line }, i) => ({ text: line, after: i === prev.length - 1 ? text.split('\n') : [] }))
        this._dice.act('written', { stop, said })
      }
      const said = { lines: [text], told: true }
      this._quizSaid = { ...this._quizSaid, [node]: said }
      const run = toldKey(this, node, null)
      this._quizLast = { nodeId: node, at: Date.now(), before: moved && picked && this._flowDone?.n, touch: this._toldTouch, current: () => !this._playDisposed &&
        run === toldKey(this, node, null) && this._isPlayAccountCurrent() && (!this._quizNode() || this._quizNode() === node) }
      this._noteMine(node, { said })
      // 到站前页面会先收掉 playKit。把已确认的文字留在同一段，直到回执重铺正文。
      const at = d.chapterParas.findIndex(p => (p.kind === 'game' || p.kind === 'kit') && str(p.nodeId) === node)
      if (at >= 0) {
        const lines = []
        prev.forEach(row => lines.push(row.text, row.line))
        // 末站应声从第一帧就沿用回执正文的换行，不再短暂带上选项的 22px 下间距。
        if (d.dice.on && !d.sky && d.nodes.every(n => n.done || str(n.nodeId) === node))
          told.prev = [{ step: k.stepId, text: lines.filter(Boolean).join('\n') }]
        lines.push(text)
        this.setData({ ['chapterParas[' + at + '].told']: true, ['chapterParas[' + at + '].text']: lines.filter(Boolean).join('\n') })
      }
      setTimeout(() => {
        if (this.data.playKit.told?.node === node && this.data.playKit.kit.sessionId === k.sessionId &&
            this.data.advancedPlay.show && scope === toldScope(this, node) && !this._advancedReadyIntent)
          this.continueStoryGame()
      }, 0)
    }
    return { ...state, kit: { ...k, present: 'inline' }, quiz: 'told', show: false, card: false, pop: false, told }
  },
  /** playKit 的新状态从这里过一遍：接的话改成整屏、旧面板都不出；不接就原样 */
  _quizTake(state, settled) {
    const kit = state && state.kit, q = this._quizNow
    if (kit && this._reviewScope) this.onCloseDiceReview()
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
    if (this.data.modern && this.data.chapterFull && (kit.type === 'branch' || this.data.playKit.told) &&
        require('./dice-lead.js').active(this.data)) {
      const inline = this._toldTake(state, settled)
      if (inline) return inline
    }
    const idle = this.data.dice.on && this.data.chapterFull && !this.data.isPreview && passed(kit) && this._quizIdle === key
    if (idle && this._quizOld !== key) { if (state.readyForBase) this._quizRest(key, SOON_MS); return Object.assign({}, state, { quiz: 'wait', show: false, card: false, pop: false }) }   // 过了、正停在做完那一屏等：不再开题，也不出老面板
    if (TYPES.indexOf(kit.type) < 0 || this._quizOld === key) return this._quizPlain(state)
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
    if (this._reviewScope) this._checkDiceReview()
    if (this.data.diceReview?.dice && !this.data.dice.lock) this.setData({ 'dice.lock': true })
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
  // 收题的缩放属于题卡。正文重新排好后，角宠按当前屏上的控件重新让位。
  _returnQuizPet() {
    if (this._playDisposed || this.data.carol || this._quizNow || this.data.diceReview || !this.data.chapterFull) return
    if (this._cardFrame?.step === 'leave' && !this._cardFrame.main) require('./dice-frame.js').clear(this)
    this._dicePet?.avoid?.()
  },
  _quizDrop() {
    const q = this._quizNow
    if (q?.fold && !this.data.sky) this._seatLate = null
    this._quizSeatNow()
    this._quizNow = null
    if (q && !this.data.carol) {
      if (this._landWait?.id === q.nodeId) this._landGo()
      if (q.done || this._chapterWait) wx.nextTick(() => {
        this._returnQuizPet()
        this._resumeChapter()
      })
    }
    clearTimeout(this._quizW); clearTimeout(this._quizT); clearTimeout(this._quizS); this._quizHeld = ''
    if (q && q.stop && q.sent && !q.done && !q.shut && this._diceStage) this._diceStage.tell('question-close')
    if (q && q.done && this._quizFly > Date.now()) return   // 成品图还在飞：外壳留到落地，_quizDone 的定时器收
    if (this.data.quiz.fold || this.data.quiz.show || this.data.quiz.lock || this.data.quiz.veil || this.data.quiz.data) this.setData({ quiz: Object.assign(q && q.folded && !q.stop ? { kept: true } : {}, OFF) })   // 每次给一份新的：后面按路径改 quiz.veil 会改到它身上
  },
  /** 开了掷骰的，正文里没有内嵌玩法那张卡：老面板接手就盖整屏，不然屏上什么都没有 */
  _quizPlain(state) {
    if (!(this.data.dice || {}).on || !this.data.chapterFull || !state.kit || state.show || TYPES.indexOf(state.kit.type) < 0) return state
    this._kitStartFull = this._quizNode()
    return Object.assign({}, state, { show: true, card: false, pop: false })
  },
  /** 总控里那个外壳没起来：换页面根上那一个再试一次，还不行才退回老面板 */
  _quizFall(q) {
    if (!q.stop || this._quizLate === q.key || !this._quizOn()) { this._quizBack(); return }
    this._quizLate = q.key
    this._quizDrop()
    this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain()
  },
  /** 退回现有面板，接着同一个 kit 做，只在这次打开期间保持旧面板 */
  _quizBack() {
    const now = this.data.playKit || {}, raw = this._quizRaw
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
    this._quizOld = this._quizLate = ''
    if (!this._quizOn()) return
    if (this._quizNow && this._quizNow.up && !this._quizNow.done && (this._entryPlain || (this.data.dice || {}).on)) this._entryReopen = this._quizNow.nodeId
    this._kitStartFull = ''
    const ready = this.data.playKit.readyForBase
    if (!ready && this.data.chapterFull && this._quizWaits()) { this._quizPark(); return }
    const q = this._quizNow, from = this._quizOrigin
    this._quizOrigin = null
    this._quizDrop()
    if (!ready && q?.folded && !q.done && from?.id === q.nodeId && (from.top > 2 || from.y != null) && this.data.chapterFull && this.data.chapter?.id === from.chapter) {
      // closePlayKit 可能紧接着重铺正文，不能再拿锁滚动时的偏移覆盖读点。
      this._storyTop = from.top
      this._quizStay(from.top, from)
    }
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
      if (!this._quizWaits()) { this._quizIdle = ''; this._quizBack(); return }
      this._quizRest(key)
      if (k.told && this._toldScope !== toldScope(this, k.told.node)) return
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
    this._clearDiceReview()
    const q = this._quizNow
    if (!q || !q.stop || q.done || !this._quizOn()) return
    q.shut = true
    this._quizDrop()
    this.setData({ 'playKit.quiz': 'wait' }); this._quizAgain()
  },
  _quizFree() {
    this._resumeTold = null
    clearTimeout(this._toldRetry)
    this._clearDiceReview()
    const keys = ['_quizW', '_quizT', '_quizS', '_quizL', '_quizF', '_quizG', '_quizB', '_quizN', '_quizK', '_quizV', '_quizO', '_quizD', '_quizP2', '_quizZ', '_quizE']
    keys.forEach((k) => { if (this[k]) clearTimeout(this[k]) })
    if (this._quizTimers) { this._quizTimers.forEach(clearTimeout); this._quizTimers.clear() }
    this._quizNow = null
    this._quizQuit()
  },

  /** 掷骰主题的新题面开着：断网、没交上都由它自己说 */
  _quizMine() { return !!this.data.playKit?.told || !!(this.data.dice || {}).on && this._quizOn() },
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
    if (!this.data.dice?.on && !this.data.modern) return
    const said = (this._quizSaid || {})[str(nodeId)] || (this._mineFor && this._mineFor(nodeId) || {}).said
    if (!this.data.dice?.on && !(this.data.modern && said?.told)) return
    saidParas(said, story, this._dice && this._dice.after && this._dice.after(nodeId), add)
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
