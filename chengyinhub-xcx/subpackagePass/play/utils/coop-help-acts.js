'use strict';

// 打开背包时已经取到这个分包。预览和提交仍从故事页同步取题目与答对版本。
function rules({ int, question, resolveFields }) {
  // §26.1 完整合作玩法(端侧):共享帮助 VIEW / USE / SKIP 与答对待确认的 QUEST_RESOLVE 增量字段。
  // 只消费服务端 cooperation 投影与 POST /api/play/help/shared 回包:
  //  - 免费 N 整局同队共池,按钮三态:免费 / 消耗 N 积分 / 不可用(带原因);已解锁层「重看」不扣
  //  - 跳过只在服务端给出可用 SKIP 层时出现,确认文案「本题记 0 分并标辅助完成」,不放成功动画
  //  - 未知结果只按原 requestId 重查;同号不能换动作
  //  - 本轮不画「全队共用计时 / 共享跳过额度 / 全队一个分数」(lane 定:No shared timer, shared skip quota or single team score)

  const CAPABILITY = 'game.teamCooperation@1';
  const TYPE_TEXT = { TEXT: '文字提示', IMAGE: '图片提示', LETTER: '揭示字母', DIGIT: '揭示数字', ANSWER: '查看答案' };
  const REASON_TEXT = {
    REAL_OPERATION_REQUIRED: '需要现场完成，不能跳过',
    HELP_TYPE_UNSUPPORTED: '暂不支持这种提示',
    INSUFFICIENT_POINTS: '积分不足'
  };

  function canHelp(cooperation, questKey) {
    const q = question(cooperation, questKey);
    return !!(q && int(q.nodeId) && int(cooperation.gameSessionId) && int(cooperation.authorityEpoch) != null && !q.completedAt && !q.cancelledAt);
  }

  function helpBody(input) {
    const { activityId, cooperation, questKey, operation, level, requestId } = input;
    const q = question(cooperation, questKey);
    if (!q) return null;
    const body = {
      activityId: Number(activityId), gameSessionId: cooperation.gameSessionId, nodeId: q.nodeId,
      runtimeInstance: String(q.runtimeInstance), authorityEpoch: cooperation.authorityEpoch,
      capabilities: CAPABILITY, operation
    };
    if (operation !== 'VIEW') body.requestId = requestId;
    if (operation === 'USE') body.level = level;
    return body;
  }

  // 帮助层:三态按钮;SKIP 单独成一行(只在服务端标可用时出现)
  function levelRows(levels) {
    const rows = [];
    let skip = null;
    (Array.isArray(levels) ? levels : []).forEach(l => {
      if (!l || int(l.level) == null) return;
      if (l.type === 'SKIP') { skip = { level: l.level, usable: l.usable === true, reason: REASON_TEXT[l.reason] || (l.usable ? '' : '暂不可跳过') }; return; }
      if (l.type === 'LOCATION') return; // §十二:位置类提示不出现
      let state, actionText;
      if (l.unlocked) { state = 'unlocked'; actionText = '重看'; }
      else if (!l.usable) { state = 'off'; actionText = REASON_TEXT[l.reason] || '不可用'; }
      else if (l.free || !(l.costPoints > 0)) { state = 'free'; actionText = '免费'; }
      else { state = 'cost'; actionText = '消耗 ' + l.costPoints + ' 积分'; }
      rows.push({ level: l.level, title: TYPE_TEXT[l.type] || '提示', state, actionText });
    });
    return { rows, skip };
  }

  function freeText(remaining) {
    return int(remaining) != null ? '本局剩余免费 ' + remaining + ' 次' : '';
  }

  // r17-L18(cloud-2 IMPROVE-4):全队共用提示冷却。服务端只在配了冷却时给 helpCooldownLeftSec;剩 0 秒或没给 = 空串
  function cooldownText(cooperation) {
    return cooldownSecText(cooperation ? int(cooperation.helpCooldownLeftSec) : null);
  }
  function cooldownSecText(left) { return left != null && left > 0 ? '全队冷却 ' + left + ' 秒' : ''; }
  // round-2:服务端给的是快照秒数;面板开着时本地按截止时刻倒数,到 0 自己消失(不再一直写着「冷却 30 秒」)
  function cooldownUntil(cooperation, now) {
    const left = cooperation ? int(cooperation.helpCooldownLeftSec) : null;
    return left != null && left > 0 ? now + left * 1000 : 0;
  }
  function cooldownLeftSec(until, now) { return until > now ? Math.ceil((until - now) / 1000) : 0; }

  // 回包分类:成功 / 服务端明确拒绝(原文) / 未知(只能同号重查)
  function outcome(res) {
    if (res && String(res.code) === '200' && res.data && typeof res.data === 'object') return { state: 'OK', data: res.data };
    if (!res || res.netFail || res.httpFail || res.statusCode >= 500 && !res.msg) return { state: 'UNKNOWN' };
    return { state: 'REJECTED', message: res.msg || '操作失败', reasonCode: res.reasonCode || '' };
  }

  function newRequestId() {
    return 'coop-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  return { CAPABILITY, question, resolveFields, canHelp, helpBody, levelRows, freeText, cooldownText, cooldownSecText, cooldownUntil, cooldownLeftSec, outcome, newRequestId };
}

function methods(shared) {
  const coop = rules(shared);
  const api = {
    openCoopHelp(e) {
      const view = this.data.themeBag || {};
      const questKey = e.currentTarget.dataset.key;
      if (!coop.canHelp(view.cooperation, questKey)) return Promise.resolve(false);
      this._coopSeq = (this._coopSeq || 0) + 1;
      this.setData({ coopHelp: { questKey, loading: true, error: '', rows: [], skip: null, freeText: '', content: '', contentLevel: null, skipConfirm: false, busyLevel: null, unknown: null } });
      return this._coopSend('VIEW', null, null);
    },
    closeCoopHelp() { if (!(this.data.coopHelp && this.data.coopHelp.busyLevel != null)) { this._coopSeq = (this._coopSeq || 0) + 1; this._coopCdStop(); this.setData({ coopHelp: null }); } },
    // round-2 全队冷却倒数:截止时刻来自服务端快照;面板关了 / 到 0 就停
    _coopCdStop() { if (this._coopCdTimer) clearTimeout(this._coopCdTimer); this._coopCdTimer = null; },
    _coopCdTick() {
      this._coopCdTimer = null;
      if (!this.data.coopHelp) return;
      const left = coop.cooldownLeftSec(this._coopCdUntil || 0, Date.now());
      const text = coop.cooldownSecText(left);
      if (text !== (this.data.coopHelp.cooldownText || '')) this.setData({ 'coopHelp.cooldownText': text });
      if (left > 0) { const t = setTimeout(() => this._coopCdTick(), 1000); if (t && t.unref) t.unref(); this._coopCdTimer = t; }
    },
    useCoopHelp(e) {
      const sheet = this.data.coopHelp;
      const level = Number(e.currentTarget.dataset.level);
      const row = sheet && sheet.rows.find(r => r.level === level);
      if (!row || row.state === 'off' || sheet.busyLevel != null) return Promise.resolve(false);
      // 未知后的重试:同一层沿用原 requestId
      const pending = sheet.unknown && sheet.unknown.operation === 'USE' && sheet.unknown.level === level ? sheet.unknown.requestId : coop.newRequestId();
      return this._coopSend('USE', level, pending);
    },
    askCoopSkip() { const s = this.data.coopHelp; if (s && s.skip && s.skip.usable && s.busyLevel == null) this.setData({ 'coopHelp.skipConfirm': true }); },
    cancelCoopSkip() { this.setData({ 'coopHelp.skipConfirm': false }); },
    confirmCoopSkip() {
      const s = this.data.coopHelp;
      if (!s || !s.skip || !s.skip.usable || s.busyLevel != null) return Promise.resolve(false);
      const pending = s.unknown && s.unknown.operation === 'SKIP' ? s.unknown.requestId : coop.newRequestId();
      return this._coopSend('SKIP', s.skip.level, pending);
    },
    _coopSend(operation, level, requestId) {
      const view = this.data.themeBag || {};
      const sheet = this.data.coopHelp;
      const body = coop.helpBody({ activityId: view.activityId, cooperation: view.cooperation, questKey: sheet.questKey, operation, level, requestId });
      if (!body) { this.setData({ 'coopHelp.loading': false, 'coopHelp.error': '本题合作状态已变化，请刷新' }); return Promise.resolve(false); }
      const seq = this._coopSeq;
      this.setData({ 'coopHelp.busyLevel': operation === 'VIEW' ? null : level, 'coopHelp.error': '' });
      return this._coopReq('/api/play/help/shared', 'POST', body, { 'content-type': 'application/json' }, true).then(res => {
        if (seq !== this._coopSeq || !this.data.coopHelp) return false;
        const r = coop.outcome(res);
        const patch = { 'coopHelp.loading': false, 'coopHelp.busyLevel': null };
        if (r.state === 'UNKNOWN') {
          Object.assign(patch, { 'coopHelp.error': operation === 'VIEW' ? '提示没有读到' : '结果未确认，再点一次会查询原请求', 'coopHelp.unknown': operation === 'VIEW' ? null : { operation, level, requestId } });
          this.setData(patch); return false;
        }
        if (r.state === 'REJECTED') { Object.assign(patch, { 'coopHelp.error': r.message, 'coopHelp.unknown': null, 'coopHelp.skipConfirm': false }); this.setData(patch); return false; }
        const d = r.data;
        patch['coopHelp.unknown'] = null;
        if (Array.isArray(d.levels)) { const lv = coop.levelRows(d.levels); patch['coopHelp.rows'] = lv.rows; patch['coopHelp.skip'] = lv.skip; }
        if (d.remainingFreeUses != null) patch['coopHelp.freeText'] = coop.freeText(d.remainingFreeUses);
        if (operation === 'USE') {
          patch['coopHelp.content'] = String(d.content || '');
          patch['coopHelp.contentLevel'] = level;
          const rows = (this.data.coopHelp.rows || []).map(row => row.level === level ? Object.assign({}, row, { state: 'unlocked', actionText: '重看' }) : row);
          patch['coopHelp.rows'] = rows;
          patch['coopHelp.chargeText'] = d.chargedPoints > 0 ? '已扣 ' + d.chargedPoints + ' 积分' : '';
        }
        if (operation === 'SKIP') {
          // 跳过:0 分 + 辅助完成;不放成功动画,刷新权威状态
          if (typeof this._stageEvent === 'function') { this._stageEvent('stage_skip', null, { scope: 'coop' }); this._stageEvent('assisted_complete', null, { via: 'skip', scope: 'coop' }); }   // CG-01-P2-9
          // L02-061: 面板直接收起,一次 setData;路径补丁写的字段马上被整块清掉,不必先发
          this._coopCdStop(); this.setData({ coopHelp: null });
          return this.refreshThemeBackpack ? this.refreshThemeBackpack().then(() => true) : true;
        }
        if (d.cooperation) {   // r17-L18 全队提示冷却(round-2:本地倒数)
          this._coopCdStop(); this._coopCdUntil = coop.cooldownUntil(d.cooperation, Date.now());
          patch['coopHelp.cooldownText'] = coop.cooldownText(d.cooperation);
          if (this._coopCdUntil) { const t = setTimeout(() => this._coopCdTick(), 1000); if (t && t.unref) t.unref(); this._coopCdTimer = t; }
        }
        if (d.cooperation && this.data.themeBag) patch['themeBag.cooperation'] = d.cooperation;
        this.setData(patch);
        return true;
      }).catch(() => {
        // L02-061: 处理里抛错也要放开按钮,不留未处理的 rejection
        if (seq === this._coopSeq && this.data.coopHelp) this.setData({ 'coopHelp.loading': false, 'coopHelp.busyLevel': null, 'coopHelp.error': '结果未确认，再点一次会查询原请求' });
        return false;
      });
    }
  };
  return api;
}

module.exports = { methods, rules };
