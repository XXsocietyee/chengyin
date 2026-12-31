'use strict'

// 微信有时在重启后落到首页。磁盘交接只在冷启动取一次，不接受外部传来的任意跳转地址。
const KEY = 'cy_play_restart', HOME = 'pages/index/index', PLAY = 'pages/play/index'
const path = r => PLAY + '?playRecovery=' + r.at
const id = x => /^[1-9]\d{0,18}$/.test(String(x)) && (typeof x === 'string' || Number.isSafeInteger(x))
function current(app, r) {
  const age = Date.now() - r.at
  return age >= 0 && age <= 120000 && r.memberId === String(app.getUserID()) && app.getUsageConsent().granted()
}

function save(wx, scope, nodeId, registrationId) {
  const options = scope.activityId ? { activityId: scope.activityId } : { topicId: scope.topicId }
  if (registrationId) options.registrationId = registrationId
  const r = { memberId: String(scope.memberId), routeSessionId: String(scope.routeSessionId), nodeId: String(nodeId),
    topicId: String(scope.topicId || ''), options, at: Date.now() }
  try { wx.setStorageSync(KEY, r) } catch (_) { return }
  const fail = () => {
    try { if (wx.getStorageSync(KEY)?.at === r.at) wx.removeStorageSync(KEY) } catch (_) {}
  }
  try { wx.restartMiniProgram({ path: path(r), fail }) } catch (_) { fail() }
}

function launch(app, wx, e) {
  app._playRestart = null
  let r
  try {
    r = wx.getStorageSync(KEY)
    if (!r) return
    wx.removeStorageSync(KEY)
  } catch (_) { return }
  const dest = String(e?.path || HOME).replace(/^\//, '')
  if (dest === PLAY) console.info('[play-restart] launch play')
  else if (dest === HOME) console.info('[play-restart] launch home')
  else return
  if (app.pendingDoorScene || app.pendingPlayerInvite || e?.query?.topicId || e?.query?.activityId) return
  if (!Number.isSafeInteger(r.at) || !id(r.memberId) || !id(r.routeSessionId) || !id(r.nodeId) || !current(app, r)) return
  const o = r.options
  if (!o || !id(o.activityId || o.topicId) || (o.registrationId && !id(o.registrationId))) return
  if (Object.keys(o).some(k => !['activityId', 'topicId', 'registrationId'].includes(k))) return
  app._playRestart = r
}

function fromHome(app, wx) {
  const r = app._playRestart
  if (!r) return false
  if (r.sent || !current(app, r)) { app._playRestart = null; return false }
  r.sent = true
  console.info('[play-restart] home to play')
  wx.redirectTo({ url: '/' + path(r), fail() {
    app._playRestart = null
    wx.reLaunch({ url: '/' + HOME })
  } })
  return true
}

function enter(app, wx, options) {
  const r = app._playRestart
  app._playRestart = null
  if (!r || !current(app, r) || (options.playRecovery && options.playRecovery !== String(r.at))) {
    wx.reLaunch({ url: '/' + HOME })
    return null
  }
  return r
}

function matches(r, response) {
  const d = response?.data, state = d?.routeState, a = r.options.activityId
  return !!(Number(response?.code) === 200 && !response.netFail && !response.httpFail && !response.offlineCopy && !response.obsolete &&
    d && d.savedAt == null && !d.readOnly && !d.offlineCopy && !d.leadSpectator && d.registered !== false && d.playable !== false &&
    (!a || d.activityId == null || String(d.activityId) === String(a)) && (!r.topicId || String(d.topicId) === r.topicId) &&
    state?.status === 'ACTIVE' && String(state.sessionId) === r.routeSessionId && (d.runKey == null || String(d.runKey) === r.routeSessionId) &&
    Array.isArray(d.nodes) && d.nodes.some(n => n && !n.done))
}

module.exports = { save, launch, fromHome, enter, matches }
