// §26.1 合作局共享帮助面板(play 页 mixin)。纯规则在 coop-help.js;这里只管请求、在途与回执。
const coop = require('./coop-help.js');

const data = { coopHelp: null };

// 方法表写成顶层对象字面量(UI 门禁的混入扫描按 `const X = { … }` 认方法);请求函数由 methods(req) 注入。
const coopMethods = {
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

function methods(req) {
  return Object.assign({ _coopReq: req }, coopMethods);
}

module.exports = { data, methods };
