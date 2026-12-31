'use strict'
// 题面报 up 才登记。续玩只留本局待确认的编号，不保存题面、作答或第二份次数。
const resume = require('./story-resume.js')
const url = '/api/play/check/run/enter'
const flights = new Set()
const bound = new WeakSet()
const { id } = require('./orient-score-view.js')

const owner = s => [s.memberId, s.topicId, s.activityId || 0, s.routeSessionId].join('/')

function source(page, data, live) {
  const run = live && data && id(data.runKey)
  const s = run && page._runSessionScope && page._runSessionScope()
  const scoped = !!(run && id((data.routeState || {}).configVersion))
  const plain = scoped && !data.diceRun
  const next = s && s.memberId && data.registered === true && data.playable === true && !data.leadSpectator &&
    (plain || (data.diceRun || {}).enabled) &&
    run === id((data.routeState || {}).sessionId) && run === id(s.routeSessionId) ? owner(s) : ''
  if (next !== page._entrySource) { hide(page); page._entryReopen = null; page._entryRetry = null }
  page._entryPlain = !!(next && plain)
  page._entryScoped = !!(next && scoped)
  page._entrySource = next
}

function scope(page) {
  const d = page.data
  if (page._playDisposed || d.isMock || d.isPreview || d.carol || !!(d.dice || {}).on === !!page._entryPlain || !page._runSessionScope) return
  const s = page._runSessionScope()
  if (s && s.memberId && s.topicId && s.routeSessionId && page._entrySource === owner(s) &&
      !page._routeOfflineCopy && !d.storyExpired && !d.storyOffline && !d.routeCopy && page._playable !== false) return s
}
function pending(s) {
  const rows = resume.read(s).questionEntries
  return Array.isArray(rows) ? rows : []
}
const key = (s, e) => [s.memberId, s.topicId, s.activityId || 0, s.routeSessionId, e.nodeId, e.openId || '', e.entryId].join('/')
const find = (page, id) => (page.data.nodes || []).findIndex(n => n && String(n.nodeId) === String(id))

function send(page, req, s, e) {
  const token = key(s, e)
  if (flights.has(token)) return
  flights.add(token)
  const end = () => flights.delete(token)
  const data = { topicId: s.topicId, activityId: s.activityId || undefined, sessionId: s.routeSessionId,
    nodeId: e.nodeId, gameId: e.gameId, gameVersion: e.gameVersion, kit: e.kit, entryId: e.entryId }
  if (e.openId) data.openId = e.openId
  if (e.entrySeq) data.entrySeq = e.entrySeq
  try {
    Promise.resolve(req(url, 'POST', data, undefined, true)).then(r => {
      end()
      const now = scope(page)
      if (!now || key(now, e) !== token) return
      const n = Number(r && r.data && r.data.diceAttempts)
      // 服务端明确不认的旧编号不再重送，否则每次进来都把整队再发一遍。眼前这道题的留着，交卷时要用。
      if (r && ['DR_BAD_REQUEST', 'DR_NOT_YOURS'].includes(r.errorCode) && ![page._quizNow, page._entryPanel].some(q => q && q.entryId === e.entryId)) {
        resume.patch(s, { questionEntries: pending(s).filter(row => key(s, row) !== token) })
        return
      }
      if (Number(r && r.code) !== 200 || !Number.isSafeInteger(n) || n < 1) return
      resume.patch(s, { questionEntries: pending(s).filter(row => key(s, row) !== token) })
      const i = find(page, e.nodeId)
      const node = (page._routeNodeCatalog || []).find(x => x && String(x.nodeId) === String(e.nodeId))
      const update = i >= 0 && n > (page.data.nodes[i].diceAttempts || 0)
      if (node && n > (node.diceAttempts || 0)) node.diceAttempts = n
      if (update) page.setData({ ['nodes[' + i + '].diceAttempts']: n })
    }).catch(end)
  } catch (err) { end() }
}

