'use strict'

// 逐字键盘由 playKit 原位判定。题壳的「已过，等自动到站」不适用。
const hero = require('./dice-hero.js')
const { canContinue } = require('./playkit-r5-segments.js')
const { pickPlayKit } = require('./playkit-view.js')
const sent = new WeakMap()
const same = (a, b) => a != null && String(a) === String(b)
const keyboard = k => k && k.type === 'hangman' && k.inputMode === 'keyboard'
const current = page => page.data.playKit?.kit
const holding = page => !!current(page)?.waitContinue

function applies(page, view) {
  const d = page.data, n = d.advancedPlay.node, h = view.playKit?.hangman
  return d.modern && d.chapterFull && !d.carol && !d.isPreview && !d.isMock && !page._quizNow &&
    n && !n.done && !n.history && !n.readOnly && !view.challenge && !view.branch?.currentStep &&
    !view.config?.check?.enabled && view.sessionId != null && h && h.inputMode !== 'pool' &&
    (d.dice.on || view.present !== 'inline' || d.playKit.show)
}

// 当次回话留给本题，不再同时弹一次 R5 结果。终局的重试仍由原入口接。
function panel(page, view) {
  if (!applies(page, view) || !view.outcomeFeedback || ['FAILED', 'EXPIRED'].includes(view.status)) return view
  return keyboard(pickPlayKit(view, new Date())) ? { ...view, outcomeFeedback: null } : view
}

function submit(page, kit) {
  if (keyboard(kit) && !kit.solved && !page._quizNow) {
    sent.set(page.data.advancedPlay, { sessionId: kit.sessionId, version: kit.version })
  }
}

function take(page, view, state) {
  const k = state.kit, old = current(page)
  if (!keyboard(k) || !applies(page, view)) return page._quizTake(state)
  const seg = view.playKit.hangman, fb = view.outcomeFeedback
  const repeated = keyboard(old) && same(old.sessionId, k.sessionId) && same(old.version, k.version)
  const active = page.data.advancedPlay, last = sent.get(active)
  if (last && same(last.sessionId, k.sessionId) && Number(k.version) > Number(last.version)) {
    sent.delete(active)
    if (!k.solved && (seg.lastCorrect === false || fb?.outcome === 'FAIL' ||
        k.wrongFeedback || k.slots.some(s => s.kind === 'FILLED'))) page._diceStopped()
  }
  if (k.terminal) return page._quizTake(state)
  if (page._reviewScope) page.onCloseDiceReview()
  page._quizSeatNow()
  if (!k.solved && fb?.outcome === 'FAIL' && !k.wrongFeedback) k.wrongFeedback = fb.reply || ''
  if (k.solved) {
    // 同版本 /state 不一定带动作回执。只在同局同版补缺，不能跨题沿用。
    if (repeated && old.solved) {
      k.feedback = k.feedback || old.feedback
      if (!k.after && old.after) k.after = old.after
      if (old.outcomeRules?.pass && !fb) k.outcomeRules = { ...k.outcomeRules, pass: old.outcomeRules.pass }
    }
    if (fb?.outcome === 'PASS') {
      const pass = k.outcomeRules?.pass || {}
      k.outcomeRules = { ...k.outcomeRules, pass: { ...pass, reply: fb.reply || pass.reply, images: fb.images || pass.images } }
    }
    k.waitContinue = true
  }
  // readyForBase 是服务端放行条件。页面的自动继续、退出继续不能消费它。
  return { ...state, show: true, pop: false, card: false, readyForBase: false }
}

function retry(page) {
  if (holding(page)) {
    const pk = page.selectComponent('#playKit')
    if (pk && typeof pk.retryContinue === 'function') pk.retryContinue()
  }
}

function next(page) {
  if (!holding(page)) return false
  hero.clear(page)
  const active = page.data.advancedPlay, game = page._advancedGameComponent()
  const k = current(page)
  if (page._advancedReadyIntent || !active.show || !page.data.playKit.show || !page._isPlayAccountCurrent()) return true
  const go = () => {
    if (page._playDisposed || !page._isPlayAccountCurrent() || page.data.advancedPlay !== active ||
        !holding(page) || !same(current(page).sessionId, k.sessionId) || page._advancedReadyIntent) return
    const s = game?.data.state
    if (page._themeHidden || !s || game !== page._advancedGameComponent() || !same(s.sessionId, k.sessionId) ||
        !same(s.version, current(page).version) || !s.playKit?.hangman?.solved || !game.continueBase()) retry(page)
  }
  // 判对和放行可能分两次到。只在玩家点继续时核对，不重交、不轮询。
  if (game && !canContinue(game.data.state)) game.refreshState().then(go)
  else go()
  return true
}

// 路线复核通过后，在收起整屏的前一帧让正文接管。沿用到站失败回退和落章顺序。
function land(page, node) {
  if (!holding(page)) return false
  const done = page.data.nodes.some(n => same(n.nodeId, node.nodeId) && n.done)
  const settled = page._routeState?.nodeStates?.[node.nodeId] === 'COMPLETED'
  // 线性路线可能先回完成事实，稍后才有正文。先按同一套落章逻辑挡住旧站。
  if (!done && page._quizLay) lay(page, node)
  if (!done && !settled) return false
  page._advancedReadyIntent = null
  page._playKitNodeId = null
  page.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } },
    () => done ? page.openChapterFull() : page.loadData(false))
  return true
}

function lay(page, node) {
  const kit = current(page), nodeId = String(node.nodeId)
  const attempts = page._advancedGameComponent()?.data.state?.playKit?.hangman?.attempts
  const q = { kit, nodeId, top: page._storyTop, hints: node.usedHints || [], slip: node.diceAttempts > 1 || attempts > 1,
    read: { text: kit.feedback }, tail: { text: kit.after?.reply || kit.outcomeRules?.pass?.reply } }
  page._quizDid = { ...page._quizDid, [nodeId]: true }
  page._quizLay(q, true)
  page._landGo?.()
}

module.exports = { panel, submit, take, holding, next, retry, land }
