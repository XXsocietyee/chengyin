'use strict'
// 只投影已经铺进正文的站。地图沿用节点的 GCJ-02，不取定位、不补路线。
const { untilLeft } = require('./play-boot.js')
const { placed, PACE, clear } = require('./dice-next.js')
const { haversine } = require('../../../utils/geo.js')
const { skippedOnly } = require('./run-start-mode.js')
const { isStaleFix } = require('./play-location-once.js')
const { isLowAccuracy } = require('./play-accuracy.js')
const { id: preciseId } = require('./orient-score-view.js')
const { qaOptions } = require('./playkit-questo.js')
const { haptic } = require('../../../utils/motion.js')
const playHistory = require('./play-history.js')
const same = (a, b) => a != null && b != null && String(a) === String(b)
const { isCarol } = require('../../../utils/xmas-gate.js')
const active = d => !!(d.dice && (d.dice.on || d.topicId && d.carol === false) &&
  !d.carol && !isCarol(d.topicId) && !d.isMock && !d.isPreview)

// 普通故事只写卡片视图，不能启动掷骰或借用它的运行对象。
function paint(page, patch) {
  if (patch.cards && active(page.data)) {
    const d = page.data, lead = patch.leads?.[d.chapter?.id]
    const m = patch.cards[d.nextNode?.nodeId]
    // 满宽约 620rpx，原字号每行能排 11 个汉字。
    for (const row of [lead, m]) if (row && !row.done && (row.mapTitle || row.name)?.length > 22) row.longTitle = true
    const current = m?.goMap ? m : lead
    if (current) {
      const old = current.lead ? d.dice.leads?.[current.ch] : d.dice.cards?.[current.id]
      picture(page, current)
      if (!d.reducedMotion && same(old?.id, current.id) && !!old.picture !== !!current.picture) {
        page._stationMotion = { id: current.id, until: Date.now() + 400 }
      }
    }
  }
  if (page.data.dice.on) return page._diceSet(patch)
  if (page._playDisposed || !active(page.data)) return
  const diff = {}
  for (const k of Object.keys(patch)) {
    if (JSON.stringify(page.data.dice[k]) !== JSON.stringify(patch[k])) diff['dice.' + k] = patch[k]
  }
  if (Object.keys(diff).length) page.setData(diff)
}
const find = (d, id) => (d.nodes || []).find(n => same(n.nodeId, id))
const allowed = n => n && !n.locked && !skippedOnly(n)
const visible = n => n && !n.addressHidden && n.address
const list = a => Array.isArray(a) ? a : []
const text = s => typeof s === 'string' ? s.trim() : ''
const mapTitle = n => allowed(n) && placed(n) && text(visible(n)) || ''
function anywhere(d, n) {
  const chapter = [d.chapter].concat(list(d.chapterCards)).find(c => c && same(c.id, n.chapterId))
  const block = list((chapter || {}).blocks).find(b => b && b.type === 'node' && same(b.nodeId, n.nodeId))
  // 与宿主 _isStoryGame 一致，缺坐标不能替代明确的随处配置。
  return !!block && block.locationRequired === false && n.vm !== 4 && n.vm !== 5 && !n.lat && !n.lng
}
function point(n) {
  return placed(n) ? { nodeId: n.nodeId, lat: Number(n.lat), lng: Number(n.lng), state: n.done ? 'completed' : 'target' } : null
}
function pick(d) {
  const ch = d.chapter || {}
  if (!active(d) || d.allDone || ch.ending || ch.opening) return null
  const mine = list(d.nodes).filter(n => same(n.chapterId, ch.id) && allowed(n) && !n.done && n.name && !anywhere(d, n))
  if (d.nextNode) return mine.find(n => same(n.nodeId, d.nextNode.nodeId)) || null
  return mine.find(placed) || mine.find(visible) || null
}
// 清单、底图、卡片谁先来都可以。只刷新当前站，不等滚动或定位。
function picture(page, m) {
  const d = page.data, map = page._stationMap
  if (page._playLeft || page._playDisposed || !m.pin || m.done || m.covered || !d.modern || !d.chapterFull || d.diceReview || page._chapterReadCursor) return
  page._bareStation = { ready() {
    if (!page._playDisposed && !page._playLeft && !pending(page) && pick(page.data)) page._leadLay()
  } }
  const L = map?.layout || page._flyLayout, src = map && L !== page._flyLayout ? map.src : page._flyLocal
  if (!same(page._flyFor, d.topicId)) return
  const narrow = !!d.dice.on && typeof wx !== 'undefined' && wx.getWindowInfo?.()?.windowWidth <= 320
  const { lng, lat } = m.pin, { look, pal, on } = d.dice
  const key = JSON.stringify([m.ch, m.id, lng, lat, look === 'survival' ? 'survival-v2' : look, pal, on, narrow])
  const cache = require('./station-cache.js')
  if (!L?.baked || !L.img || !L.dll || map?.failed && !map.crop) {
    const found = cache.lookup(page, key)
    if (found?.src || found && !map?.failed && !page._flyTold) m.picture = { src: found.src, narrow }
    return
  }
  if (page._stationPics?.layout !== L) page._stationPics = { layout: L, files: new Map() }
  const { files } = page._stationPics
  // false 表示本站的小图已失败，仅可再走一次旧底图。
  if (!files.has(key) || files.get(key) === false) {
    const crop = !files.has(key) && map?.crop
    const point = require('./route-fly.js').layoutPx(L, lng, lat)
    const span = 600 * 2 ** L.z / (156543.03 * Math.cos((lat - L.dll[1]) * Math.PI / 180))
    if (!(span > 0 && Math.min(point.x, L.W - point.x, point.y, L.H - point.y) >= span / 2 &&
      L.stopPts.some(p => Math.hypot(point.x - p.x, point.y - p.y) <= 60))) return
    const cached = cache.lookup(page, key)
    if (cached?.src) {
      m.picture = { src: cached.src, narrow }
      return
    }
    if (!crop && !src) {
      if (map?.failed) return
      if (map?.load && !map.loading) Promise.resolve().then(map.load)
      m.picture = { src: '', narrow }
      return
    }
    const { id, ch } = m
    const live = () => {
      const n = pick(page.data)
      return !page._playDisposed && !page._playLeft && (page._stationMap?.layout || page._flyLayout) === L && same(page._flyFor, page.data.topicId) &&
        page.data.chapterFull && !page.data.diceReview && !pending(page) &&
        !page._chapterReadCursor && same(n?.nodeId, id) && same(n.chapterId, ch) && +n.lat === lat && +n.lng === lng
    }
    const colors = require('./look-colors.js').colorsFor({ style: look, palette: pal, dice: on })
    const { within } = require('./dice-map.js')
    files.set(key, '')
    Promise.resolve().then(() => require.async('../../../subpackagePass/play/utils/station-picture.js'))
      .then(mod => mod.render({ L, src, crop, point, span, look, colors, live, within, narrow }))
      .catch(() => null)
      .then(path => {
        if (!live()) { files.delete(key); return }
        files.set(key, path === false ? false : path || null)
        page._leadLay()
        if (path) cache.save(page, key, path)
      })
  }
  if (files.get(key) !== null) m.picture = { src: files.get(key), narrow }
}

