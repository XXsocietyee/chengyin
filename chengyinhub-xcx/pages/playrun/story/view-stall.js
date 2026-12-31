'use strict'

// 只量页面根和常驻过场组件。列表回收屏外行时，单个查询本来就可能不回。
const { isSkyline } = require('../core/canvas-host.js')
const WAIT = 2500
function check(page, q, resume) {
  page._stopViewCheck?.()
  const d = page.data
  if (!isSkyline(page) || d.isPreview || d.isMock || page._themeHidden || page._playDisposed ||
      typeof page.createSelectorQuery !== 'function' || wx.getDeviceInfo?.().platform !== 'android') return
  const scope = page._runSessionScope()
  if (!scope.routeSessionId || !scope.memberId) return
  let pulse, timer
  function stop() {
    clearTimeout(pulse)
    clearTimeout(timer)
    if (page._stopViewCheck === stop) page._stopViewCheck = null
  }
  page._stopViewCheck = stop
  function round(last) {
    const start = Date.now()
    let beat = 0
    pulse = setTimeout(() => { beat = Date.now() }, WAIT / 2)
    timer = setTimeout(function due() {
      const elapsed = Date.now() - start
      if (elapsed >= 0 && elapsed < WAIT) { timer = setTimeout(due, WAIT - elapsed); return }
      // 脚本本身被挂起或长时间阻塞，不能把恢复时积压的定时器当作画面停住。
      if (page._stopViewCheck !== stop || !beat || beat - start > WAIT / 2 + 500 || elapsed < WAIT || elapsed > WAIT + 500 ||
          page._themeHidden || page._playDisposed || !page._isPlayAccountCurrent() ||
          JSON.stringify(scope) !== JSON.stringify(page._runSessionScope())) return stop()
      if (!last) return round(true)
      stop()
      recover(page, q, scope, resume)
    }, WAIT)
    try {
      for (const sel of ['.play', '#lookTx']) page.createSelectorQuery().select(sel).boundingClientRect().exec(stop)
    } catch (_) { stop() } // 查询没发出去，不能据此重开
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
