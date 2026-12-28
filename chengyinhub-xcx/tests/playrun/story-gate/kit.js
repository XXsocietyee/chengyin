'use strict'
// story-in/kit.js 那一页，到站换回页面自己的 arrive：先问局号再交，同一个编号只算一次，回话照现有接口。w.off 断网，w.lag 回话慢几毫秒，w.far 说太远，w.run 是第几局。
const fs = require('node:fs'), path = require('node:path'), S = require('../story-in/kit.js'), H = require('../../helpers/route-playthrough-page.js'), { sleep, X } = S, { mock } = require('../story-page/kit.js')
let people = 0
const ALL = [1, 2, 3, 4, 5, 6, 7, 8]
async function open(o) {
  o = Object.assign({ sky: true, user: 'sg' + process.pid + '-' + (++people) }, o)
  // 局号照真的来：掷了开局才有这一局，从那以后 /nodes、路线、到站给的都是它
  const rid = () => { const r = mock.call(o.user, 'GET', '/api/play/check/run/state', { topicId: '1' }); return String((r.data || {}).sessionId || '') }
  const route = () => { const next = ALL.find((i) => !w.done.has(i)); return { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: rid(), version: w.done.size + 1, currentNodeId: next ? 9000 + next : null, recommendedNodeId: next ? 9000 + next : null, nodeStates: Object.fromEntries(ALL.map((i) => [9000 + i, w.done.has(i) ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } }
  const body = (d) => { d.routeState.sessionId = rid(); if (o.body) o.body(d) }
  const w = await S.open(Object.assign({}, o, { body })), p = w.page, was = w.app.sendRequest, keys = o.keys || new Map()
  w.rid = rid; w.keys = keys; w.posts = []; w.off = !!o.off; w.lag = 0; w.frames = []; p.data.netOff = false
  const params = p._startModeParams, own = H.loadPageConfig(), fresh = own.arrive; ['_runSessionScope', '_sessionKey', 'refreshRouteState'].forEach((k) => { p[k] = own[k] }); p._capturePlayLoginContext = () => ({ generation: '0' })
  p.arrive = function (id, via) { w.sent.push(Object.assign({ n: Number(id) - 9000 }, params.call(p))); return fresh.call(p, id, via) }
  global.wx.getSetting = (g) => g.success({ authSetting: { 'scope.userLocation': o.auth !== false } })   // 微信里授权过
  w.app.sendRequest = (r) => {
    if (w.off) { setImmediate(() => r.fail({ errMsg: 'request:fail' })); return }
    const say = (v) => setTimeout(() => r.success(v), w.lag), q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data || {}
    if (r.url === '/api/play/route-state') return say({ code: 200, data: { routeState: route() } })
    if (r.url === '/api/play/action-context') return say({ code: 200, data: { routeSessionId: rid(), expectedRouteVersion: w.done.size + 1 } })
    if (r.url === '/api/play/arrive' || r.url === '/api/play/action-receipt') {
      if (r.method === 'POST') w.posts.push(q)
      if (w.far) return say({ code: 500, intentTerminal: true, reasonCode: 'ARRIVE_TOO_FAR', msg: '离起点太远' })
      const n = Number(q.nodeId) - 9000; let back = keys.get(q.routeActionId)
      if (!back) { const first = !w.done.has(n); if (first) { w.call('GET', '/dev/stop', { topicId: 1, stop: n, kind: 'image' }); w.done.add(n) } back = { nodeId: 9000 + n, done: w.done.size, firstTime: first, completionMode: 'SOLVED', routeState: route() }; keys.set(q.routeActionId, back) }
      if (w.deaf) { setImmediate(() => r.fail({ errMsg: 'request:fail' })); return }   // 到了，回话丢了
      return say({ code: 200, intentTerminal: true, data: back })
    }
    was(r)
  }
  /** 屏上那几样，照 index.wxml 自己的条件 */
  const set = p.setData; p.setData = (x, cb) => { set(x, cb); const r = up(p.data); w.frames.push(r) }
  w.count = () => p.data.nodes.filter((n) => n.done).length
  w.up = () => up(p.data)
  return w
}
const SRC = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), WXS = {}; new Function('module', 'getRegExp', /<wxs module="plim">([\s\S]*?)<\/wxs>/.exec(SRC)[1])(WXS, (s) => new RegExp(s))
const IF = (re) => new Function('d', 'plim', 'with (d) { return !!(' + re.exec(SRC)[1] + ') }')
const OUT = IF(/<block wx:if="\{\{([^"]*)\}\}"><block wx:if="\{\{!dice\.way\}\}">/), WAY = IF(/<block wx:if="\{\{(!dice\.way)\}\}">/), ROW = IF(/<view wx:if="\{\{([^"]*)\}\}" class="nxd"[^>]*id="diceNext"/)
const HID = new Function('d', 'with (d) { return ' + /id="nextSeat" style="[^"]*\{\{(dice\.seat\.see[^}]*)\}\}"/.exec(SRC)[1] + ' }')
/** { seat: 空位看得见、里面是哪一站的卡, go: 「去起点」老卡在, next: 章末「轻点」那一行在, old: 站点卡、老面板 } */
function up(d) {
  d = Object.assign({ carol: false, badgeNextHeld: false, medal: { show: false }, rewardDrop: { show: false }, kitReady: false }, d)
  const k = d.playKit || {}, see = d.chapterFull && !d.storyMap && !(d.quiz && d.quiz.veil)
  return { seat: !!see && !!d.dice.seat && !HID(d), go: !!see && WXS.exports.head(d.chapterParas, d.paraLimit).some((x) => x.kind === 'gostart'), next: !!see && WAY(d, WXS.exports) && OUT(Object.assign({ modern: d.modern === true }, d), WXS.exports) && ROW(d, WXS.exports), old: !!(d.sheet && d.sheet.show) || !!(k.kit && !k.quiz && k.show) }
}
/** 退出，再进来：同一个人、同一台手机、服务器上还是那一局 */
async function again(t, a, o) {
  const store = a.kept(); a.close()
  const b = await open(Object.assign({ user: a.user, done: a.done, keys: a.keys, store, body: a.body, kinds: a.kinds }, o)); t.after(() => b.page._playDisposed || b.close()); b.srv.sessions = a.srv.sessions; b.srv.seq = a.srv.seq; await b.enter(); return b
}
async function start(t, o) { const w = await open(o); w.body = (o || {}).body; w.kinds = (o || {}).kinds || ['choice']; t.after(() => w.page._playDisposed || w.close()); await w.opening(); await w.ready(1); return w }
const desk = (m) => !/开启定位/.test(m.title)   // 定位点「暂不开启」，桌面完成点「开始」
module.exports = { ...S, open, again, start, desk, up, sleep, X }
