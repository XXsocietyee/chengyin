'use strict'

// 只量页面根和常驻过场组件。列表回收屏外行时，单个查询本来就可能不回。
const WAIT = 2500, PERIOD = 3000
function check(page, q, resume) {
  page._stopViewCheck?.()
  const d = page.data
  if (d.isPreview || d.isMock || page._themeHidden || page._playDisposed ||
      typeof page.createSelectorQuery !== 'function' || wx.getDeviceInfo?.().platform !== 'android') return
  const scope = page._runSessionScope()
  if (!scope.routeSessionId || !scope.memberId) return
  let pulse, timer, watching = false, generation = 0
  function stop() {
    clearTimeout(pulse)
    clearTimeout(timer)
    if (page._stopViewCheck === stop) page._stopViewCheck = null
  }
  page._stopViewCheck = stop
  const open = () => page._quizNow === q && !q.done && !q.fold && !q.folded
  const current = () => page._stopViewCheck === stop && !page._themeHidden && !page._playDisposed &&
    page._isPlayAccountCurrent() && JSON.stringify(scope) === JSON.stringify(page._runSessionScope())
  const warning = () => typeof getApp === 'function' && getApp()?.globalData?.memWarn
  const blocked = () => page._systemUiCover || Date.now() - warning()?.at < PERIOD
  function next() {
    clearTimeout(timer)
    clearTimeout(pulse)
    if (!open()) return stop()
    watching = true
    generation++
    timer = setTimeout(() => round(false), PERIOD)
  }
  function round(last) {
    if (!current() || watching && !open()) return stop()
    if (blocked()) return next()
    const start = Date.now(), wait = watching ? PERIOD : WAIT, id = generation
    const ui = page._systemUiEpoch, warnings = warning()?.n
    let beat = 0
    pulse = setTimeout(() => { beat = Date.now() }, wait / 2)
    timer = setTimeout(function due() {
      const elapsed = Date.now() - start
      if (elapsed >= 0 && elapsed < wait) { timer = setTimeout(due, wait - elapsed); return }
      if (!current() || watching && !open()) return stop()
      // 系统界面、内存回收和脚本本身停顿都打断计数。
      if (blocked() || warnings !== warning()?.n || ui !== page._systemUiEpoch || !beat || beat - start > wait / 2 + 500 ||
          elapsed < wait || elapsed > wait + 500) return next()
      if (!last) return round(true)
      stop()
      recover(page, q, scope, resume)
    }, wait)
    // 进出题沿用双节点快查。首轮有回应后，每三秒只查页面根。
    const reply = () => { if (page._stopViewCheck === stop && id === generation) next() }
    try {
      for (const sel of watching ? ['.play'] : ['.play', '#lookTx']) page.createSelectorQuery().select(sel).boundingClientRect().exec(reply)
    } catch (_) { next() }
  }
  round(false)
}

function recover(page, q, scope, resume) {
  const key = 'cy_play_view_stalls'
  try { wx.setStorageSync(key, (Number(wx.getStorageSync(key)) || 0) + 1) } catch (_) {}
  if (page._quizNow === q) {
    const shell = q.stop ? page._diceStage?.selectComponent('#q-shell') : page.selectComponent('#qShell')
    if (shell?._snapshot?.() === false) return
  }
  if (page._runStarted && !page._persistRunSession(true)) return
  // 到站索引、开题编号已在发请求前写盘。只合并续读位置，绝不重放提交或替玩家开题。
  if (!resume.checkpoint(scope, q.nodeId, typeof wx.restartMiniProgram === 'function')) return
  const warned = typeof getApp === 'function' && getApp()?.globalData?.memWarn?.n
  require('./restart').save(wx, scope, q.nodeId, page.data.regId, warned && (() => {
    // 画面已停，不能等 setData 或 detached。先还节点上的画笔，再清共享图。
    const stage = page._diceStage
    const shell = q.stop ? stage?.selectComponent('#q-shell') : page.selectComponent('#qShell')
    let restore
    const pet = stage?.selectComponent('#pet')
    for (const free of [
      () => page._imgSleep?.(true),
      () => page._flyFree?.(),
      () => page._quizQuit(),
      () => { restore = shell?.releaseForRestart() },
      () => stage?.selectComponent('#run-feel')?._drop(),
      () => pet?._drop(),
      () => stage?._dice?.drop(),
      () => require('../components/run-pet/pool').trim()
    ]) {
      try { free() } catch (_) {} // 单个原生对象失效不能挡住后续回收和重启
    }
    return () => {
      if (page._playDisposed) return
      if (restore) restore()
      page._imgSleep?.(false)
      pet?._build?.()
    }
  }))
}

module.exports = { check }
