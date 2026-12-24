'use strict'
// 一条请求什么时候发。玩家的动作(POST)先走;后台的等画面稳了、没有动作在路上,一条一条发,最多等 10 秒。
// 微信同时最多 10 条 wx.request:https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html
// later:1 = 等画面稳(前台的都回来 600 毫秒)和动作;2 = 同 1,排在最前;'act' = 只等动作;'new' = 马上发,不和别人合
const CALM = 600, MAX = 10000
// 不是玩家按出来的 POST,不算动作
const IDLE = /\/(team\/trail\/|reactive\/line|topic\/info-to-user|run-session\/)/
// 在路上时不发第二条、拿同一个结果的读
const ONCE = /^\/api\/play\/(nodes|run-session|theme\/state|check\/run\/state|action-context|character|journey\/casebook)$/

let lane = null
function createLane(stamp, analytics) {
  let acts = 0, fore = 0, back = 0, calmAt = 0, timer = 0, queue = [], same = Object.create(null)
  const act = () => {
    const off = analytics.hold()
    let on = true
    acts += 1; same = Object.create(null)   // 动作一来一回之间读到的都可能是旧的
    return () => { if (!on) return; on = false; acts -= 1; same = Object.create(null); off(); pump() }
  }
  const start = (job) => {
    job.go = null
    if (job.stamp !== stamp()) { job.drop(); return }   // 排着的时候换了账号:不拿新账号去问
    if (job.later) back += 1; else if (!job.end) fore += 1
    try { job.fire() } catch (e) { job.done(); throw e }   // 没发出去也要放行后面的
  }
  function pump() {
    if (timer) clearTimeout(timer)
    timer = 0
    const next = queue.find(ready)
    if (next) run(next)
    else if (queue.length && !acts && !fore && !back) timer = wait(() => { calmAt = 0; pump() }, calmAt - Date.now())
  }
  const ready = (j) => !acts && (j.later === 'act' || !back && !fore && Date.now() >= calmAt)
  const run = (j) => { clearTimeout(j.t); queue = queue.filter((x) => x !== j); start(j) }
  function wait(fn, ms) { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t }   // 单测进程不为它多等
  lane = {
    act,
    key: (url, method, data) => method === 'GET' ? url + '?' + JSON.stringify([stamp(), data || {}]) : '',
    /** 同一条还在路上(或还排着):拿它的结果;前台来要的,排着的马上发 */
    join(key, later) {
      const hit = same[key]
      if (!hit || later === 'new') return null
      if (!later && hit.job.go) { hit.job.later = 0; run(hit.job) }
      return hit.p.then((r) => hit.copy == null ? r : Object.assign({}, r, { data: JSON.parse(hit.copy) }))
    },
    /** 登记并发出(或排上)。fire 真的发;drop 不发了,照作废收尾。回一个收尾函数,回来时调 */
    open(o) {
      const job = Object.assign({ stamp: stamp(), go: true }, o)
      const poster = o.method === 'POST' && !IDLE.test(o.url)
      if (poster) job.end = act()
      const keep = o.key && o.later !== 'new' && ONCE.test(o.url) ? { job, copy: null } : null
      if (keep) same[o.key] = keep
      job.done = (r) => {
        if (keep && same[o.key] === keep) delete same[o.key]
        if (keep && r && r.data && typeof r.data === 'object') keep.copy = JSON.stringify(r.data)   // 各拿各的一份,谁改了都不碰别人
        if (job.over || job.go) return
        job.over = true
        if (job.end) job.end(); else if (job.later) back -= 1; else { fore -= 1; calmAt = Date.now() + CALM }
        pump()
      }
      job.keep = (p) => { if (keep) keep.p = p; return p }
      job.send = () => {
        if (job.later === 'new') job.later = 0
        if (!job.later || ready(job)) { start(job); return }
        if (job.later === 2) queue.unshift(job); else queue.push(job)
        job.t = wait(() => run(job), MAX)
        pump()
      }
      return job
    },
    /** 离开页面:还排着的不发了 */
    clear() { if (timer) clearTimeout(timer); timer = 0; const old = queue; queue = []; old.forEach((j) => { clearTimeout(j.t); j.go = null; j.over = true; j.drop() }) },
  }
  return lane
}
/** 不走 req 的动作(玩法组件自己发的)也说一声:发出去时调,回来调返回的那个 */
const act = () => (lane ? lane.act() : () => {})

module.exports = { createLane, act, CALM, MAX }
