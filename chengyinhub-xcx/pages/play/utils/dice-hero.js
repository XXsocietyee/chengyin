'use strict'
// 只从正在展示的玩法取公开主体，不读题库或配置。
const { active } = require('./dice-lead.js')
const { origin } = require('./dice-frame.js')
const text = s => typeof s === 'string' ? s.trim() : ''
const rows = a => Array.isArray(a) ? a : []
const same = (a, b) => a != null && b != null && String(a) === String(b)
function subject(k, n) {
  let word = text(k.title), photo = ''
  switch (k.type) {
    case 'qa': if (k.mode !== 'type') return null; break
    case 'hangman': break
    case 'estimate': word = [word, text(k.unit)].filter(Boolean).join(' '); break
    case 'hidden': photo = text(n.gamePhoto); break
    case 'mixer': word = rows(k.tracks).map(t => text(t && t.label)).filter(Boolean).join(' · '); break
    case 'barter': {
      const names = rows(k.items).filter(x => x && rows(k.start).includes(x.id)).map(x => text(x.name))
      word = names.concat(rows(k.goals).map(g => text(g && g.label))).filter(Boolean).join(' · ')
      break
    }
    case 'testimony': word = text((rows(k.statements)[0] || {}).text); break
    case 'streetseq': word = text(k.prompt) || text((rows(k.icons)[0] || {}).label); break
    default: return null
  }
  return { word: word || text(n.name), photo }
}
function clear(p) {
  const job = p._cardHero
  if (!job) return
  clearTimeout(job.timer)
  p._cardHero = null
  if (!p._playDisposed && p.data.heroFlight) p.setData({ heroFlight: null })
}
function move(p, out, done) {
  const d = p.data, state = d.playKit || {}, k = state.kit, n = (d.advancedPlay || {}).node
  if (!active(d) || !d.modern || !d.chapterFull || d.reducedMotion || d.diceReview || p._chapterReadCursor ||
      p._chapterTrailNext || p._themeHidden || p._playDisposed || !k || !n || !d.advancedPlay.show || n.locked || n.history || n.readOnly ||
      state.quiz || state.pop || state.cam || !same(n.chapterId, (d.chapter || {}).id) ||
      (k.nodeId != null && !same(k.nodeId, n.nodeId)) || !/^\d+$/.test(n.nodeId)) return
  const id = n.nodeId, inline = !state.show
  if (inline && (state.card || k.present !== 'inline')) return
  const current = () => rows(d.nodes).some(x => x && same(x.nodeId, id) && same(x.chapterId, n.chapterId) &&
    !x.locked && !x.history && !x.readOnly && (out || !x.done))
  if (!current() || !out && (state.readyForBase || k.terminal)) return
  const art = subject(k, n)
  if (!art || !art.word && !art.photo) return
  const stamp = [id, k.type, k.sessionId].join(':')
  if (!out && p._heroShown === stamp) return
  p._heroShown = out ? '' : stamp
  const old = p._cardHero
  if (old && old.out === out && old.id === id && old.kit === k) return
  clear(p)
  const job = p._cardHero = { id, out, kit: k }, began = Date.now(), epoch = p._playLoadEpoch
  const from = !out && origin(p, id)
  const shellId = inline ? '#inlineKit-' + id : '#playKit'
  const live = () => job === p._cardHero && d.chapterFull && !p._themeHidden && !p._playDisposed && d.modern && active(d) &&
    !d.reducedMotion && !d.diceReview && !p._chapterReadCursor && same(n.chapterId, (d.chapter || {}).id) &&
    epoch === p._playLoadEpoch && current() && !p._chapterTrailNext && (out ? !(d.playKit || {}).kit || d.playKit.kit === k :
      (d.playKit || {}).kit === k && !!d.playKit.show !== inline && (d.advancedPlay || {}).show && same((d.advancedPlay.node || {}).nodeId, id))
  function later(f, ms) {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => {
      if (p._cardHero !== job) return
      if (!live()) return clear(p)
      try { f() } catch (_) { clear(p) }
    }, ms)
  }
  function fade() {
    if (p._cardHero !== job || job.fade) return
    if (!live()) return clear(p)
    job.fade = true
    p.setData({ heroFlight: { inline, opacity: 'transition:opacity 160ms;opacity:' + (out ? 0 : 1) } })
    later(() => clear(p), 170)
  }
  const style = r => 'translate(' + r.left + 'px,' + r.top + 'px)'
  function fly(a, b) {
    if (!live() || job.fade || job.flying) return
    job.flying = true
    const w = wx.getWindowInfo()
    if (![a, b].every(r => r && [r.width, r.height, r.left, r.top].every(Number.isFinite) &&
      r.width > 0 && r.height > 0 && r.top < w.windowHeight && r.left < w.windowWidth &&
      r.left + r.width > 0 && r.top + r.height > 0) || Date.now() - began > 160) return fade()
    const at = Date.now(), top = p._storyTop
    const size = 'width:' + a.width + 'px;height:' + a.height + 'px;transform-origin:0 0;'
    const render = (pos, opacity) => p.setData({ heroFlight: { ...art, id, inline, opacity, style: size + pos } })
    render('transform:' + style(a) + ' scale(1,1)', out ? 'opacity:1' : 'opacity:0')
    later(() => {
      if (Date.now() - at > 64 || p._storyTop !== top) return fade()
      render('transform:' + style(b) + ' scale(' + b.width / a.width + ',' + b.height / a.height +
        ');transition:transform 520ms cubic-bezier(.32,.72,.16,1),opacity 160ms 360ms;opacity:0',
      out ? 'transition:opacity 160ms;opacity:0' : 'transition:opacity 160ms 360ms;opacity:1')
      later(() => clear(p), 540)
    }, 20)
  }
  function target(r) {
    if (!live() || job.fade) return
    if (!r) return fade()
    const m = (d.dice.cards || {})[id]
    if (done && (!m || !m.done) && Date.now() - began < 100) return later(() => target(r), 20)
    if ((!m || !m.place) && from && from.top === p._storyTop && !art.photo && from.name === art.word) return fly(from.title, r)
    const cover = state.card && !done
    if (!cover && (!m || !same(m.id, id) || !same(m.ch, n.chapterId) || !!m.done !== !!done)) return fade()
    if (!cover && m.place && (art.photo || art.word !== m.name)) return fade()
    const sel = cover ? '#kitblk-' + id + (art.photo ? ' .chfull__kitcard-img' : ' .chfull__kitcard-title')
      : '#dc-' + id + (m.place ? ' .dc-title' : ' .dc-subject')
    later(fade, 100)
    p.createSelectorQuery().select(sel).boundingClientRect().exec(res => {
      const box = res && res[0]
      try { if (out) fly(r, box); else fly(box, r) } catch (_) { fade() }
    })
  }
  function measure() {
    const c = p.selectComponent(shellId)
    if (!c || !c.measureDiceHero || d.liteDevice) return fade()
    later(fade, 100)
    c.measureDiceHero(r => {
      if (job.measured || !live() || job.fade) return
      job.measured = true
      later(() => target(r), out ? 16 : 0)
    })
  }
  if (!out) {
    p.setData({ heroFlight: { ...art, id, inline, opacity: 'opacity:0' } })
    later(measure, 32)
  } else {
    p.setData({ heroFlight: { ...art, id, inline } })
    try { measure() } catch (_) { fade() }
  }
}

module.exports = { move, clear }
