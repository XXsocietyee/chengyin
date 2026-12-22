'use strict';
/* r17-L22 玩家反馈闭环里只「记一笔」的几条埋点(play_start / route_finish / flow_dead_end / play_hide / node_abandon),
 * 从 pages/play/utils/play-feedback.js 挪到 playkit 分包,游玩页经 play-lazy.js 按需载入(不占 pages/play 包体)。
 * 页上下文仍由页面方法 _fbCtx / _fbOff 给(play-feedback.js 里,判定久等与网络失败上报要同步用)。 */
const analytics = require('../../../utils/analytics.js');
const { reportClientError } = require('../../../utils/client-error.js');

const ID = /^[1-9]\d{0,18}$/;
let seq = 0;
/** 幂等键每次发生各自唯一(同 play-feedback.js occKey) */
function occKey(base) { seq += 1; return base + ':' + Date.now().toString(36) + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
function idOf(v) { const s = String(v == null ? '' : v); return ID.test(s) ? s : ''; }
function props(c, extra) {
  const out = {};
  ['topicId', 'chapterId', 'nodeId'].forEach((k) => { if (c[k]) out[k] = c[k]; });
  return Object.assign(out, extra || {});
}

/** 故事流在这站截断,但流外还有入口 → 不算死胡同(round-2:GPS 站走罗盘 / 到站流程,原来每个 GPS 站都误报)。
 *  有坐标的站:非圣诞颂歌时左上角罗盘常驻(圣诞树站上游已放站卡);到站核验卡 / 玩法层正开着也算有路。 */
function reachable(node, d) {
  d = d || {};
  if (node && node.lat && node.lng && !d.carol) return true;
  return !!((d.journeyCheck && d.journeyCheck.show) || (d.playKit && d.playKit.show));
}

function methods() {
  const api = {
    _fbRunStart() {
      const c = this._fbCtx();
      if (this._fbOff() || !c.runId || this._fbStarted === c.runId) return;
      this._fbStarted = c.runId;
      analytics.track('play_start', { bizType: 'topic', bizId: c.topicId, idempotencyKey: occKey(c.runId + ':start'), properties: { topicId: c.topicId } });
    },
    _fbRunFinish() {
      const c = this._fbCtx();
      if (this._fbOff() || !c.runId || this._fbFinished === c.runId || !(this.data.allDone || this.data.topicCompleted)) return;
      this._fbFinished = c.runId;
      analytics.track('route_finish', { bizType: 'topic', bizId: c.topicId, idempotencyKey: occKey(c.runId + ':finish'), properties: { topicId: c.topicId } });
    },
    /** c6 C2:故事流在未完成站截断、却没放任何可点的入口。只记录(每局每章每站一次),不改行为。 */
    _flowDeadEnd(nodeId, lastKind, node) {
      if (this._fbOff() || reachable(node, this.data)) return;
      const c = this._fbCtx(), key = [c.runId, c.chapterId, idOf(nodeId)].join(':');
      this._fbDead = this._fbDead || {};
      if (this._fbDead[key]) return;
      this._fbDead[key] = true;
      const at = Object.assign({}, c, { nodeId: idOf(nodeId) });
      analytics.track('flow_dead_end', { bizType: 'topic_chapter', bizId: c.chapterId || null,
        idempotencyKey: c.runId ? occKey('dead:' + key) : undefined, properties: props(at, { lastKind: String(lastKind || 'none').slice(0, 16) }) });
      reportClientError('dead_end', 'chapter ' + (c.chapterId || '?') + ' node ' + (at.nodeId || '?'), null, at);
    },
    /** c6 C7:切后台时停在哪一章哪一站、这次在屏多久(区分「切走了」和「停在页面上不动」) */
    _fbPlayHide() {
      if (this._fbOff()) return;
      const c = this._fbCtx(), shownAt = this._fbShownAt || 0;
      analytics.track('play_hide', { bizType: c.nodeId ? 'topic_node' : 'topic', bizId: c.nodeId || c.topicId,
        properties: props(c, { msOnScreen: shownAt ? Math.min(Date.now() - shownAt, 86400000) : 0 }) });
    },
    /** 离开确认选了「回到主题」:没走完就走 = 放弃信号 */
    _fbLeave() {
      if (this._fbOff() || this.data.allDone) return;
      const c = this._fbCtx();
      analytics.track('node_abandon', { bizType: 'topic', bizId: c.topicId, properties: { nodeId: c.nodeId, chapterId: c.chapterId, via: 'leave' } });
    },
  };
  return api;
}

module.exports = { methods, reachable };
