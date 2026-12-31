'use strict'
const { HOME, current, land } = require('../../../utils/play-restart')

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

module.exports = { enter, matches }
