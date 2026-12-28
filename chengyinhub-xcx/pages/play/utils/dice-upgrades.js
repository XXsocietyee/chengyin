'use strict'
// E1–E5 gameplay upgrade pure-logic helpers. No wx calls, no side effects.

const STUCK_IDLE_MS = 45000
const STUCK_MAX_ASK = 2
const LOST_SCENE_MAX_LINES = 5

const trim = s => typeof s === 'string' ? s.trim() : ''
const sameId = (a, b) => a != null && b != null && String(a) === String(b)

/**
 * E1: Real-location pet leading progress.
 * Monotonically non-increasing remainM, clamped to >= 0, static without location permission.
 */
function leadProgress({ totalM, remainM, prevM, hasLocation } = {}) {
  if (!hasLocation || !Number.isFinite(totalM) || totalM <= 0 || !Number.isFinite(remainM)) {
    return { mode: 'static' }
  }
  const raw = Math.max(0, remainM)
  const clamped = Number.isFinite(prevM) && prevM >= 0 ? Math.min(raw, prevM) : raw
  const nextRemain = Math.max(0, clamped)
  const progress = Math.max(0, Math.min(1, 1 - nextRemain / totalM))
  const arrived = nextRemain === 0
  return {
    mode: 'live',
    remainM: nextRemain,
    progress,
    arrived,
    vibrate: arrived,
    jump: arrived,
  }
}

/**
 * E2: Stuck hint prompt state.
 * Prompts only after 45,000 ms idle, max 2 times per question, never if !hasHint.
 */
function stuckHintState({ idleMs, askedCount, hasHint } = {}) {
  const count = Number.isFinite(askedCount) && askedCount > 0 ? Math.floor(askedCount) : 0
  const idle = Number.isFinite(idleMs) && idleMs > 0 ? idleMs : 0
  if (!hasHint) {
    return { shouldPrompt: false, askedCount: count, remaining: 0, reason: 'no_hint' }
  }
  if (count >= STUCK_MAX_ASK) {
    return { shouldPrompt: false, askedCount: count, remaining: 0, reason: 'max_reached' }
  }
  if (idle < STUCK_IDLE_MS) {
    return { shouldPrompt: false, askedCount: count, remaining: STUCK_MAX_ASK - count, reason: 'not_idle' }
  }
  const nextCount = count + 1
  return {
    shouldPrompt: true,
    askedCount: nextCount,
    remaining: STUCK_MAX_ASK - nextCount,
    reason: 'idle_timeout',
  }
}

// 还可以再掷或补点时，没有定下路上的输赢。
function roadResult(run) {
  const mid = run.mid
  if (!mid) return run.roadRoll
  if (!mid.final || typeof mid.ok !== 'boolean') return ''
  return mid.ok ? 'player_win' : 'pet_win'
}

function lastRollLine(run, authorLines, nodes = []) {
  if (!run || typeof run !== 'object') return ''
  const result = roadResult(run), lines = authorLines || {}, memo = run.memo || {}
  const written = trim((run.say || {}).end)
  if (written && written !== '最后一次，我陪你掷。') return written
  if (result === 'pet_win') return trim(lines.roadLose) || trim(memo.lost) || '路上那回是我赢的，你记得吧'
  const won = result === 'player_win'
  if (won && (trim(lines.roadWin) || trim(memo.won))) return trim(lines.roadWin) || trim(memo.won)

  // 只认走完的题。没有错题表和次数时，不能把缺记录当一次答对。
  let hard = run.mostRetried, ace = run.firstTry
  for (const a of Array.isArray(run.answers) ? run.answers : []) {
    if (!a || !a.stop || a.kind === 'story' || a.payload == null) continue
    const n = nodes.find(x => x && sameId(x.nodeId, a.nodeId))
    if (!n || !n.done || n.skipped || n.completionMode === 'SKIPPED' || n.revealed || n.visitedByTeam) continue
    const cfg = n.advancedConfig || {}
    const q = cfg[({ order: 'sort', sorting: 'classify', spell: 'hangman' })[a.kind] || a.kind] || cfg.qa
    const title = trim(q && q.title) || trim(n.name)
    if (!title) continue
    const misses = a.misses == null ? (run.misses || {})[a.stop] : a.misses
    if (Number.isSafeInteger(misses) && misses > 0) {
      if (!hard || misses + 1 > hard.attempts) hard = { title, attempts: misses + 1 }
    } else if (a.clean !== false && (a.clean === true || misses === 0 || (misses == null && run.misses))) ace = { title }
  }
  if (hard && trim(hard.title) && Number.isFinite(hard.attempts) && hard.attempts > 1) return `「${trim(hard.title)}」卡了你好久，我一直陪着`
  if (ace && trim(ace.title)) return `「${trim(ace.title)}」你一次就对了，我看见的`
  return won ? '路上那回，是你赢了我' : ''
}