// 续玩时 nodes 先到，不能凭旧开题编号认定当前排序题。等本局站位和实际亮出的题面都匹配。
function canReplaySort(page, s, e) {
  const q = page._quizNow, run = page._runPanels?.run || page._diceStage?.data?.run
  if (!q?.up || q.done || q.shut || q.folded || q.entrySource !== page._entrySource ||
      !sameQuestion(e, q) || q.kit.finished || q.kit.passed || q.kit.terminal) return false
  const node = page.data.nodes[find(page, q.nodeId)]
  return node && !node.done && !node.locked && id(run?.sessionId) === id(s.routeSessionId) &&
    id(run.road?.nodeId) === q.nodeId && run.road.now === q.stop && run.judges?.[q.stop]?.result !== 'solved'
}

function flush(page, req, sortOnly = false) {
  const s = scope(page)
  if (!s || page.data.netOff) return
  for (const e of pending(s)) {
    const sort = !page._entryPlain && e.kit === 'sort'
    if (sort ? canReplaySort(page, s, e) : !sortOnly) send(page, req, s, e)
  }
}

const sameGame = (e, q) => e.nodeId === q.nodeId && e.kit === q.kit.type && String(e.gameId) === String(q.kit.sessionId)
const sameQuestion = (e, q) => sameGame(e, q) && String(e.gameVersion) === String(q.kit.version)

function enter(page, req, q, id) {
  const s = scope(page), k = q.kit, i = find(page, q.nodeId)
  if (!s || q.entrySource !== page._entrySource || i < 0 || page.data.nodes[i].done || !k.sessionId || k.judge === false ||
      !['qa', 'sort', 'classify', 'hangman', 'match'].includes(k.type) || k.finished || k.passed || k.solved || k.terminal) return
  if (page._entryScoped && (id === 'open' || id.startsWith('r'))) {
    id = 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 13)
    q.openId = id
    resume.patch(s, { questionOpen: { nodeId: q.nodeId, kit: k.type, gameId: k.sessionId, gameVersion: k.version, openId: id } })
  }
  if (page._entryScoped && !q.openId) return
  q.entryId = id
  const e = { nodeId: q.nodeId, kit: k.type, gameId: k.sessionId, gameVersion: k.version, entryId: id }
  if (q.openId) e.openId = q.openId
  if (q.enterSeq != null) e.enterSeq = q.enterSeq
  // enterSeq 可随队列前移。发给服务端的只认本次重开时已经看到的错序。
  if (id.startsWith('r') && (q.stop || q.steps) && Number.isSafeInteger(q.enterSeq) && q.enterSeq > 0 &&
      judge(page, q).result === 'wrong') e.entrySeq = q.enterSeq
  const rows = pending(s)
  if (!rows.some(row => key(s, row) === key(s, e))) {
    // 新回执可能先到。旧编号留在队列时，也要保留同题同版已经消费的最新序号。
    const kept = rows.map(row => sameQuestion(row, q) && row.openId === e.openId && e.enterSeq > (row.enterSeq || 0)
      ? { ...row, enterSeq: e.enterSeq } : row)
    resume.patch(s, { questionEntries: kept.concat(e) })
  }
  if (!page.data.netOff) send(page, req, s, e)
}

function attempt(k) {
  return k.type === 'hangman' && (k.slots || []).some(s => s.kind === 'FILLED') ? k.version : k.attempts
}

function judge(page, q) {
  if (!q.stop && q.steps && q.steps.judge) return q.steps.judge() || {}
  const run = (page._runPanels || {}).run || ((page._diceStage || {}).data || {}).run
  return ((run || {}).judges || {})[q.stop] || {}
}

