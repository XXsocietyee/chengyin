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
const analytics = require('../../../utils/analytics.js');   // 开局完局 / 死胡同 / 切后台 / 放弃这几笔埋点在 pages/playkit/utils/play-feedback-track.js(按需载入,见 play-lazy.js)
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
    _fbPlayShow() { this._fbShownAt = Date.now(); this._fbCtx(); },
    /** 离开确认里的「卡住了？反馈问题」(c6 P1-6:中途停下的人也能说为什么) */
    onLeaveReport() { if (this.closeLeaveConfirm) this.closeLeaveConfirm(); this.openPlayReport('leave'); },
  };
  return api;
}

module.exports = { methods, occKey, ctxOf, netFail, watchVerdict, verdictKind, WAIT_MS, data: { rpt: { show: false, surface: '', nodeId: '', chapterId: '' } } };
