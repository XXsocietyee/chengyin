'use strict'
const { KEY, HOME } = require('../../../utils/play-restart')

function save(wx, scope, nodeId, registrationId) {
  const options = scope.activityId ? { activityId: scope.activityId } : { topicId: scope.topicId }
  if (registrationId) options.registrationId = registrationId
  const r = { memberId: String(scope.memberId), routeSessionId: String(scope.routeSessionId), nodeId: String(nodeId),
    topicId: String(scope.topicId || ''), options, at: Date.now() }
  try { wx.setStorageSync(KEY, r) } catch (_) { return }
  const fail = () => {
    try { if (wx.getStorageSync(KEY)?.at === r.at) wx.removeStorageSync(KEY) } catch (_) {}
  }
  try { wx.restartMiniProgram({ path: HOME, fail }) } catch (_) { fail() }
}

module.exports = { save }
