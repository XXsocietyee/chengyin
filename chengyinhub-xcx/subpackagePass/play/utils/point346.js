'use strict'

// E346 红米诊断。只读尺寸和滚动值，正文、局号和站名不入日志。
function attach(p, relay) {
  if (!['develop','trial'].includes(wx.getAccountInfoSync?.()?.miniProgram?.envVersion) || p._playLeft || p._playDisposed) return
  const t = Date.now(), timers = new Set()
  let state, scene, pass = 0, last = 0, serial = 0
  const n = v => Number.isFinite(v) ? Math.round(v) : '-'
  const log = (k, ...values) => console.info('[E346] ' + [Date.now()-t, pass, scene, k, ...values].join(' '))
  const source = () => (new Error().stack?.match(/[a-zA-Z0-9_-]+\.js:\d+(?::\d+)?/g) || []).slice(2,6).join('/')
  const box = why => {
    if (!p.data.chapterFull || p._playDisposed || p._playLeft) return
    const id = ++serial, at = Date.now()
    p.createSelectorQuery().select('.chfull__scroll').fields({ rect:true, size:true, scrollOffset:true })
      .select('#nextSeat').boundingClientRect().select('#chapter-cur').boundingClientRect()
      .select('#storyTail').boundingClientRect().exec(relay(p, ([b,seat,chapter,end]) => {
        const y = r => r && b ? r.top-b.top : NaN
        log('box',id,why,at-t,Date.now()-at,...[p._storyTop,b?.scrollTop,b?.scrollHeight,b?.width,b?.height,y(seat),seat?.height,y(seat)+b?.scrollTop,y(chapter),y(end)].map(n))
      }))
  }
  function stop() {
    timers.forEach(clearTimeout)
    timers.clear()
  }
  p._p346 = (k,a,b) => {
    if (k === 'off') { stop(); p._p346 = null; return }
    if (k === 'scroll') {
      log(k,n(a.scrollTop),n(a.scrollHeight),n(a.deltaY),+!!p._storyTouching)
      if (Date.now() - last > 140) { last = Date.now(); box(k) }
      return
    }
    if (k !== 'set') { log(k,a,b,source()); return }
    const d = p.data, x = d.dice || {}, was = scene
    scene = x.scene
    if (was !== scene && scene === 'pet') pass++
    const anchor = d.chapterGameAnchor || ''
    const next = [+!!d.chapterFull,d.order,+!!x.lock,+!!x.veil,+!!d.themeBackpackOpen,
      d.chapterPrior?.length,d.chapterParas?.length,d.paraLimit,d.doneCount,n(x.floor),n(x.edge?.top),n(x.edge?.bottom),
      n(x.seat?.h),+!!x.way,+!!x.gate,+!!p._storyTouching,anchor.replace(/\d+/g,'#')].join(',')
    if (was !== scene || state !== next || a.chapterParas || a.chapterPrior || a.chapterGameAnchor) {
      state = next
      log('set',n(p._storyTop),next,a.chapterParas?'rows':'',a.chapterPrior?'prior':'',a.chapterGameAnchor?source():'')
    }
    if (was !== scene || a.chapterGameAnchor || a.chapterParas || a.chapterPrior) box('change')
    if (was === scene) return
    stop()
    if (scene !== 'story' && scene !== 'pet') return
    for (const ms of (was === 'pet' ? [160,400,540,680,850,1100,1600,2400] : [400,1200])) {
      const timer = setTimeout(() => { timers.delete(timer); box(ms) }, ms)
      timers.add(timer)
    }
  }
  log('start')
  p._p346('set',{})
}
module.exports = { attach }
