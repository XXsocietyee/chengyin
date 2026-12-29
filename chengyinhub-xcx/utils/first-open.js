'use strict'
// 只在手机内存留本次首进的时间。开关只认布尔 true，开发版和体验版以外不读。
function start(entry) {
  try {
    const g = getApp().globalData
    if (g._firstClock) g._firstClock.stop()
    if (!['develop', 'trial'].includes(wx.getAccountInfoSync().miniProgram.envVersion) ||
        wx.getStorageSync('cy_first_open') !== true) return
    const t0 = Date.now(), rows = g.firstOpen = [], seen = new Set()
    let observer, timer
    function stop() {
      if (g._firstClock !== clock) return
      delete g._firstClock
      clearTimeout(timer)
      try { if (observer) observer.disconnect() } catch (_) {}
    }
    function mark(name, duration, pack) {
      if (g._firstClock !== clock || seen.has(name)) return
      const ms = Date.now() - t0
      if (duration === undefined) seen.add(name)
      rows.push({ name, ms, gap: ms - (rows.length ? rows[rows.length - 1].ms : 0), duration, pack })
    }
    const clock = g._firstClock = { mark, stop }
    mark(entry)
    timer = setTimeout(stop, 120000)
    // 微信可能成批送达。只取官方耗时和已知包名，不存路径、请求或业务数据。
    try {
      observer = wx.getPerformance().createObserver(list => {
        for (const e of list.getEntries()) {
          if (!['evaluateScript', 'downloadPackage', 'firstRender'].includes(e.name) || !Number.isFinite(e.duration)) continue
          const pack = e.packageName || e.moduleName
          mark(e.name, Math.round(e.duration), ['Play', 'Playkit', 'Playrun', 'Pass', 'subpackagePlay', 'subpackagePlaykit', 'subpackagePlayrun', 'pages/play', 'pages/playkit', 'pages/playrun', 'subpackagePass'].includes(pack) ? pack : undefined)
        }
      })
      observer.observe({ entryTypes: ['loadPackage', 'script', 'render'] })
    } catch (_) {}
    return clock
  } catch (_) {}
}
module.exports = { start }