// 逐项题由总控直接发 check，不经过页面的 kitaction。只认上次确认判错之后的新一步。
function step(page, req, data) {
  const q = page._quizNow
  if (!q || !q.up || q.done || !q.stop || Number(data.stop) !== Number(q.stop)) return
  if (q.entrySource !== page._entrySource || !scope(page) || data.openId && data.openId !== q.openId) return
  if (q.openId) data.openId = q.openId
  if (q.tileSeq !== data.seq &&
      (q.type === 'hangman' || q.kit.letterPool)) {
    q.tileSeq = data.seq
    q.tileIds = pickedTiles(page, q)
  }
  const j = judge(page, q)
  if (j.result !== 'wrong' || j.seq !== Number(data.seq) || q.enterSeq === j.seq) return
  q.enterSeq = j.seq
  enter(page, req, q, 's' + j.seq)
}

// 终局时旧面板也能点重试。只记意图，必须等同一题重开且版本前进才登记。
function retry(page, kit) {
  const node = (page.data.advancedPlay || {}).node
  if (scope(page) && node && kit.sessionId) page._entryRetry = { nodeId: String(node.nodeId), game: kit.sessionId, version: kit.version }
}

function shown(page, req, q) {
  if (q.kit.judge === false || q.type === 'branch') return
  q.entrySource = page._entrySource
  if (q.type === 'sort' && !page._entryPlain) flush(page, req, true)
  const row = (page.data.nodes || [])[find(page, q.nodeId)] || {}
  const reopen = page._entryReopen === q.nodeId
  if (reopen) page._entryReopen = null
  const wanted = page._entryRetry
  const restarted = wanted && wanted.nodeId === q.nodeId && wanted.game === q.kit.sessionId && q.kit.version > wanted.version
  if (restarted) page._entryRetry = null
  const s = scope(page), saved = s && resume.read(s).questionOpen
  if (page._entryScoped && !restarted && !reopen && saved && sameGame(saved, q) && saved.openId) {
    if (!sameQuestion(saved, q)) return
    q.openId = saved.openId
    q.entryId = q.openId
    q.enterTry = attempt(q.kit)
  }
  const waiting = pending(s).filter(e => sameGame(e, q) && (!page._entryScoped || e.openId === q.openId))
  if (!restarted && !reopen && waiting.length) {
    const last = waiting[waiting.length - 1]
    if (!sameQuestion(last, q)) return
    q.entryId = last.entryId
    q.enterTry = attempt(q.kit)
    // 只恢复打开时已经消费的序号。打开后才收到的错答仍可再试。
    q.enterSeq = last.enterSeq
    return
  }
  if (!q.openId && (restarted || reopen || !row.diceAttempts)) {
    q.enterSeq = judge(page, q).seq
    q.enterTry = attempt(q.kit)
    const id = restarted ? 'r' + q.kit.version : reopen ? 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) : 'open'
    enter(page, req, q, id)
  }
}

function resubmit(page, req, q) {
  const k = q.kit
  const ordinal = attempt(k)
  if (!q.steps && !(q.stop && q.openId && judge(page, q).seq) && ordinal > 0 && !k.keepGoing && !k.passed && !k.solved &&
      q.enterTry !== ordinal && judge(page, q).result !== 'solved') {
    q.enterTry = ordinal
    enter(page, req, q, 'a' + k.version + '-' + ordinal)
  }
}

// 带题干图的 PICK 走原面板。等题干进入视口，预取、挂载和隐藏的另一份组件都不算。
function hide(page) {
  const q = page._entryPanel
  page._entryPanel = null
  if (q && q.observer) q.observer.disconnect()
}

