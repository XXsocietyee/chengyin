'use strict';
/* r17-L22 玩家反馈闭环(docs/delivery/review-1221/cloud-6-feedback-loop.md,L04 之外的条目):
 *   · 「遇到问题」入口(Duolingo Report a problem):工具菜单一行 + 章末 / 结局小旗(返回钮右侧),打开 cy-play-report 半屏;
 *   · 局后一题满意度 route_survey(在 cy-play-report mode=survey 里,3 档),选「不太好」由组件 report 事件接「遇到问题」;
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

/** round-2:幂等键每次发生各自唯一(服务端 uk = 事件 + 会员 + 键,重复发生不能被当重发吞掉);
 *  断网重发走埋点队列里那条原对象,键不变,仍幂等。「每局一次」靠页内去重,不靠服务端撞键 */
let seq = 0;
function occKey(base) { seq += 1; return base + ':' + Date.now().toString(36) + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36); }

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
  return reportClientError('net_fail', String(url || '').split('?')[0], { analytics: null }, current);
}

/** 判定类提交:30s / 120s 仍没有回包各记一次 verdict_wait;返回停表函数,回包时调用 */
function watchVerdict(url, data, deps) {
  const timer = (deps && deps.setTimeout) || setTimeout, clear = (deps && deps.clearTimeout) || clearTimeout;
  const c = Object.assign({}, current), nodeId = idOf(data && data.nodeId) || c.nodeId, kind = verdictKind(url);
  const base = c.runId && nodeId ? occKey(['vw', c.runId, nodeId, kind].join(':')) : '';   // 同站同类再提交一次 = 新的一次久等
  const ids = WAIT_MS.map((ms) => timer(() => {
    analytics.track('verdict_wait', { bizType: 'topic_node', bizId: nodeId || null,
      idempotencyKey: base ? base + ':' + ms : undefined,
      properties: props(Object.assign({}, c, { nodeId }), { kind, waitedMs: ms }) });
  }, ms));
  return () => ids.forEach((t) => clear(t));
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
    _fbCtx() { const c = ctxOf(this.data); if (!this.data.isPreview && !this.data.isMock) current = c; return c; },
    _fbOff() { return !!(this.data.isPreview || this.data.isMock || !this.data.topicId); },
    /** 工具菜单 / 章末 / 结局 / 离开确认 / 满意度「不满意」都走这里;data-s 是入口码 */
    openPlayReport(e) {
      if (this._fbOff()) return;
      const c = this._fbCtx();
      const surface = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.s) || (e && e.detail && e.detail.surface) || (typeof e === 'string' ? e : 'menu')).slice(0, 16);   // 组件事件(virtualHost 宿主上的 data-* 不保证带到)从 detail.surface 取
      const patch = { rpt: { show: true, surface, nodeId: surface === 'finale' ? '' : c.nodeId, chapterId: c.chapterId } };
      if (this.data.sessionToolsOpen) patch.sessionToolsOpen = false;
      this.setData(patch);
    },
    closePlayReport() { this.setData({ 'rpt.show': false }); },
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

module.exports = { methods, reachable, occKey, ctxOf, netFail, watchVerdict, verdictKind, WAIT_MS, data: { rpt: { show: false, surface: '', nodeId: '', chapterId: '' } } };
