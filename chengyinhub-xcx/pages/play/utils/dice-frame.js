'use strict'
// 只管故事页的卡框和总控外层。题壳可以提前收走，不等动画，也不重发动作。
const { active, paint } = require('./dice-lead.js')
const ease = 'cubic-bezier(.32,.72,.16,1)'
const full = 'translate(0px,0px) scale(1,1)'
const ms = 460

function clear(p) {
  const job = p._cardFrame
  if (!job) return
  clearTimeout(job.timer)
  p._cardFrame = null
  if (!p._playDisposed && p.data.dice.frame) paint(p, { frame: null })
}

function playing(p) {
  const d = p.data, quiz = d.quiz || {}, kit = d.playKit || {}
  return active(d) && !!(p._cardFrame || d.heroFlight || d.dice.scene === 'quiz' || d.diceReview || quiz.lock || quiz.show ||
    quiz.fold || kit.show || (d.advancedPlay || {}).show || d.screen === 'gamePlay')
}

// 玩法块可能在首帧替换卡。只沿用同次点击、同一滚动位置的可见框。
function remember(p, e) {
  const d = p.data, id = String((((e || {}).currentTarget || {}).dataset || {}).nodeid)
  const m = ((d.dice || {}).cards || {})[id]
  if (!active(d) || d.reducedMotion || !m || m.done || p._chapterReadCursor || !/^\d+$/.test(id)) return
  const mark = p._fromCard = { id, ch: m.ch, top: p._storyTop, epoch: p._playLoadEpoch, name: m.name, at: Date.now() }
  try {
    const sel = '#dc-' + id, query = p.createSelectorQuery()
    query.select(sel).boundingClientRect()
    query.select(sel + ' .dc-title').boundingClientRect()
    query.exec(r => {
      if (p._fromCard === mark && r && Date.now() - mark.at <= 100 && mark.top === p._storyTop) {
        mark.rect = r[0]; mark.title = r[1]
      }
    })
  } catch (_) { p._fromCard = null }
}
function origin(p, id) {
  const mark = p._fromCard
  p._fromCard = null
  if (mark && mark.id === String(id) && mark.top === p._storyTop && mark.epoch === p._playLoadEpoch &&
      String(mark.ch) === String((p.data.chapter || {}).id) && Date.now() - mark.at < 5000) return mark
}

