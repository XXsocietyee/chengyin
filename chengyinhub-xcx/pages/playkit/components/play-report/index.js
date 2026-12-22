'use strict';
/* r17-L22「遇到问题」半屏(Duolingo Report a problem):选一类 → 可选一句话 → 提交。
 * 半屏外壳不套 cy-sheet(见 index.wxml 注释:Skyline 层级)。
 * 提交 = stage_issue_report 埋点(按站 / 章归因)+ 有局号时写 /api/play/feedback/submit(服务端校验原局归属、内容安全、幂等)。
 * 「联系客服」= 原生 button open-type="contact"(带当前路线的消息卡片)+ 同时落一张 consult 工单(/api/support/ticket);
 * 「投诉」走原来的投诉页(会冻结主题结算,所以不和「卡住了」混在一起)。 */
const analytics = require('../../../../utils/analytics.js');
const cyToast = require('../../../../utils/toast.js');
const M = require('./model.js');

Component({
  options: { virtualHost: true },
  properties: {
    show: { type: Boolean, value: false },
    topicId: { type: String, value: '' },
    runId: { type: String, value: '' },
    nodeId: { type: String, value: '' },
    chapterId: { type: String, value: '' },
    surface: { type: String, value: 'menu' },
    mode: { type: String, value: 'sheet' },   // sheet = 遇到问题半屏;survey = 完成页一题满意度(行内)
  },
  data: { survey: M.SURVEY, score: 0, choices: M.CHOICES, picked: -1, note: '', done: false, busy: false, card: M.contactCard({}) },
  observers: {
    show(v) { if (v) { this._ticketed = false; this._rid = ''; this._ridKey = ''; this.setData({ picked: -1, note: '', done: false, busy: false, card: M.contactCard(this._ctx()) }); } },
  },
  methods: {
    _ctx() { const d = this.data; return { topicId: d.topicId, runId: d.runId, nodeId: d.nodeId, chapterId: d.chapterId, surface: d.surface }; },
    noop() {},
    onPick(e) { this.setData({ picked: Number(e.currentTarget.dataset.i) }); },
    onNote(e) { this.setData({ note: e.detail.value }); },
    onClose() { this.triggerEvent('close'); },
    /** c6 P1-6 局后一题;选「不太好」请页面接着打开遇到问题 */
    onScore(e) {
      const score = Number(e.currentTarget.dataset.v), ev = M.surveyEvent(this._ctx(), score);
      if (this.data.score || !ev) return;
      analytics.track('route_survey', ev);
      this.setData({ score });
      if (score === 1) this.triggerEvent('report', { surface: 'survey' });
    },
    onSubmit() {
      const choice = M.CHOICES[this.data.picked];
      if (!choice || this.data.busy) return;
      const ctx = this._ctx(), ev = M.issueEvent(ctx, choice);
      if (ev) analytics.track('stage_issue_report', ev);
      // 同一内容重试沿用原 requestId(断网重发幂等);改了分类或那句话就换新号,免得服务端按「同号不同内容」回 409
      const key = M.attemptKey(choice, this.data.note);
      if (this._ridKey !== key) { this._rid = M.requestId(); this._ridKey = key; }
      const body = M.feedbackBody(ctx, choice, this.data.note, this._rid);
      if (!body) { this.setData({ done: true }); return; }
      this.setData({ busy: true });
      const end = (ok, msg) => { this.setData({ busy: false, done: ok }); if (!ok) cyToast(msg || '没有提交上，请稍后再试'); };
      getApp().sendRequest({ url: '/api/play/feedback/submit', method: 'POST', header: { 'content-type': 'application/json' }, data: body, silentError: true, hideLoading: true,
        success: (r) => end(!!r && Number(r.code) === 200, r && r.msg),
        successStatusAbnormal: () => end(false), fail: () => end(false) });
    },
    /** 原生客服按钮的 tap 照常冒泡:顺手落一张带路线 / 章 / 站的 consult 工单(每次打开半屏只落一张) */
    onContact() {
      if (this._ticketed) return;
      this._ticketed = true;
      const choice = M.CHOICES[this.data.picked];
      getApp().sendRequest({ url: '/api/support/ticket', method: 'POST', silentError: true, hideLoading: true,
        data: { type: 'consult', content: M.ticketContent(this._ctx(), choice, this.data.note) }, fail: () => { this._ticketed = false; cyToast('工单没记上，可直接跟客服说明'); } });
    },
    onComplain() {
      this.triggerEvent('close');
      const topicId = this.data.topicId;   // 路径写死(导航清单不收动态拼接),当前路线经页面事件通道交给投诉页预选
      wx.navigateTo({ url: '/subpackageMember/complaint/index', success: (res) => { if (topicId && res && res.eventChannel) res.eventChannel.emit('topic', topicId); } });
    },
  },
});
