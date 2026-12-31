'use strict'
const { KEY, HOME, land } = require('../../../utils/play-restart')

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

module.exports = { save }
