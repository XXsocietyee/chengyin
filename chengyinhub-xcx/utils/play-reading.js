'use strict'

// 回看只留同局最新回包，退出时重新校验。
function hold(p, route, apply) {
  if (!p._readBack || !p.data.dice.on || p.data.carol || !p.data.chapterFull) return false
  const run = p._routeState?.sessionId
  if (!run || run !== route.sessionId) {
    p._readBack = false
    p._heldRoute = null
    return false
  }
  if (!p._heldRoute || route.version >= p._heldRoute.version) p._heldRoute = { run, version: route.version, apply }
  return true
}

function leave(p, byHand) {
  const job = p._heldRoute
  p._heldRoute = null
  p._readBack = false
  p._readPoint = null
  if (byHand && !job) return
  const d = p.data
  p.setData({ 'chapterPick.show': false, chapterGameAnchor: '', storyBarTitle: '' }, () => {
    if (p._playDisposed || p._playLeft || p._readBack || !p._isPlayAccountCurrent()) return
    if (job && job.run === p._routeState?.sessionId) {
      p._lastActiveChapterId = null
      p._resumeSeat = true
      job.apply()
    } else if (d.dice.seat?.see) p._landAt('nextSeat')
    else p._landCurrent()
  })
}

// 等 _diceLaid 挂上站卡，再量站卡。
function seat(p) {
  const d = p.data, id = p._resumeSeat, card = d.dice.seat
  p._resumeSeat = null
  if (!card?.see || card.id !== d.nextNode?.nodeId || id !== true && id !== card.id || d.chapterGate.show) {
    p._landCurrent()
    return false
  }
  const gen = p._chEnterGen
  p.setData({ paraLimit: Math.max(d.paraLimit, d.chapterParas.length), chapterGameAnchor: 'nextSeat' })
  if (d.order !== 'gate') return false
  p._orderSpot(() => { if (gen === p._chEnterGen) p._orderDone('gate') }, 1000, card.id)
  return true
}

function title(p, id) {
  if (!p._readBack || !p.data.dice?.on) return id
  if (p._storyTouchAt === p._pickTouch) return p._pickId
  if (String(id) === String(p.data.chapter.id)) leave(p, true)
  return id
}

module.exports = { hold, leave, seat, title }
