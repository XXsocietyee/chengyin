// 只记录已有读数，不加节点查询、计时器或 setData。s 区分同一毫秒，b 对齐同一轮 setData。
const fixed = false
function gate(d) {
  return !!(d.quiz?.returning || d.dice?.slip || !d.dice?.lock && !(d.quiz?.lock && d.playKit?.quiz && d.playKit?.show))
}

function attach(p) {
  if (p.renderer !== 'webview' || !['develop','trial'].includes(wx.getAccountInfoSync?.()?.miniProgram?.envVersion)) return
  let phase, s = 0, b = 0, y, prior = [], count = 0
  const log = p._q332 = (ev, key, value, extra) => {
    const d = p.data
    const row = { probe:'Q332', t:Date.now(), s:++s, b, fixed, ev, key, value, extra,
      top:p._storyTop, point:p._readPoint?.top, done:d.doneCount, ch:d.chapter?.id }
    if (ev === 'onStoryScroll') { row.scrollTop = key; row.scrollHeight = value }
    console.info('[Q332]', JSON.stringify(row))
    if (typeof wx._q332 === 'function') wx._q332(row)
  }
  p._qPatch = (patch = {}, chapter, done) => {
    const d = p.data, open = gate(d)
    b++
    const x = d.dice || {}
    const state = [x.scene, x.step, +!!x.veil, +!!x.lock, x.fade, +!!x.frame?.live, +!!x.petAway, +!!d.themeBackpackOpen, +!!d.playKit?.show, x.look].join('|')
    if (phase !== state) { phase = state; log('scene', state) }
    if (open !== y) {
      y = open
      log('scroll-y', fixed || y, !open, [!!d.dice?.lock,!!d.quiz?.lock,!!d.playKit?.quiz,!!d.playKit?.show,!!d.quiz?.returning,!!d.dice?.slip])
    }
    if (done !== d.doneCount) log('doneCount', done, d.doneCount)
    if (chapter !== d.chapter?.id) log('chapter', chapter, d.chapter?.id)
    if ('chapterFull' in patch) log('chapterFull', d.chapterFull)
    if ('chapterGameAnchor' in patch) log('anchor', d.chapterGameAnchor)
    const keys = Object.keys(patch)
    if (keys.some(k => k.startsWith('chapterPrior'))) {
      const next = (d.chapterPrior || []).map(c => [c.id,c.items?.length,c.fold || 0])
      log('chapterPrior', prior, next)
      prior = next
    }
    if ('paraLimit' in patch || keys.some(k => k.startsWith('chapterParas'))) {
      const n = d.chapterParas?.length
      log('chapterParas', count, n, [d.paraLimit, 'chapterParas' in patch ? 'all' : 'part'])
      count = n
    }
  }
  p._qSkip = (patch, changed, held) => {
    if (changed || patch.chapterParas || patch.chapterPrior || 'netOff' in patch || 'runState' in patch || 'routeCopy' in patch) log('skip', 'zero', held)
  }
  p._qEnd = mark => log('drop', p._storyTouching ? 'touching' : p._storyTouchAt !== mark.touch ? 'touch' : p._routeState?.sessionId !== mark.run ? 'run' : 'expired')
  p._qReason = (a, patch, moved) => {
    const d = p.data
    const why = [moved && 'moved', !d.chapterFull && 'closed', p._quizNow && 'quizNow',
      p._quizPlace && 'quizPlace', d.quiz?.returning && 'returning', d.playKit?.quiz && d.playKit.show && 'playKit',
      patch.chapterGameAnchor && 'anchor', a.id !== d.chapter?.id && 'chapter', a.run !== p._routeState?.sessionId && 'run',
      a.done !== d.doneCount && 'doneCount', a.touch !== p._storyTouchAt && 'touch']
    log('drop',why.filter(Boolean))
  }
  p._qFade = fade
  log('init')
  p._qPatch({chapterPrior:1,chapterParas:1},p.data.chapter?.id,p.data.doneCount)
}
function fade(e) {
  if (e.target?.dataset?.pane === 'pet') this._q332?.('fadeEnd', e.detail?.propertyName, e.timeStamp)
}
module.exports = { attach, gate, fade }