function view(p, v, main = false) {
  const d = p.data, q = p._quizNow, old = p._cardFrame
  if (!main && old && old.main && v.scene === 'story') return
  if (v.scene !== 'quiz') {
    // 中途退出时题壳可能先走。让宠物和正文立刻接手，卡框自己收尾。
    if (old && !old.main && old.step === 'back' && v.scene === 'story' && old.box) {
      paint(p, { frame: { box: old.box } })
    } else clear(p)
    return
  }
  const step = v.step || '', out = !!step
  const allowed = () => active(d) && !p._playDisposed && !p._themeHidden && !d.reducedMotion && d.chapterFull &&
    !p._chapterReadCursor && !p._chapterTrailNext && !d.diceReview && !d.storyMap
  const side = !main && !q && p._diceStage && p._diceStage.data && p._diceStage.data.d && (p._diceStage.data.d['q-shell'] || {}).stop === 0
  if (!allowed() || side && (d.dice.past || {}).side || (!side && (!q || !q.sent || main === !!q.stop)) || !['', 'back', 'leave'].includes(step)) return clear(p)
  if ((old && old.q === q && old.step === step) || (!out && !main && d.dice.scene === 'quiz')) return
  clear(p)
  const id = q && q.nodeId, ch = (d.chapter || {}).id, stage = main ? d.quiz : p._diceStage
  const row = (d.nodes || []).find(n => String(n.nodeId) === id)
  if (!stage || !side && (!row || row.locked || row.history || row.readOnly)) return
  const from = !out && !side && origin(p, id)
  const job = p._cardFrame = { q, step, main, epoch: p._playLoadEpoch }, start = Date.now()
  function current() {
    if (p._cardFrame !== job) return false
    if (allowed() && job.epoch === p._playLoadEpoch && (main ? !p._quizNow && out || p._quizNow === q : stage === p._diceStage && p._quizNow === q) && ch === (d.chapter || {}).id) return true
    clear(p)
    return false
  }
  function later(fn, delay) {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => { if (p._cardFrame === job) { try { fn() } catch (_) { clear(p) } } }, delay)
  }
  function show(live, box) {
    job.box = box
    paint(p, { frame: main ? { main: live, box } : { live, box } })
  }
  function fade() {
    if (!current()) return
    job.faded = true
    show('transition:opacity 160ms;opacity:' + (out ? 0 : 1), '')
    later(() => clear(p), 170)
  }
  function draw(r) {
    if (!current() || job.faded) return
    const w = wx.getWindowInfo(), x = w.windowWidth, y = w.windowHeight
    if (!r || ![r.left, r.top, r.width, r.height, x, y].every(Number.isFinite) || x <= 0 || y <= 0 ||
        r.width <= 0 || r.height <= 0 || r.left >= x || r.top >= y || r.left + r.width <= 0 || r.top + r.height <= 0 ||
        p._storyTop !== job.top || Date.now() - start > 100) return fade()
    // 收高还在进行时不用半途的高度当终点。
    if (step === 'leave' && !side && ((d.dice.cards || {})[id] || {}).fold) {
      if (!job.sample) { job.sample = r; return later(measure, 32) }
      if (Math.abs(job.sample.height - r.height) > 1 || Math.abs(job.sample.top - r.top) > 1) return fade()
    }
    const card = 'translate(' + r.left + 'px,' + r.top + 'px) scale(' + r.width / x + ',' + r.height / y + ')'
    const base = 'transform-origin:0 0;transform:'
    const first = base + (out ? full : card) + ';transition:none;opacity:'
    show(first + (out ? 1 : 0), first + 1)
    const at = Date.now()
    later(() => {
      if (!current()) return
      if (Date.now() - at > 64 || job.top !== p._storyTop) return fade()
      const last = base + (out ? card : full) + ';transition:transform ' + ms + 'ms ' + ease + ',opacity 160ms '
      show(last + (out ? (ms - 160) + 'ms;opacity:0' : '0ms;opacity:1'),
        out ? base + card + ';transition:transform ' + ms + 'ms ' + ease + ',opacity 460ms;opacity:0' : last + '300ms;opacity:0')
      later(() => clear(p), ms + 16)
    }, 20)
  }
  function measure() {
    if (!current()) return
    const m = (d.dice.cards || {})[id]
    if (!side && step === 'leave' && (!m || !m.done) && Date.now() - start < 50) return later(measure, 20)
    if (!m && from && from.rect && !d.liteDevice) { job.top = from.top; return draw(from.rect) }
    if (!side && (!m || String(m.id) !== id || String(m.ch) !== String(ch) || !!m.done !== (step === 'leave') ||
        !/^\d+$/.test(id)) || d.liteDevice || !p.createSelectorQuery) return fade()
    job.top = p._storyTop
    later(fade, 90)
    try {
      p.createSelectorQuery().select(side ? '#diceSide >>> ' + (step === 'leave' ? '.sd__echo' : '.sd__go') : '#dc-' + id).boundingClientRect().exec(rows => {
        try { draw(rows && rows[0] || from && from.rect) } catch (_) { fade() }
      })
    } catch (_) { fade() }
  }
  if (!out) show('opacity:0;transition:none', '')
  later(measure, out ? 16 : 0)
}

function main(p, step) {
  if (!p._quizNow || p._quizNow.stop || !p.data.modern || p._quizNow.done) return
  view(p, { scene: 'quiz', step }, true)
}

module.exports = { view, clear, playing, main, remember, origin }
