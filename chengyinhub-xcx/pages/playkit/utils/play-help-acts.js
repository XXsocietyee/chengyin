'use strict';
// 提示面板里点了才跑的动作:点一层(先问价)、摇一摇充能、跳过这一站、看结算明细。
// 点了才用,所以放在这个分包;故事页那份 pages/play/utils/play-help-panel.js 只留读阶梯、开关面板和同名的桩(play-lazy.js clickMixin),第一次点时取过来。
const modal = require('../../../utils/modal.js');
const motion = require('../../../utils/motion.js');
const { holdAccelerometer } = require('../../../utils/play-shake.js');

/** 首次解锁的确认文案:收费写价格,答案再写「这一站记 0 分」(价格永远在扣之前出现)。 */
function confirmText(row) {
  const price = row.state === 'cost' ? '查看将消耗 ' + row.cost + ' ' + (row.unit || '积分') : '';
  return row.answer ? (price ? price + '，' : '') + '这一站记 0 分' : price;
}

/** helpReceipt → 明细行。只搬服务端数;缺明细只给净分与「明细待补」,不补 0 行。 */
function receiptView(raw, TYPE_LABEL) {
  if (!raw || typeof raw !== 'object') return null;
  const lines = [];
  const notScored = raw.scoreState === 'NOT_SCORED';
  const num = value => Number.isFinite(value) ? value : null;
  if (raw.skipped === true) lines.push({ k: '本题', v: '跳过 · 记 0 分 · 辅助完成' });
  else if (raw.assisted === true) lines.push({ k: '本题', v: '揭示答案，未自行解出' });
  if (notScored) lines.push({ k: '解谜分', v: '本题不计分' });
  else {
    if (num(raw.baseScore) != null) lines.push({ k: '本题解谜分', v: String(raw.baseScore) });
    if (num(raw.bonus) != null && raw.bonus !== 0) lines.push({ k: '加成', v: '+' + raw.bonus });
    if (num(raw.helpDeduction) != null && raw.helpDeduction !== 0) lines.push({ k: '提示扣分', v: '-' + raw.helpDeduction });
    if (num(raw.skipDeduction) != null && raw.skipDeduction !== 0) lines.push({ k: '跳过扣分', v: '-' + raw.skipDeduction });
    if (raw.wrongDeduction > 0) lines.push({ k: '答错扣分', v: '-' + raw.wrongDeduction });
    if (num(raw.netScore) != null) lines.push({ k: '本题得分', v: String(raw.netScore) });
  }
  if (num(raw.pointsCharged) != null && raw.pointsCharged > 0) lines.push({ k: '提示消耗积分', v: String(raw.pointsCharged) });
  const levels = Array.isArray(raw.levels) ? raw.levels : null;
  if (levels) levels.forEach(row => {
    if (!row || !Number.isSafeInteger(row.level)) return;
    lines.push({ k: '第 ' + row.level + ' 层 · ' + (TYPE_LABEL[row.type] || '提示'),
      v: row.free === true ? '免费' : (Number.isFinite(row.pointsCharged) ? row.pointsCharged + ' 积分' : '') });
  });
  if (!levels && !notScored) lines.push({ k: '明细', v: '明细待补' });
  return { lines };
}