const ARRIVE_VIBRATE = [90, 70, 90, 70, 160]
function clearLeadTimers(page) {
  if (!page) return
  if (Array.isArray(page._arriveVibrateTimers)) {
    page._arriveVibrateTimers.forEach(id => clearTimeout(id))
    page._arriveVibrateTimers = null
  }
  clearTimeout(page._leadPoseT)
  page._leadState = null
  if (page._petEye) page._petEye.disconnect()
  page._petEye = null; page._petEyeId = ''
  if (page._roadPickupFlyT) { clearTimeout(page._roadPickupFlyT); page._roadPickupFlyT = null }
  if (page._roadPickupBannerT) { clearTimeout(page._roadPickupBannerT); page._roadPickupBannerT = null }
}
function playArriveVibrate(page) {
  if (Array.isArray(page && page._arriveVibrateTimers)) {
    page._arriveVibrateTimers.forEach(id => clearTimeout(id))
    page._arriveVibrateTimers = null
  }
  const reducedMotion = !!(page && page.data && page.data.reducedMotion)
  if (reducedMotion) return
  const timers = []
  let at = 0
  for (let i = 0; i < ARRIVE_VIBRATE.length; i += 2) {
    const delay = at
    if (delay === 0) {
      haptic({ type: 'medium', reducedMotion })
    } else {
      const t = setTimeout(() => {
        if (page && page._playDisposed) return
        haptic({ type: 'medium', reducedMotion: !!(page && page.data && page.data.reducedMotion) })
      }, delay)
      timers.push(t)
    }
    at += ARRIVE_VIBRATE[i] + (ARRIVE_VIBRATE[i + 1] || 0)
  }
  if (page && timers.length) page._arriveVibrateTimers = timers
}
function freshDist(d, n, loc) {
  if (!placed(n) || n.done) return null
  const now = Date.now()
  if (d.gpsOk !== true || d.gpsLowAcc || !loc || isLowAccuracy(loc.accuracy) || !Number.isSafeInteger(loc.capturedAt) ||
    loc.capturedAt <= 0 || loc.capturedAt > now || isStaleFix(loc, now)) return null
  const { latitude, longitude } = loc
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !placed({ lat: latitude, lng: longitude })) return null
  return Math.max(0, haversine(latitude, longitude, +n.lat, +n.lng))
}
function minutes(d, n, loc) {
  const dist = freshDist(d, n, loc)
  if (dist == null) return 0
  const m = Math.ceil(dist / PACE)
  return m > 60 ? 0 : m
}