function panel(page, req) {
  const d = page.data, p = d.playKit || {}, k = p.kit, active = d.advancedPlay || {}
  const nodeId = String((active.node || {}).nodeId || '')
  if (p.told && d.modern && !d.carol && d.chapterFull && active.show && nodeId === String(p.told.node) && page._leadLay) page._leadLay()
  const inline = k && !p.show && !p.card && d.chapterFull && k.present === 'inline'
  if (!k || k.type !== 'qa' || k.mode !== 'pick' || !k.imageUrl || k.audioUrl || k.referenceUrl ||
      k.judge === false || k.finished || k.terminal || k.passed || !k.sessionId || !active.show ||
      !nodeId || k.nodeId != null && String(k.nodeId) !== nodeId || p.quiz || p.pop || !(p.show || inline) ||
      !Array.isArray(k.options) || k.options.length < 2 || !k.options.every(o => o && o.id) ||
      k.options.some(o => o.img) && !(k.options.length <= 4 && k.options.every(o => o.img)) ||
      !scope(page) || page._themeHidden) return hide(page)
  const old = page._entryPanel
  if (old && old.nodeId === nodeId && old.kit.sessionId === k.sessionId && old.inline === inline) {
    old.kit = k
    if (old.up) return
  }
  hide(page)
  const q = page._entryPanel = { nodeId, kit: k, type: k.type, inline, entrySource: page._entrySource }
  if (!page.createIntersectionObserver) return
  const selector = (inline ? '#kitblk-' + nodeId : '#playKit') + ' >>> .qa__media'
  try {
    q.observer = page.createIntersectionObserver().relativeToViewport()
    q.observer.observe(selector, r => {
      if (r.intersectionRatio > 0 && page._entryPanel === q && !q.up && !page._themeHidden &&
          scope(page) && page._entrySource === q.entrySource && page.data.playKit.kit === q.kit) {
        q.up = true
        q.observer.disconnect()
        q.observer = null
        shown(page, req, q)
      }
    })
  } catch (unavailable) { q.observer = null }
}

// 原整屏题面的退出键只在 show 时可点。观察器没回调时，关闭前由这次点击证明已展示。
function panelExit(page, req, back) {
  const q = page._entryPanel, p = page.data.playKit
  if (!q || q.up || q.inline || !p || !p.show || p.pop || p.quiz || p.kit !== q.kit ||
      page._themeHidden || !scope(page) || page._entrySource !== q.entrySource) return
  if (back) {
    // 返回守卫也会盖在占位组件上，只认当前题已显示的整屏台面。
    const host = page.selectComponent && page.selectComponent('#playKit')
    const stage = host && host._pkStage && host._pkStage.data
    const k = host && host.data && host.data.kit
    if (!stage || !stage.show || stage.peGo !== 1 || stage.countingIn || stage.calibrating ||
        !['qa', 'qadark'].includes(stage.skin) || !k || !host.data.show || k.type !== q.kit.type ||
        k.sessionId !== q.kit.sessionId || k.version !== q.kit.version || page.data.loading ||
        page.data.bootHold || !page.data.kitReady && !page.data.kitGrace) return
  }
  q.up = true
  shown(page, req, q)
}

// 同一次交卷捎带尚未确认的进入编号。老面板也用它证明本次展示，绝不从答题记录猜次数。
function submit(page, req, kit, payload) {
  const q = page._quizNow || page._entryPanel
  const s = scope(page)
  if (!q || !s || q.done || q.entrySource !== page._entrySource || q.type !== kit.type ||
      q.kit.sessionId !== kit.sessionId || kit.passed || kit.finished || kit.terminal || page._themeHidden) return
  const legacy = q === page._entryPanel
  if (legacy) {
    if (page.data.playKit.kit !== kit) return
    if (!q.up) { q.up = true; shown(page, req, q) }
    resubmit(page, req, q)
    // 跨端恢复时已登记过，但没有原编号。只证明原面板可见，不能生成进入回执。
    if (!q.entryId) payload.diceEntryId = 'visible'
  }
  if (!q.up || !q.entryId) return
  const waiting = pending(s).filter(e => sameQuestion(e, q) && String(e.gameVersion) === String(kit.version))
  if (q.openId) payload.diceOpenId = q.openId
  if (legacy || waiting.length) payload.diceEntryId = q.entryId
  const current = waiting.find(e => e.entryId === q.entryId)
  if (current && current.entrySeq) payload.diceEntrySeq = current.entrySeq
  const earlier = waiting.filter(e => e.entryId !== q.entryId && (!e.openId || e.openId === e.entryId)).map(e => e.entryId)
  if (earlier.length) payload.dicePendingEntryIds = earlier
}