function methods({ send, BASE, TYPE_LABEL, ok, definitive, newRequestId }) {
  const api = {
    _startHintCharge(row, c) {
      this._stopHintCharge();
      const kitChallenge = (this.data.playKit && this.data.playKit.kit && this.data.playKit.kit.hintChallenge)
        || (this.data.advancedPlay && this.data.advancedPlay.node && this.data.advancedPlay.node.advancedConfig && this.data.advancedPlay.node.advancedConfig.hintChallenge)
        || null;
      const challenge = (row && row.hintChallenge) || (this.data.helpPanel && this.data.helpPanel.hintChallenge) || kitChallenge || null;
      const rawTarget = challenge && (challenge.target != null ? challenge.target : challenge.targetTaps);
      const targetTaps = Number(rawTarget) > 0
        ? Math.min(12, Math.floor(Number(rawTarget)))
        : 6;
      const prompt = (challenge && challenge.prompt) || ('摇一摇手机或轻点光球 ' + targetTaps + ' 次充能');
      this._hintChargeRow = row;
      this._hintChargeContext = c;
      this._hintChargeLastShake = 0;
      this._helpSet({ charge: { active: true, level: row.level, label: row.label, progress: 0, taps: 0, targetTaps, target: targetTaps, prompt } });
      if (typeof wx !== 'undefined' && typeof wx.onAccelerometerChange === 'function') {
        const handler = (res) => {
          const cur = this.data.helpPanel && this.data.helpPanel.charge;
          if (!cur || !cur.active) return;
          const x = Number(res && res.x) || 0, y = Number(res && res.y) || 0, z = Number(res && res.z) || 0;
          const mag = Math.sqrt(x * x + y * y + z * z);
          const now = Date.now();
          if (mag >= 1.85 && now - (this._hintChargeLastShake || 0) >= 260) {
            this._hintChargeLastShake = now;
            this.tapHintChargeOrb();
          }
        };
        // AU-B9:走共用的引用计数(utils/play-shake.js holdAccelerometer);拿不到传感器时轻点光球是退路
        this._hintChargeAccel = holdAccelerometer(wx, handler);
      }
    },
    tapHintChargeOrb() {
      const charge = this.data.helpPanel && this.data.helpPanel.charge;
      const row = this._hintChargeRow;
      const c = this._hintChargeContext;
      if (!charge || !charge.active || !row) return;
      const taps = charge.taps + 1;
      const target = charge.targetTaps || 6;
      const progress = Math.min(100, Math.round((taps / target) * 100));
      motion.haptic({ type: 'light',   // 原型 hints.js:17 每点一下 vibrate(8),满格也一样
        reducedMotion: !!(this.data && this.data.reducedMotion) });
      if (progress >= 100) {
        this._stopHintCharge();
        this._helpSet({ charge: null });
        if (!c || this._helpCurrent(c)) this._helpUse(row, false);
        return;
      }
      this._helpSet({ charge: Object.assign({}, charge, { taps, progress }) });
    },
    tapHelpRow(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const level = Number(ds.level);
      const row = this.data.helpPanel.rows.find(item => item.level === level);
      if (!row || this.data.helpPanel.busy) return;
      if (row.pending) return this._helpUse(row, true);
      // L02-078: 已经显示着内容的「重看」不再发一次 /use 和计数回读
      if (row.state === 'review' && row.content) return;
      if (row.state === 'review') return this._helpUse(row, false);
      if (row.state !== 'free' && row.state !== 'cost') return;
      const c = this._helpCapture();
      if (row.dice && row.state === 'free') return this._helpUse(row, false);   // 掷骰局送的:不用再充能
      // 真机 1219(K6):只有作者配了充能挑战才充能;免费提示一点就开
      const go = () => (row.state === 'free' && row.hintChallenge ? this._startHintCharge(row, c) : this._helpUse(row, false));
      if (row.state === 'free' && !row.answer) return go();
      // r17 #9:收费的先写明价格;看答案(免费也问)再写明「这一站记 0 分」,确认后才扣、带 confirmZeroScore。
      modal.show({ title: row.label, content: confirmText(row), confirmText: '查看', success: res => { if (res.confirm && this._helpCurrent(c)) go(); } });
    },
    tapHelpSkip() {
      const panelState = this.data.helpPanel;
      if (!panelState.skip || panelState.busy) return;
      if (panelState.skipPending) return this._helpSkip();
      const c = this._helpCapture();
      modal.show({ title: '跳过这一站', content: '这一站记 0 分', confirmText: '跳过', confirmColor: '#E5484D', /* ds-ok: 上线波次原型逐值(装饰 / 品牌色块) */
        success: res => { if (res.confirm && this._helpCurrent(c)) this._helpSkip(); } });
    },
    _helpSkip() {
      const c = this._helpCapture();
      if (!c.nodeId) return;   // 不发 nodeId 空串(服务端 400「参数有误」)
      const all = this._helpPendingAll();
      if (!all) { this._helpSet({ notice: '本机存储不可用，暂不提交' }); return; }
      const requestId = all[this._helpPendingKey(c, 'skip', 0)] || newRequestId();
      if (!this._helpRemember(c, 'skip', 0, requestId)) { this._helpSet({ notice: '无法保存原请求，暂不提交' }); return; }
      this._helpSet({ busy: true, notice: '' });
      return send(BASE + '/skip', 'POST', { runId: c.runId, nodeId: c.nodeId, requestId }).then(body => {
        if (!this._helpCurrent(c)) return;
        if (ok(body) && body.data && body.data.skipped === true) {
          this._helpForget(c, 'skip', 0);
          this._helpSet({ busy: false, skipPending: false, skip: null,
            receipt: receiptView(body.data.helpReceipt, TYPE_LABEL) || { lines: [] }, receiptOpen: true });
          if (typeof this.onHelpSkipped === 'function') this.onHelpSkipped(c.nodeId, body.data);
          return;
        }
        if (definitive(body)) {
          this._helpForget(c, 'skip', 0);
          this._helpSet({ busy: false, skipPending: false, notice: body.msg || '本题暂不能跳过' });
          return;
        }
        this._helpSet({ busy: false, skipPending: true, notice: '结果待确认' });
      }).catch(() => { if (this._helpCurrent(c)) this._helpSet({ busy: false, skipPending: true, notice: '结果待确认' }); });
    },
    /** routes16 P1(prod 会话 130 节点 9913322):跳过回执 skipped=true 时服务端已把本站记完成、current 移到下一站;
     *  以前只有老任务页会重读,玩法站留着回执、HUD 停在 1/11、故事不往下走。现在收起玩法与面板,先读权威路线状态,
     *  再走过关同一个 onComplete(HUD / 故事续读 / 下一站),记 SKIPPED · 0 分;读不到就整页重读。 */
    _helpSkipDone(nodeId, data) {
      const node = (this.data.nodes || []).find(n => String(n.nodeId) === String(nodeId));
      if (!node || node.done || this.data.isPreview) return;
      const open = this.data.advancedPlay && this.data.advancedPlay.node && String(this.data.advancedPlay.node.nodeId) === String(nodeId);
      this.setData(Object.assign({ 'helpPanel.show': false }, open ? { advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } } : {}));
      return Promise.resolve(this.refreshRouteState())
        .then(() => this.onComplete(nodeId, Object.assign({ completionMode: 'SKIPPED', puzzleScore: 0 }, data, { helpReceipt: undefined })))
        .catch(() => this.loadData());
    },
    toggleHelpReceipt() {
      const state = this.data.helpPanel;
      if (state.receiptOpen) { this._helpSet({ receiptOpen: false }); return; }
      const c = this._helpCapture();
      this._helpSet({ receiptOpen: true, receiptError: '' });
      return send(BASE + '/receipt', 'GET', { runId: c.runId, nodeId: c.nodeId }).then(body => {
        if (!this._helpCurrent(c)) return;
        if (ok(body)) this._helpSet({ receipt: receiptView(body.data, TYPE_LABEL) || { lines: [] } });
        else this._helpSet({ receipt: { lines: [] }, receiptError: '结算明细暂不可用' });
      }).catch(() => { if (this._helpCurrent(c)) this._helpSet({ receipt: { lines: [] }, receiptError: '结算明细暂不可用' }); });
    },
  };
  return api;
}

module.exports = { methods, confirmText, receiptView };
