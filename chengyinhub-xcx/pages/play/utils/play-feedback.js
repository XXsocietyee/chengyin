'use strict';
/* r17-L22 玩家反馈闭环(docs/delivery/review-1221/cloud-6-feedback-loop.md,L04 之外的条目):
 *   · 「遇到问题」入口(Duolingo Report a problem):工具菜单一行 + 章末 / 结局右上角小旗,打开 cy-play-report 半屏;
 *   · 局后一题满意度 route_survey(3 档),选「不满意」直接接「遇到问题」;
 *   · 离开确认多一项「卡住了，去反馈」;选「回到主题」记 node_abandon{via:'leave'};
 *   · 开局 / 完局 play_start / route_finish(按局号幂等,主漏斗两端);
 *   · 故事流死胡同不变量 flow_dead_end(c6 C2:截断后没有任何可点的东西;只记录,不改行为);
 *   · play_hide(切后台时停在哪一章哪一站、在屏多久)、verdict_wait(提交 30s / 120s 仍无回包);
 *   · 网络失败 → reportClientError('net_fail', …, 路线 / 章 / 站上下文)。
 * 埋点 properties 只放 id 与枚举码(服务端 ApiAnalyticsController 同名白名单);局号可能是长数字,不进 properties(会被当敏感值整条拒收)。 */
const analytics = require('../../../utils/analytics.js');
const { reportClientError } = require('../../../utils/client-error.js');

const ID = /^[1-9]\d{0,18}$/;
const WAIT_MS = [30000, 120000];
let current = {};   // 当前游玩页的 id 上下文:模块级 req 的网络失败与判定久等用

function idOf(v) { const s = String(v == null ? '' : v); return ID.test(s) ? s : ''; }

/** 页面 data → { topicId, chapterId, nodeId, runId }(都是数字串或空串) */
function ctxOf(d) {
  const data = d || {};
  return { topicId: idOf(data.topicId), chapterId: idOf((data.chapter || {}).id),
    nodeId: idOf((data.nextNode || {}).nodeId), runId: idOf(data.routeSessionId) };
}

function props(c, extra) {
  const out = {};
  ['topicId', 'chapterId', 'nodeId'].forEach((k) => { if (c[k]) out[k] = c[k]; });
  return Object.assign(out, extra || {});
}

function verdictKind(url) {
  const m = /\/api\/play\/(answer|photo|checkin|arrive|sensor-result|puzzle\/reveal|preference)/.exec(String(url || ''));
  return m ? m[1].replace(/[^a-z]/g, '_').slice(0, 16) : 'other';
}

/** 模块级 req 的连接失败:带路线 / 章 / 站上下文进实时日志 + 业务监控(同一 url 一次启动只报一次) */
function netFail(url) {
  return reportClientError('net_fail', String(url || '').split('?')[0], null, current);
}

/** 判定类提交:30s / 120s 仍没有回包各记一次 verdict_wait;返回停表函数,回包时调用 */
function watchVerdict(url, data, deps) {
  const timer = (deps && deps.setTimeout) || setTimeout, clear = (deps && deps.clearTimeout) || clearTimeout;
  const c = Object.assign({}, current), nodeId = idOf(data && data.nodeId) || c.nodeId, kind = verdictKind(url);
  const ids = WAIT_MS.map((ms) => timer(() => {
    analytics.track('verdict_wait', { bizType: 'topic_node', bizId: nodeId || null,
      idempotencyKey: c.runId && nodeId ? ['vw', c.runId, nodeId, kind, ms].join(':') : undefined,
      properties: props(Object.assign({}, c, { nodeId }), { kind, waitedMs: ms }) });
  }, ms));
  return () => ids.forEach((t) => clear(t));
}