function bind(live, req) {
  const up = live._quizUp, hear = live._quizHear, sync = live._quizSync
  if (!up || bound.has(up)) return live
  live._quizUp = function (q) {
    const fresh = q && !q.up && this._quizNow === q
    up.call(this, q)
    if (!fresh || !q.up || !scope(this)) return
    shown(this, req, q)
    if (q.steps && this._entryPlain) {
      const check = q.steps.check
      q.steps.check = payload => check(payload, q.entrySource === this._entrySource && scope(this) ? q.openId : undefined)
    }
  }
  bound.add(live._quizUp)
  live._quizSync = function (patch) {
    const q = this._quizNow, k = patch.kit
    const value = sync.call(this, patch)
    // 同一题壳原地重开时没有第二次 up。等服务端确认重开，再记这一次。
    if (q && this._quizNow === q && q.up && !q.done && k && q.retryVersion != null &&
        k.version > q.retryVersion && !k.finished && !k.terminal && !k.passed && !k.solved) {
      this._entryReopen = null
      q.retryVersion = null
      q.tileIds = q.tileSeq = null
      q.enterSeq = judge(this, q).seq
      q.enterTry = attempt(k)
      enter(this, req, q, 'r' + k.version)
    }
    return value
  }
  live._quizHear = function (type, p) {
    const q = this._quizNow
    if (q && q.up && !q.done && type === 'check' && !q.stop && scope(this) &&
        (q.type === 'hangman' || q.kit.letterPool)) q.tileIds = pickedTiles(this, q)
    // 原答案正在重发，沿用这一份回执。再排队会把旧答案交到下一版。
    if (type === 'kitaction' && p.action === 'submit' && q && !q.done) {
      const game = this._advancedGameComponent?.()?.data
      if (game?.acting && game.unknown) return
    }
    if (q && q.up && !q.done && type === 'kitaction' && scope(this)) {
      const k = q.kit
      if (p.action === 'retry') { q.retryVersion = k.version; this._entryReopen = q.nodeId }
      if (p.action === 'submit') resubmit(this, req, q)
    }
    return hear.call(this, type, p)
  }
  return live
}

// 只取当前题壳的选中字块。逐项判完自动交整份时，同一个字可能有多块。
function tiles(page, kit, payload) {
  const q = page._quizNow
  if (!q || !q.up || q.done || !scope(page) || !kit.sessionId || q.kit.sessionId !== kit.sessionId ||
      q.type !== kit.type || !(kit.type === 'qa' && kit.letterPool || kit.type === 'hangman' && payload.slots)) return
  if (q.entrySource !== page._entrySource) return
  const ids = q.stop || q.steps ? q.tileIds : pickedTiles(page, q)
  if (ids) payload.diceTileIds = ids
}

function pickedTiles(page, q) {
  const host = q.stop ? page._diceStage : page
  const shell = host && host.selectComponent && host.selectComponent(q.stop ? '#q-shell' : '#qShell')
  const kid = shell && shell.selectComponent('.qs__kid')
  const model = kid && kid.play && kid.play.model
  if (!model || !model.tiles || !model.vs || !model.vs.length) return
  const pool = model.tiles.map(b => b.t)
  if (new Set(pool).size === pool.length) return
  const picks = model.vs.map(v => model.tiles.indexOf(v.tile))
  if (picks.every(i => i >= 0)) return picks.map(i => 'c' + i)
}

module.exports = { panel, panelExit, hide, submit, bind, flush, step, source, retry, tiles }
