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

/**
 * E3: Last-roll callback line (reused verbatim in passport).
 * Prefers author-written lines matching the actual road roll result,
 * otherwise falls back to real run events in strict priority order.
 */
function lastRollLine(run, authorLines) {
  if (!run || typeof run !== 'object') return ''
  const author = authorLines && typeof authorLines === 'object' ? authorLines : {}
  if (run.roadRoll === 'pet_win') {
    return trim(author.roadLose) || '路上那回是我赢的，你记得吧'
  }
  if (run.roadRoll === 'player_win') {
    return trim(author.roadWin) || '路上那回，是你赢了我'
  }
  const retried = run.mostRetried
  if (retried && typeof retried === 'object') {
    const title = trim(retried.title)
    if (title && Number.isFinite(retried.attempts) && retried.attempts > 1) {
      return `『${title}』卡了你好久，我一直陪着`
    }
  }
  const firstTry = run.firstTry
  if (firstTry && typeof firstTry === 'object') {
    const title = trim(firstTry.title)
    if (title) {
      return `『${title}』你一次就对了，我看见的`
    }
  }
  return ''
}

function pickedList(raw) {
  if (raw instanceof Set) return Array.from(raw, x => String(x))
  return Array.isArray(raw) ? raw.filter(x => x != null && String(x).trim() !== '').map(String) : []
}

/**
 * E4: On-the-way pickup state machine.
 * Pet digs up item mid-walk (no popup/toast); deposits into bag on arrival.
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

  if (event.type === 'dig') {
    const item = event.item
    const id = item && item.id != null ? String(item.id).trim() : ''
    const name = item ? trim(item.name) : ''
    if (!id || !name || carrying || hasPicked(id)) return base
    return { ...base, carrying: { ...item, id, name } }
  }

  if (event.type === 'arrive') {
    if (!carrying) return base
    const id = carrying.id != null ? String(carrying.id).trim() : ''
    if (!id || hasPicked(id)) {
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
  const lines = (Array.isArray(src.lines) ? src.lines : [])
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
  lastRollLine,
  roadPickupState,
  lostScene,
}