function methods() {
  const api = {
    _fbCtx() { const c = ctxOf(this.data); if (!this.data.isPreview && !this.data.isMock) current = c; return c; },
    _fbOff() { return !!(this.data.isPreview || this.data.isMock || !this.data.topicId); },
    /** 工具菜单 / 章末 / 结局 / 离开确认 / 满意度「不满意」都走这里;data-s 是入口码 */
    openPlayReport(e) {
      if (this._fbOff()) return;
      const c = this._fbCtx();
      const surface = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.s) || (typeof e === 'string' ? e : 'menu')).slice(0, 16);
      const patch = { rpt: { show: true, surface, nodeId: surface === 'finale' ? '' : c.nodeId, chapterId: c.chapterId } };
      if (this.data.sessionToolsOpen) patch.sessionToolsOpen = false;
      this.setData(patch);
    },
    closePlayReport() { this.setData({ 'rpt.show': false }); },
    /** 局后一题:1 不满意 / 2 一般 / 3 满意;每局只记一次 */
    onRouteSurvey(e) {
      const score = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.v);
      if (this._fbOff() || !(score >= 1 && score <= 3) || this.data.surveyScore) return;
      const c = this._fbCtx();
      analytics.track('route_survey', { bizType: 'topic', bizId: c.topicId,
        idempotencyKey: c.runId ? 'survey:' + c.runId : undefined, properties: props(c, { score, nodeId: undefined }) });
      this.setData({ surveyScore: score });
      if (score === 1) this.openPlayReport('survey');
    },
    _fbRunStart() {
      const c = this._fbCtx();
      if (this._fbOff() || !c.runId || this._fbStarted === c.runId) return;
      this._fbStarted = c.runId;
      analytics.track('play_start', { bizType: 'topic', bizId: c.topicId, idempotencyKey: c.runId + ':start', properties: { topicId: c.topicId } });
    },
    _fbRunFinish() {
      const c = this._fbCtx();
      if (this._fbOff() || !c.runId || this._fbFinished === c.runId || !(this.data.allDone || this.data.topicCompleted)) return;
      this._fbFinished = c.runId;
      analytics.track('route_finish', { bizType: 'topic', bizId: c.topicId, idempotencyKey: c.runId + ':finish', properties: { topicId: c.topicId } });
    },
    /** c6 C2:故事流在未完成站截断、却没放任何可点的入口。只记录(每局每章每站一次),不改行为。 */
    _flowDeadEnd(nodeId, lastKind) {
      if (this._fbOff()) return;
      const c = this._fbCtx(), key = [c.runId, c.chapterId, idOf(nodeId)].join(':');
      this._fbDead = this._fbDead || {};
      if (this._fbDead[key]) return;
      this._fbDead[key] = true;
      const at = Object.assign({}, c, { nodeId: idOf(nodeId) });
      analytics.track('flow_dead_end', { bizType: 'topic_chapter', bizId: c.chapterId || null,
        idempotencyKey: c.runId ? 'dead:' + key : undefined, properties: props(at, { lastKind: String(lastKind || 'none').slice(0, 16) }) });
      reportClientError('dead_end', 'chapter ' + (c.chapterId || '?') + ' node ' + (at.nodeId || '?'), null, at);
    },
    /** c6 C7:切后台时停在哪一章哪一站、这次在屏多久(区分「切走了」和「停在页面上不动」) */
    _fbPlayHide() {
      if (this._fbOff()) return;
      const c = this._fbCtx(), shownAt = this._fbShownAt || 0;
      analytics.track('play_hide', { bizType: c.nodeId ? 'topic_node' : 'topic', bizId: c.nodeId || c.topicId,
        properties: props(c, { msOnScreen: shownAt ? Math.min(Date.now() - shownAt, 86400000) : 0 }) });
    },
    _fbPlayShow() { this._fbShownAt = Date.now(); this._fbCtx(); },
    /** 离开确认里的「卡住了？反馈问题」(c6 P1-6:中途停下的人也能说为什么) */
    onLeaveReport() { if (this.closeLeaveConfirm) this.closeLeaveConfirm(); this.openPlayReport('leave'); },
    /** 离开确认选了「回到主题」:没走完就走 = 放弃信号 */
    _fbLeave() {
      if (this._fbOff() || this.data.allDone) return;
      const c = this._fbCtx();
      analytics.track('node_abandon', { bizType: 'topic', bizId: c.topicId, properties: { nodeId: c.nodeId, chapterId: c.chapterId, via: 'leave' } });
    },
  };
  return api;
}

module.exports = { methods, ctxOf, netFail, watchVerdict, verdictKind, WAIT_MS, data: { rpt: { show: false, surface: '', nodeId: '', chapterId: '' }, surveyScore: 0 } };
