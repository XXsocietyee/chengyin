'use strict'
// 答题、到站、拍照这些动作要先问一次「现在是哪一局」(/api/play/action-context)再交。站点打开时就先问好,点的时候只走一趟。
// 备好的只认:同一个账号和登录、同一个活动 / 主题 / 站、同一局、同一个路线版本;差一样就不用,照旧先问。用一次就扔。
// 团队共用的局(带 runtimeInstance)不备:队友随时会改版本和 epoch,一律当场问。
// 交上去以后服务器在同一个事务里再核一遍局号、版本;它说「过期、局不对」(没有执行)时,照旧重问再交,见 index.js req()。
const STALE = ['INTENT_STALE_STATE', 'INTENT_SESSION_MISMATCH', 'INTENT_SESSION_ENDED']
const str = (v) => String(v == null ? '' : v)

function createReady(stamp) {
  let held = null, last = null
  const keyOf = (d) => JSON.stringify([stamp(), str(d.owner), str(d.activityId), str(d.topicId), str(d.nodeId), str(d.session), str(d.version)])
  const fits = (r, d) => !!r && Number(r.code) === 200 && !!r.data && r.data.runtimeInstance == null
    && str(r.data.routeSessionId) === str(d.session) && str(r.data.expectedRouteVersion) === str(d.version)
  const me = {
    /** ask(query) → Promise<回应> */
    warm(d, ask) {
      if (require('../../../utils/t9').is('H')) return
      if (!d.owner || !Number(d.session) || d.nodeId == null) return
      const key = keyOf(d)
      last = { d, ask }
      if (held && held.key === key) return
      const query = { topicId: d.topicId, nodeId: d.nodeId }
      if (d.activityId != null) query.activityId = d.activityId
      const mine = held = { key, p: null }
      mine.p = ask(query).then((r) => (fits(r, d) ? r : null), () => null).then((r) => { if (!r && held === mine) held = null; return r })
    },
    /** 有备好的(或正在路上的)就交出来,没有是 null。拿到时再核一遍账号 */
    take(d) {
      const mine = held
      if (!mine || mine.key !== keyOf(d)) return null
      held = null
      return mine.p.then((r) => (mine.key === keyOf(d) ? r : null))
    },
    /** 这一次没过(答错了):同一站的再备一份 */
    again() { if (last && !held) me.warm(last.d, last.ask) },
    drop() { held = last = null },
  }
  return me
}
const stale = (r) => !!r && r.intentNotExecuted === true && STALE.includes(r.errorCode)

/** 站点开着时备这一站的 */
function methods(warm) {
  return {
    _warmAction(nodeId) {
      if (nodeId == null || this.data.isPreview || this.data.isMock || (this.data.themeBag || {}).scope === 'TEAM' || !this._isPlayAccountCurrent()) return
      const r = this._routeState || {}, p = this._sessionParams()
      this._warmNode = String(nodeId)
      warm({ owner: this._boundPlayOwner(), activityId: p.activityId, topicId: p.topicId, nodeId, session: r.sessionId, version: r.version })
    },
    /** 局号、版本变了:这一站还开着就重新问 */
    _rewarmAction() {
      const d = this.data, open = d.sheet && d.sheet.show ? d.sheet.node : d.screen === 'gamePlay' ? d.game : null
      if (open && String(open.nodeId) === this._warmNode && !open.done) this._warmAction(open.nodeId)
    },
  }
}

module.exports = { createReady, stale, methods }
