'use strict'

// 微信有时在重启后落到首页。磁盘交接最多跨两次冷启动，落站后清除，不接受外部传来的任意跳转地址。
const KEY = 'cy_play_restart', HOME = 'pages/index/index', PLAY = 'pages/play/index'
// 有些分享卡和扫码入口没有 query，仍须给新入口让路。
const externalScenes = new Set([1007, 1008, 1011, 1012, 1013, 1036, 1044, 1047, 1048, 1049, 1073, 1074, 1096, 1154, 1202, 1346])
const fresh = r => Date.now() - r.at <= 15000
function external(e, r) {
  const keys = Object.keys(e?.query || {})
  if (e?.shareTicket || e?.referrerInfo?.appId || keys.some(k => k !== 'playRecovery' || r?.sceneOnly)) return true
  if (!externalScenes.has(Number(e?.scene))) return false
  // 重启可能沿用旧 scene。只暂存到首页或缺页确认，其他页面正常打开就让路。
  if (keys.length || !r || !fresh(r)) return true
  r.sceneOnly = true
  return false
}
const id = x => /^[1-9]\d{0,18}$/.test(String(x)) && (typeof x === 'string' || Number.isSafeInteger(x))
function current(app, r) {
  const age = Date.now() - r.at
  return age >= 0 && age <= 120000 && r.memberId === String(app.getUserID()) && app.getUsageConsent().granted()
}

function land(wx, r) {
  try {
    const disk = wx.getStorageSync(KEY)
    if (disk && disk.at === r.at && disk.routeSessionId === r.routeSessionId && disk.uses === r.uses) wx.removeStorageSync(KEY)
  } catch (_) {}
}

function cancel(app, wx) {
  if (app._playRestart) land(wx, app._playRestart)
  app._playRestart = null
}

function save(wx, scope, nodeId, registrationId, release) {
  const options = scope.activityId ? { activityId: scope.activityId } : { topicId: scope.topicId }
  if (registrationId) options.registrationId = registrationId
  const r = { memberId: String(scope.memberId), routeSessionId: String(scope.routeSessionId), nodeId: String(nodeId),
    topicId: String(scope.topicId || ''), options, at: Date.now() }
  try { wx.setStorageSync(KEY, r) } catch (_) { return }
  const restore = release && release()
  const fail = () => { land(wx, r); if (restore) restore() }
  try { wx.restartMiniProgram({ path: HOME, fail }) } catch (_) { fail() }
}

function launch(app, wx, e) {
  app._playRestart = null
  let r
  try {
    r = wx.getStorageSync(KEY)
    if (!r) return
  } catch (_) { return }
  const disk = r
  r = { ...disk }
  const dest = String(e?.path || HOME).replace(/^\//, '')
  if (dest === PLAY) console.info('[play-restart] launch play')
  else if (dest === HOME) console.info('[play-restart] launch home')
  else console.info('[play-restart] launch other')
  const uses = r.uses ?? 0
  if (uses !== 0 && uses !== 1) return land(wx, r)
  if (!Number.isSafeInteger(r.at) || !id(r.memberId) || !id(r.routeSessionId) || !id(r.nodeId) || !current(app, r)) return land(wx, r)
  if (app.pendingDoorScene || app.pendingPlayerInvite || external(e, dest === PLAY ? null : r)) return land(wx, r)
  const o = r.options
  if (!o || !id(o.activityId || o.topicId) || (o.registrationId && !id(o.registrationId))) return land(wx, r)
  if (Object.keys(o).some(k => !['activityId', 'topicId', 'registrationId'].includes(k))) return land(wx, r)
  // 只写次数，sceneOnly 和 sent 都是这次启动的临时状态。
  r.uses = uses + 1
  try { wx.setStorageSync(KEY, { ...disk, uses: r.uses }) } catch (_) { return }
  app._playRestart = r
  // 实际打开了别的页面时，等首个页面创建后回首页。缺页由 onPageNotFound 同步接走。
  if (dest !== HOME && dest !== PLAY && wx.onAfterPageLoad && wx.offAfterPageLoad) {
    const after = () => {
      wx.offAfterPageLoad(after)
      if (app._playRestart !== r || r.sent) return
      if (r.sceneOnly || !current(app, r)) return cancel(app, wx)
      wx.reLaunch({ url: '/' + HOME, fail() { if (app._playRestart === r) app._playRestart = null } })
    }
    wx.onAfterPageLoad(after)
  }
}

function forward(app, wx, missing) {
  const r = app._playRestart
  if (!r) return false
  if (r.sent || !current(app, r) || external(missing, r) || (r.sceneOnly && !fresh(r))) {
    cancel(app, wx)
    return false
  }
  r.sent = true
  console.info(missing ? '[play-restart] missing to play' : '[play-restart] home to play')
  const request = { url: '/' + PLAY, fail() {
    if (app._playRestart !== r) return
    app._playRestart = null
    wx.reLaunch({ url: '/' + HOME })
  } }
  if (missing) wx.reLaunch(request)
  else wx.redirectTo(request)
  return true
}

function enter(app, wx, options) {
  const r = app._playRestart
  app._playRestart = null
  if (!r || !current(app, r) || (options.playRecovery && options.playRecovery !== String(r.at))) {
    if (r) land(wx, r)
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

module.exports = { save, launch, forward, enter, matches, external, land, cancel }