function pickedList(raw) {
  if (raw instanceof Set) return Array.from(raw, x => String(x))
  return Array.isArray(raw) ? raw.filter(x => x != null && String(x).trim() !== '').map(String) : []
}

/**
 * E4: On-the-way pickup state machine.
 * Pet digs up item mid-walk (no popup/toast); deposits only on tap.
 * Deduplicates against storyPickedIds so E4 and G never grant the same item twice.
 */
function roadPickupState(state, event) {
  const src = state && typeof state === 'object' ? state : {}
  const storyPickedIds = pickedList(src.storyPickedIds)
  const bag = Array.isArray(src.bag) ? src.bag.slice() : []
  const carrying = src.carrying && typeof src.carrying === 'object' ? src.carrying : null
  const base = { carrying, bag, storyPickedIds, toast: '', popup: false, badgeDelta: 0 }
  if (!event || typeof event !== 'object') return base

  const hasPicked = id => storyPickedIds.some(x => sameId(x, id))

  if (carrying && hasPicked(carrying.id)) return { ...base, carrying: null }
  if (event.type === 'dig') {
    const item = event.item
    const id = item && item.id != null ? String(item.id).trim() : ''
    const name = item ? trim(item.name) : ''
    if (!id || !name || carrying || hasPicked(id)) return base
    return { ...base, carrying: { ...item, id, name } }
  }

  if (event.type === 'tap') {
    if (!carrying || !sameId(carrying.id, event.id)) return base
    const id = carrying.id != null ? String(carrying.id).trim() : ''
    if (!id) {
      return { ...base, carrying: null }
    }
    const name = trim(carrying.name)
    return {
      carrying: null,
      bag: bag.concat([carrying]),
      storyPickedIds: storyPickedIds.concat([id]),
      toast: '获得 ' + name,
      popup: false,
      badgeDelta: 1,
    }
  }

  return base
}

/**
 * E5: Dice-loss alternate scene.
 * Caps follow-up lines at 5; collectible item enters bag only once seen === true.
 */
function lostScene(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const lines = [].concat(src.lines || []).reduce((all, row) => all.concat(trim(row).split(/\r?\n/)), [])
    .map(trim)
    .filter(Boolean)
    .slice(0, LOST_SCENE_MAX_LINES)
  const seen = src.seen === true
  const rawItem = src.item && typeof src.item === 'object' ? src.item : null
  const item = rawItem && (rawItem.id != null || trim(rawItem.name)) ? rawItem : null
  const grantItem = !!(seen && item)
  return {
    lines,
    seen,
    item,
    grantItem,
    bagItem: grantItem ? item : null,
  }
}

module.exports = {
  STUCK_IDLE_MS,
  STUCK_MAX_ASK,
  LOST_SCENE_MAX_LINES,
  leadProgress,
  stuckHintState,
  roadResult,
  lastRollLine,
  roadPickupState,
  lostScene,
}