// 只取公开展示项。两列独立排版，装饰线不指向任何一对。
function segment(c) {
  const enabled = ['hangman', 'qa', 'sort', 'match', 'classify', 'branch'].filter(k => c[k] && c[k].enabled)
  return enabled.length === 1 ? enabled[0] : ''
}
function preview(n, story, passedPick) {
  const c = n.advancedConfig || {}, key = passedPick ? 'qa' : c.branch && c.branch.enabled ? 'branch' : segment(c)
  const s = c[key] || {}, title = text(s.title) || text(n.name)
  const words = text(s.prompt) || title
  const labels = a => list(a).map(x => text(x && x.label)).filter(Boolean).sort()
  const opts = qaOptions(list(s.options)), pics = opts.map(o => o.img).filter(Boolean)
  let type = key || 'choice', bits = labels(s.items)
  if (story || key === 'branch' || key === 'qa' && s.judge === false) {
    type = 'branch'
    bits = labels(s.options).slice(0, 2)
    if (bits.length < 2) {
      const chars = Array.from(words), mid = Math.ceil(chars.length / 2)
      bits = words !== title ? [words, title] : [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
    }
  } else if (key === 'hangman' || !key && n.vm === 1 || s.letterPool || String(s.mode).toUpperCase() === 'TYPE') {
    type = 'spell'
    const pool = list((s.letterPool || {}).chars).map(text).filter(Boolean)
    bits = (pool.length ? pool : Array.from(title.replace(/\s/g, ''))).sort().slice(0, 7)
  } else if (key === 'match') {
    const a = labels(s.left), b = labels(s.right)
    bits = [a[0], b[0], a[1], b[1], a[2], b[2]].map(x => x || '')
  } else if (key === 'qa' || !key) {
    type = pics.length ? 'image' : 'choice'
    bits = pics.length ? pics.slice(0, 3) : labels(s.options)
  }
  // HangmanGameplay 公开槽位最多 40 个，其他题型不推算空位。
  const count = key === 'hangman' && s.blankCount
  const holes = Number.isSafeInteger(count) && count > 0 && count <= 40 ? Array.from({ length: count }, (_, i) => ({ i })) : []
  return { type, holes, bits: bits.length ? bits.slice(0, type === 'spell' ? 7 : type === 'match' ? 6 : 4) : [words], title }
}

const kinds = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story']
const object = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0
const branchOf = c => c && ((c.branch || {}).enabled || (c.qa || {}).judge === false)
const solved = n => !skippedOnly(n) && (!n.completionMode || n.completionMode === 'SOLVED')

function pickKind(kind) { return kind === 'choice' || kind === 'image' }

function supports(r, c) {
  const q = r.question, qa = c.qa && c.qa.enabled && c.qa
  if (q.image && !pickKind(r.kind)) return false
  if (r.kind === 'order' && list((c.sort || {}).items).some(x => x && x.img)) return false
  if (!qa) return true
  const mode = String(qa.mode || '').toUpperCase()
  if (r.kind === 'spell') return mode === 'TYPE' && list((qa.letterPool || {}).chars).length > 0
  if (!pickKind(r.kind)) return r.kind === 'story'
  if (mode !== 'PICK' || qa.judge === false || qa.audioUrl || qa.referenceUrl) return false
  const options = list(qa.options), images = options.filter(x => x && x.img).length
  if (options.length && options.length < 2) return false
  return r.kind === 'image' ? images >= 2 && images === options.length && images <= 4 : !images
}

// 只传原始成功凭据。题壳按引用复核，卡片只读摘要。
function projection(n, config, history = false) {
  if (!preciseId(n.nodeId) || (history ? n.history !== true || n.done !== true : n.history || n.readOnly) ||
    n.locked || n.revealed || n.visitedByTeam || !solved(n)) return {}
  const r = n.diceReview, out = {}, c = config || {}
  const afterBranch = c.branch && c.branch.enabled && c.qa && c.qa.enabled && c.qa.judge !== false
    && String(c.qa.mode).toUpperCase() === 'PICK'
  if (n.done === true) {
    if (!object(r) || !kinds.includes(r.kind) || !text(r.resultText) || !object(r.question) || !object(r.selection) || !supports(r, c)) return out
    if (afterBranch && !pickKind(r.kind)) return out
    const key = segment(c)
    const expected = branchOf(c) && !afterBranch ? 'story' : { hangman: 'spell', sort: 'order', match: 'match', classify: 'sorting' }[key]
    if (expected && expected !== r.kind) return out
    if (!expected && key === 'qa' && !pickKind(r.kind) && r.kind !== 'spell') return out
    out.diceReview = r
  } else if (n.done !== false || r != null) return out
  if (!Number.isSafeInteger(n.diceAttempts) || n.diceAttempts <= 0 || r && r.kind === 'story') return out
  if (branchOf(c)) {
    if (!afterBranch) return out
    if (!n.done) {
      const qa = c.qa, options = list(qa.options)
      if (n.completionMode || c.branch.enabled !== true || qa.enabled !== true || qa.audioUrl || qa.referenceUrl || options.length < 2) return out
      if (!options.every(x => x && !x.img && text(x.label)) && !(options.length <= 4 && options.every(x => x && text(x.img)))) return out
    }
  }
  out.diceAttempts = n.diceAttempts
  return out
}

const cardReviewState = status => status === 'ACTIVE' || status === 'COMPLETED'

function current(page) {
  const d = page.data, route = page._routeState || {}, run = (page._runPanels || {}).run
  const pin = page._historyConfigPin
  if (!pin || !pin.key || !preciseId(pin.version) || typeof pin.version !== 'string' || pin.loadEpoch == null || pin.loadEpoch !== page._playLoadEpoch ||
    pin.key !== playHistory.key(playHistory.scope(page._playOwner, d.activityId, d.topicId, route.sessionId))) return false
  const cursor = page._chapterReadCursor
  if (cursor && (!same(cursor.id, (d.chapter || {}).id) || !same(cursor.sessionId, route.sessionId) ||
    cursor.historyKey && !page._currentCompletedHistory())) return false
  return !page._themeHidden && !page._playDisposed && !page._netTypeOff && cardReviewState(route.status) &&
    !page._routeOfflineCopy && !d.routeCopy && !d.storyOffline && !d.storyExpired && !d.netOff &&
    preciseId(route.sessionId) && same(route.sessionId, d.routeSessionId) &&
    (!page._serverRunKey || same(route.sessionId, page._serverRunKey)) && (!run || same(route.sessionId, run.sessionId)) &&
    page._isPlayAccountCurrent && page._isPlayAccountCurrent()
}

function cardFacts(page, n, done, frozen) {
  if (!current(page) || !solved(n) || n.locked || n.revealed || n.visitedByTeam || n.done !== done) return {}
  if ('configVersion' in page._routeState && page._routeState.configVersion !== page._historyConfigPin.version) return {}
  // 点入和展示共用题壳的实时资格。中途次数独立于答对凭据。
  if (done && (typeof page._openDiceReview !== 'function' || typeof page._canDiceReview !== 'function' ||
    page._canDiceReview(n.nodeId) !== true)) return {}
  if (!done && !page._reviewScope) return {}
  const row = !n.history && !n.readOnly && list(page._routeNodeCatalog).find(x => same(x.nodeId, n.nodeId) && same(x.chapterId, n.chapterId))
  if (row && (row.diceReview || !done)) {
    if (row.done !== done) return {}
    const facts = projection(row, row.advancedConfig), r = facts.diceReview
    if (done && n.diceReview && (!r || r.kind !== n.diceReview.kind || r.resultText !== n.diceReview.resultText)) return {}
    if (facts.diceAttempts !== n.diceAttempts) delete facts.diceAttempts
    return facts
  }
  if (!done || !page._reviewScope || !frozen || !same(frozen.nodeId, n.nodeId) || !same(frozen.chapterId, n.chapterId)) return {}
  const history = page._currentCompletedHistory && page._currentCompletedHistory()
  return history && list(history.nodes).includes(frozen) ? projection(frozen, n.advancedConfig, true) : {}
}

function card(page, n, done, frozen, para) {
  const d = page.data, skipped = skippedOnly(n)
  const { diceReview: review, diceAttempts: tries } = cardFacts(page, n, done, frozen)
  const remote = anywhere(d, n)
  const config = n.advancedConfig || {}
  const passedPick = config.qa && (review ? pickKind(review.kind) : !done && tries && branchOf(config))
  const art = remote && !skipped ? preview(n, review && review.kind === 'story', passedPick) : {}
  // 回看仍走原凭据检查。只把走过的句子放回正文，不把未选项交给模板。
  if (review?.kind === 'story' && review.question && Array.isArray(review.selection?.ids)) {
    const q = review.question
    art.told = (q.steps || [q]).map((step, i) => ({
      step: step.step, text: step.text, line: list(step.options).find(o => o.id === review.selection.ids[i])?.text
    }))
  } else if (done && config.branch?.enabled && !config.qa?.enabled && !skipped) art.told = []
  const count = tries ? '试了 ' + tries + ' 次' : ''
  const echo = (d.dice && d.dice.echo && d.dice.echo[n.nodeId]) || (para && para.echo) || null
  const echoText = text(echo && echo.answer) ? echo.answer.trim() : text(para && para.mine) ? para.mine.trim() : ''
  const doneImg = (para && text(para.mineImg) && para.mineImg.trim()) || (echo && text(echo.img) && echo.img.trim()) || ''
  const result = review ? review.resultText : echoText
  const confirmed = done && n.done === true && !n.locked && !d.netOff
  const doneLabel = confirmed && !review && !result ? '已完成' : ''
  return Object.assign({ card: true, id: n.nodeId, ch: n.chapterId, name: art.title || n.name, ...(art.told && { told: art.told }), type: art.type || '', bits: art.bits || [], holes: art.holes || [],
    ...(!remote && !done && { mapTitle: mapTitle(n) }),
    addr: !remote && !placed(n) && visible(n) || '',
    place: !remote, pin: !remote && !skipped ? point(n) : null, done, review: !!review,
    fold: !!(done && same((page._quizLaid || {}).id, n.nodeId)), result: [result, count].filter(Boolean).join(' · '),
    line: result && count ? { text: result, suffix: ' · ' + count } : null }, done && doneImg ? { img: doneImg } : {}, doneLabel ? { doneLabel } : {})
}

// 到站后展开了正文选项，重试与续写仍由原来的选项接住。
function reading(d, id) {
  return same(d.playKit?.told?.node, id) || (!d.advancedPlay?.err && !d.playKit?.quiz &&
    list(d.chapterParas).some(p => p.told && same(p.nodeId, id)))
}

function cards(page, seat = page.data.dice && page.data.dice.seat, rows = page.data.chapterParas) {
  const d = page.data, ch = (d.chapter || {}).id, out = {}
  if (!active(d)) return out
  const add = (id, items) => list(items).forEach(p => {
    if (p.kind !== 'stopdone') return
    const row = find(d, p.nodeId)
    const frozen = page._historyNodeById && page._historyNodeById(p.nodeId)
    const n = row && same(row.chapterId, id) && !row.locked && (row.done || !page._chapterReadCursor && same((page._quizLaid || {}).id, row.nodeId))
      ? row : frozen && frozen.done && (frozen.chapterId == null || same(frozen.chapterId, id)) && frozen
    const matched = !row || same(row.chapterId, id) && row.done === true && !row.locked && solved(row)
    if (n) out[p.nodeId] = card(page, n, true, matched && frozen && same(frozen.chapterId, id) && frozen, p)
  })
  add(ch, rows)
  list(d.chapterPrior).forEach(c => { if (!c.fold) add(c.id, c.items) })
  const n = find(d, (d.nextNode || {}).nodeId)
  if (!pending(page) && allowed(n) && !reading(d, n.nodeId) && !n.done && same(n.chapterId, ch) && !out[n.nodeId] && !page._chapterReadCursor && !page._chapterTrailNext) {
    if (seat && seat.see && same(n.nodeId, seat.id) || list(d.chapterParas).some(p => p.kind === 'game' && same(p.nodeId, n.nodeId))) {
      const m = out[n.nodeId] = card(page, n, false)
      if (d.modern && m.pin && !d.advancedPlay?.err && same(pick(d)?.nodeId, n.nodeId)) m.goMap = true
      const walk = m.goMap && !page._playLocationDeclined && minutes(d, n, page._loc)
      if (walk) m.result = ['走过去 ' + walk + ' 分钟', m.result].filter(Boolean).join(' · ')
    }
  }
  return out
}

// 题壳回落先占位。确认前不让后一站接走原站的重试。
function pending(page) {
  const id = (page._quizLaid || {}).id
  return id != null && !(find(page.data, id) || {}).done
}

// 断网、离页或重读时，旧目录和屏上摘要不能再给卡片授权。
function revoke(page) {
  if (page._clearCardMotion) page._clearCardMotion()
  // 同版本也可能撤销。旧请求仍可读正文，不能再绑定回看。
  page._revokedReviewLoad = page._playLoadEpoch
  const d = page.data
  const pin = page._historyConfigPin
  // 冻结正文仍按原局锁版本，旧请求和旧历史的回看资格立即作废。
  if (pin && pin.loadEpoch != null) page._historyConfigPin = { key: pin.key, version: pin.version }
  if (!active(d)) return
  list(page._routeNodeCatalog).forEach(n => { delete n.diceReview; delete n.diceAttempts })
  if (!page._playDisposed && d.dice.cards) paint(page, { cards: cards(page) })
}

const HERE = 20   // 定位有误差，量不到 0 米。离站这么近就算走到
const POSE = { idle: 12, walk: 4, walkr: 4, sniff: 12, cheer: 5 }   // 站卡上只画一格，各取最像的那一格
/** 站卡上的宠物画哪一格、叼着什么 */
function petLook(page, m) {
  const kit = (page._diceKit || {}).petKit
  if (!kit || !kit.art || !kit.art.petArt || !m.pet) return null
  const act = m.sniff ? 'sniff' : m.leadJump || m.arrived && m.carrying ? 'cheer' : m.arrived || !(m.u > 0) ? 'idle' : m.pet.lng > m.player.lng ? 'walkr' : 'walk'
  const { url, cols, frames } = kit.art.petArt(kit.pets.idOf(page.data.dice.who || page.data.dice.pet), act, 'small'), f = POSE[act]
  return { url, cols, rows: Math.ceil(frames / cols), x: f % cols, y: Math.floor(f / cols), item: m.carrying && m.carrying.img || '', top: !!m.arrived }
}
// 到站卡接替章首卡时，把走到哪、宠物和叼着的东西一起交给它
const WALK = ['player', 'path', 'pet', 'petLook', 'leadText', 'arrived', 'leadJump', 'sniff', 'carrying', 'u']

// 轨迹只来自本段有效定位，不把目的地方向画成路线。
function walk(page, m, n, dist) {
  const d = page.data, run = d.dice.on && (page._runPanels || {}).run
  const key = [d.topicId, run && run.sessionId || d.routeSessionId, m.ch, m.id].join('/')
  let st = page._leadState
  if (!st || st.key !== key) {
    st = page._leadState = { key, totalM: Math.max(Math.round(dist), 1), points: [] }
    if (page._roadPickupState) page._roadPickupState.carrying = null
  }
  const prog = page._diceLeadProgress({ totalM: st.totalM, remainM: dist <= HERE ? 0 : Math.round(dist), prevM: st.prevM, hasLocation: true })
  if (!prog || prog.mode !== 'live') return
  const { remainM, arrived, progress: u } = prog
  Object.assign(m, { remainM, arrived, u, leadText: arrived ? '到了' : '还有 ' + remainM + ' 米' })
  st.prevM = remainM
  if (!m.player) return
  const { latitude, longitude } = page._loc
  const last = st.points[st.points.length - 1]
  if (!last || haversine(last.latitude, last.longitude, latitude, longitude) >= 2) {
    st.points.push({ latitude, longitude })
    if (st.points.length > 128) st.points.shift()
  }
  const ahead = m.path && m.path[0].points[1] || { latitude: +n.lat, longitude: +n.lng }
  const t = Math.min(1, 18 / Math.max(1, haversine(latitude, longitude, ahead.latitude, ahead.longitude)))
  if (st.points.length > 1) m.path = (m.path || []).concat({ points: st.points.slice(), color: '#2f7bff', width: 4 }) /* ds-ok */
  const pet = page._diceStage && page._diceStage.selectComponent && d.dice.scene === 'story' && page._diceStage.selectComponent('#pet')
  if ((arrived && !st.arrived || !arrived && u >= .5 && !st.sniffed) && !d.reducedMotion) {
    st.jump = arrived
    clearTimeout(page._leadPoseT)
    page._leadPoseT = setTimeout(() => {
      st.sniff = st.jump = false
      if (page._leadState === st && !page._themeHidden && !page._playDisposed) page._leadLay()
    }, arrived ? 900 : 1500)
  }
  if (arrived && !st.arrived) {
    st.arrived = true
    playArriveVibrate(page)
    if (pet && pet.hop && !d.reducedMotion) pet.hop(2)
  } else if (!arrived && u >= .5 && !st.sniffed) {
    st.pet = null
    st.sniffed = true
    st.sniff = !d.reducedMotion
    if (pet && pet.act && st.sniff) pet.act('sniff', 1500)
  }
  if (st.sniff && !arrived && st.pet) m.pet = st.pet
  else m.pet = { lat: latitude + (ahead.latitude - latitude) * t, lng: longitude + (ahead.longitude - longitude) * t }
  st.pet = m.pet
  m.leadJump = !!st.jump
  m.sniff = !!st.sniff && !arrived
  if (u >= .5 && page._diceRoadPickup) {
    const leg = run && run.leg, kit = (page._diceKit || {}).petKit
    const part = leg && leg.part && run.road && same(run.road.nodeId, m.id) && same(leg.stop, run.road.now)
    if (part) {
      const got = list(run.items).find(i => i.from === 'part' && same(i.stop, leg.stop))
      if (got || list(run.deeds).includes(leg.stop)) {
        if (st.taking && got) fly(page, st, { ...got, img: st.taking.img })
        st.taking = false
      } else if (kit) {
        const name = kit.things.partName(leg.part)
        if (name) m.carrying = { id: leg.part, name, part: true, stop: leg.stop, img: kit.things.PN[leg.part] ? kit.art.PROP_BASE + 'pic/p-' + leg.part + '.webp' : '' }
      }
    } else {
      const item = n.roadPickup || n.pickupItem
      if (item && !st.dug) {
        st.dug = true
        st.carrying = page._diceRoadPickup({ type: 'dig', item }).carrying
      }
      if (item) m.carrying = st.carrying
    }
  }
  if (st.badge) m.badgeDelta = 1
  m.petLook = petLook(page, m)
}

function fly(page, st, item) {
  st.badge = true
  const text = '获得 ' + item.name
  clearTimeout(page._roadPickupFlyT)
  clearTimeout(page._roadPickupBannerT)
  page.setData({ roadPickupBanner: { text, image: item.img || '', flying: !page.data.reducedMotion, badgeDelta: 1 } })
  page._roadPickupFlyT = setTimeout(() => {
    if (!page._playDisposed) page.setData({ 'roadPickupBanner.flying': false })
  }, 900)
  page._roadPickupBannerT = setTimeout(() => {
    if (!page._playDisposed) page.setData({ roadPickupBanner: null })
  }, 2200)
}

function take(page, m, id) {
  const st = page._leadState, item = m.carrying, d = page.data
  if (!st || !item || !same(item.id, id) || d.diceReview || !clear(d, true)) return
  if (page._isPlayAccountCurrent && !page._isPlayAccountCurrent()) return
  if (item.part) {
    const run = (page._runPanels || {}).run
    const stage = page._diceStage && page._diceStage.onAct ? page._diceStage : page.selectComponent('#diceStage')
    if (d.netOff || !stage || !stage.onAct || !run || !run.leg || run.leg.stop !== item.stop || run.leg.part !== id ||
      !same(run.road.nodeId, m.id) || !same(run.road.now, item.stop)) return
    if (st.taking) {
      // 只在总控确认这站领取丢包后重读。总控核对当前站再补交，在途连点仍不发。
      if (stage.state?.()?.lost === item.stop) stage.onAct({ detail: { type: 'refresh' } })
      return
    }
    st.taking = item
    stage.onAct({ detail: { type: 'pet.take', payload: { stop: item.stop, part: id, lead: true } } })
    return
  }
  const pk = page._diceRoadPickup({ type: 'tap', id })
  st.carrying = pk.carrying
  if (pk.badgeDelta) {
    const items = Object.values((d.themeBag || {}).items || {})
    const row = { ...item, kind: 'ITEM', quantity: 1, initial: item.name[0], image: item.img || item.image || '' }
    page.setData({ 'themeBag.items': items.concat(row), 'themeBag.counts.items': items.length + 1 })
    fly(page, st, item)
  }
  page._leadLay()
}

// 只接管图位变化的这一次按压。原生 tap 仍可用于读屏和静止时的点击。
function usedPress(page, e) {
  const press = page._stationUsed
  return !!press && e?.type === 'tap' && same(press.id, e.currentTarget.dataset.nodeid) && Date.now() < press.until
}

const methods = {
  onStationImageError(e) {
    const { src, nodeid } = e.currentTarget.dataset
    const d = this.data, n = pick(d)
    if (!src || this._playDisposed || this._playLeft || !same(n?.nodeId, nodeid)) return
    const m = d.dice.cards?.[nodeid]?.goMap ? d.dice.cards[nodeid] : d.dice.leads?.[n.chapterId]
    if (m?.picture?.src !== src) return
    require('./station-cache.js').discard(this, src)
    const files = this._stationPics?.files
    if (files) for (const [key, value] of files) if (value === src) files.set(key, null)
    this._leadLay()
  },
  onStationTouch(e) {
    const { nodeid, nav } = e.currentTarget.dataset
    if (e.type === 'touchstart') {
      this._stationUsed = null
      const pt = e.touches?.[0]
      this._stationPress = pt && e.touches.length === 1 ? { pt, nav, target: e.currentTarget, at: Date.now() } : null
      return
    }
    const down = this._stationPress, motion = this._stationMotion
    this._stationPress = null
    if (!down || e.type !== 'touchend' || !same(motion?.id, nodeid) || down.at > motion.until || !same(down.target.dataset.nodeid, nodeid)) return
    const pt = e.changedTouches?.[0]
    if (!pt || pt.identifier !== down.pt.identifier || Math.hypot(pt.clientX - down.pt.clientX, pt.clientY - down.pt.clientY) > 10) return
    this._stationUsed = { id: nodeid, until: Date.now() + 400 }
    const event = { ...e, currentTarget: down.target }
    if (down.nav) this.onDiceLead(event)
    else this.onSeatGo(event)
  },
  _refreshDiceReviewCards() {
    if (!this._playDisposed && active(this.data)) paint(this, { cards: cards(this) })
  },
  _leadLay(seat) {
    const d = this.data, ch = (d.chapter || {}).id
    if (!active(d) || this._playDisposed) return
    if (this._chapterReadCursor) {
      if (this._leadState) this._leadState.points = []
      const past = cards(this)
      if (d.dice.leads || d.dice.cards || d.dice.seat || d.dice.mini || Object.keys(past).length) {
        paint(this, { leads: null, cards: past, mini: null, seat: null })
        watchPet(this, null)
      }
      return
    }
    const leads = {}
    let hold = null
    const put = (id, n) => {
      if (!placed(n) && !visible(n)) return
      const isCur = same(id, ch) && !this._playLocationDeclined
      const dist = isCur ? freshDist(d, n, this._loc) : null
      const m = dist != null ? Math.ceil(dist / PACE) : 0
      const leadObj = { card: true, lead: true, id: n.nodeId, ch: id, name: n.name, mapTitle: mapTitle(n), addr: visible(n) || '', pin: point(n), result: m > 0 && m <= 60 ? '走过去 ' + m + ' 分钟' : '' }
      if (dist != null && m <= 60) {
        leadObj.player = { lat: this._loc.latitude, lng: this._loc.longitude }
        // 只用本段与当前定位相接的路网折线，拒绝把两站间的直线当步行路线。
        const leg = d.storyLeg
        const line = leg && leg.on && same(leg.toId, n.nodeId) && list(leg.polyline)[0]
        const pts = line && list(line.points)
        if (pts && pts.length > 2 && pts.every(p => p && placed({ lat: p.latitude, lng: p.longitude }))) {
          const end = pts[pts.length - 1]
          if (haversine(pts[0].latitude, pts[0].longitude, this._loc.latitude, this._loc.longitude) < 30 &&
              haversine(end.latitude, end.longitude, +n.lat, +n.lng) < 30) leadObj.path = [line]
        }
      }
      if (isCur && dist != null && typeof this._diceLeadProgress === 'function') {
        walk(this, leadObj, n, dist)
      } else if (isCur && this._leadState) this._leadState.points = []
      leads[id] = leadObj
    }
    // 旧章没有 stopdone 时，保留原站的完成小卡，不再生成章首大图。
    list(d.chapterPrior).forEach(c => {
      if (c.fold || list(c.items).some(p => p.kind === 'stopdone')) return
      const previous = find(d, d.dice.leads?.[c.id]?.id)
      const completed = n => allowed(n) && same(n.chapterId, c.id) && n.done && n.name && placed(n)
      const n = completed(previous) ? previous : list(d.nodes).find(completed)
      if (n) leads[c.id] = card(this, n, true)
    })
    if (!pending(this)) {
      const n = pick(d)
      if (n && !reading(d, n.nodeId)) put(ch, n)
    }
    else if (!same((seat || d.dice.seat || {}).id, this._quizLaid.id)) { const old = seat || d.dice.seat; hold = d.dice.on && old && old.h ? old : null; seat = null }
    const target = seat || d.dice.seat
    if (target && reading(d, target.id)) { seat = null; hold = null }
    const patch = { leads, cards: cards(this, seat) }
    const lead = leads[ch], current = lead && patch.cards[lead.id]
    // 地图图块只能由定位点生成。下面已有同站到站卡时，不再铺纯文字副本。
    if (current && !lead.pin) delete leads[ch]
    if (current?.goMap) {
      // 到站卡接替这一站的章首卡，步行时间保留在标题下。完成卡没有 goMap，拿不到定位和步行线。
      lead.covered = true
      if (lead.player) {
        WALK.forEach(k => { if (lead[k] !== undefined) current[k] = lead[k] })
        if (lead.u > 0 || lead.arrived) current.result = lead.leadText
      }
    }
    // 还在读上一站的回复：下一站的卡先不出，位置照占着，不然正文没接长页面会跳
    if (seat !== undefined) patch.seat = hold ? Object.assign({}, hold, { see: false }) : seat
    paint(this, patch)
    watchPet(this, current?.goMap ? current : lead)
    if (this._dicePet?.avoid) this._dicePet.avoid()
    if (this._next && this._next.track) this._next.track()
  },
  _leadAct(e) {
    if (usedPress(this, e)) return
    const d = this.data, { nodeid, ch } = (e.currentTarget || {}).dataset || {}
    if (!active(d) || this._playDisposed || this._themeHidden) return
    const n = find(d, nodeid), lead = (d.dice.leads || {})[ch]
    if (!allowed(n) || !same(n.chapterId, ch) || !placed(n) || !lead || !same(lead.id, nodeid)) return
    const current = (d.chapter || {}).id
    if (!same(current, ch) || this._chapterReadCursor || !same((pick(d) || {}).nodeId, nodeid)) return
    if (e.currentTarget.dataset.pickup != null) return take(this, lead, e.currentTarget.dataset.pickup)
    if (e.currentTarget.dataset.mini) {
      if (!d.diceReview && clear(d, true) && same((d.dice.mini || {}).id, nodeid)) this.openStoryMap()
      return
    }
    wx.openLocation({ latitude: +n.lat, longitude: +n.lng, name: n.name, address: visible(n) || '', scale: 17,
      fail: () => { if (!this._playDisposed && !this._themeHidden && same((this.data.chapter || {}).id, current) && same((pick(this.data) || {}).nodeId, nodeid) && this.diegetic) this.diegetic('暂时无法打开地图') } })
  },
  _cardReview(id) {
    if (this._playDisposed || this._themeHidden || !this.data.chapterFull || this.data.diceReview) return
    const next = cards(this), m = next[id]
    if (m && m.review) this._openDiceReview(m.id)
    else paint(this, { cards: next })
  },
}

// 同屏只有一只宠物：卡上那只露出来时，角落里的先让开
function watchPet(page, m) {
  const id = m && m.petLook && !m.done && page.createIntersectionObserver ? (m.lead ? 'diceLead' : 'dc-' + m.id) : ''
  if ((page._petEyeId || '') === id) return
  if (page._petEye) page._petEye.disconnect()
  page._petEye = null; page._petEyeId = id
  if (!id) { paint(page, { petAway: false }); return }
  const eye = page._petEye = page.createIntersectionObserver({ thresholds: [0, .35] })
  eye.relativeToViewport().observe('#' + id, r => {
    if (page._petEye === eye && !page._playDisposed) paint(page, { petAway: r.intersectionRatio >= .35 })
  })
}

// 观察章首本身，换章后旧回调失效。只有向上滚出才在顶栏保留路线入口。
function track(page, put) {
  let io, previousStation, dead = false, above = false
  function sync() {
    const d = page.data
    if (dead || page._playDisposed || page._themeHidden || !active(d)) return
    const ch = (d.chapter || {}).id, lead = (d.dice.leads || {})[ch]
    if (lead && (lead.player || lead.result) && (page._playLocationDeclined || freshDist(d, lead.pin, page._loc) == null)) {
      page._leadLay()
      return
    }
    const observedStation = d.chapterFull && lead && !lead.covered && lead.pin && !d.allDone && same(lead.id, (d.nextNode || {}).nodeId) ? [ch, lead.id].join('/') : ''
    if (previousStation !== observedStation) {
      if (io) io.disconnect()
      previousStation = observedStation; above = false; io = null
      if (observedStation && page.createIntersectionObserver) {
        const eye = io = page.createIntersectionObserver({ thresholds: [0, 0.001, 1] })
        eye.relativeToViewport({ top: -((d.chrome || {}).contentTop || 0) }).observe('#diceLead', untilLeft(page, r => {
          if (dead || io !== eye || !r || !r.boundingClientRect || !r.relativeRect) return
          above = r.boundingClientRect.bottom <= r.relativeRect.top
          sync()
        }))
      }
    }
    const maps = !!(!d.diceReview && !page._chapterReadCursor && (d.fmStyleReady || d.dice.on && d.fmStyleReady === false) && clear(d, true) && !d.navMap && !(d.previewEnding || {}).show && d.screen !== 'gamePlay')
    put({ maps, mini: maps && above && observedStation ? { id: lead.id, ch: lead.ch } : null })
  }
  let timer = null
  if (page.data.dice.on) timer = setInterval(sync, 100)
  return {
    track: sync, edge: e => e, touch() {}, act() {},
    locate() { if (!dead) { page._leadLay(); if (page._diceMapSync) page._diceMapSync() } },
    free() { dead = true; clearLeadTimers(page); if (timer) { clearInterval(timer); timer = null } if (io) io.disconnect(); put({ mini: null, maps: false }) },
  }
}

module.exports = { usedPress, paint, track, methods, pick, minutes, active, cardReviewState, current, revoke, cards, preview, projection }
