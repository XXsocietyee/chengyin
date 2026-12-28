'use strict';
const { chinaParts } = require('../../../utils/datetime.js');
const morph = require('../../../utils/morph-success.js');

const REL = { ally: '信任', neutral: '中立', guarded: '戒备' };
function hhmm(at) { const t = Number(at) > 0 ? chinaParts(Number(at)) : null; if (!t) return ''; const p = (n) => (n < 10 ? '0' : '') + n; return p(t.hours) + ':' + p(t.minutes); }  // L02-077

function methods() {
  const handlers = {
    casebook(page, res, ok, delta) {
      if (!ok(res)) { page.setData({ 'casebook.loading': false, 'casebook.error': (res && res.msg) || '案件册暂时没有读到' }); return; }
      const d = res.data;
      page.setData({ casebook: { show: true, loading: false, error: '',
        facts: d.facts || [], costs: d.costs || [],
        relations: (d.relations || []).map((r) => Object.assign({}, r, { stateLabel: REL[r.state] || '中立' })),
        log: (d.log || []).map((l, k) => Object.assign({}, l, { k, time: hhmm(l.at), delta: delta(l, page.data.themeBag) })),   // 真机 Q107c:k 作 wx:key
        found: Number(d.found) || 0, total: Number(d.total) || 0 } });
    },
    journeyRewards(page, res, ok) {
      if (!ok(res)) { page.setData({ 'journeyRewards.loading': false, 'journeyRewards.error': (res && res.msg) || '奖励暂时没有读到' }); return; }
      const names = {};
      (page.data.nodes || []).forEach((n) => { names[String(n.nodeId)] = n.name; });
      const rows = (res.data.items || res.data.nodes || []).filter((it) => it.reward && it.status !== 'none').map((it) => ({
        nodeId: it.nodeId, name: names[String(it.nodeId)] || '', reward: it.reward,
        state: it.status === 'claimed' ? '已领' : (it.claimableAt ? '待领取' : '完成后可领'),
      }));
      page.setData({ journeyRewards: { show: true, loading: false, error: '', rows } });
    },
    helpUse(page, body, c, row, patchRow, ok, definitive, chargeLine) {
      if (ok(body) && body.data && body.data.level === row.level && typeof body.data.content === 'string') {
        page._helpForget(c, 'use', row.level);
        // qx-u3 morph:内容随回包立即写入,行尾先亮勾停一拍(doneLevel),之后内容才浮出来(fresh → cy-rise-in)。
        // 重看(已解锁)不再亮勾;减动效 hold=0 直接出内容。
        const hold = row.state === 'review' ? 0 : morph.holdFor();
        patchRow({ pending: false, error: '', state: 'review', action: '重看', content: body.data.content,
          contentType: body.data.type, charge: chargeLine(body.data), fresh: hold > 0 }, { doneLevel: hold ? row.level : null });
        if (hold) {
          morph.cancel(page);
          page._morphTimer = setTimeout(() => {
            page._morphTimer = null;
            if (page._helpCurrent(c) && page.data.helpPanel.doneLevel === row.level) page._helpSet({ doneLevel: null });
          }, hold);
        }
        // F03:去掉干扰字记在服务端本局状态里,重读一次会话视图(与交卷后同一个读口),候选字才少下来
        if (body.data.type === 'POOL_TRIM') page._helpRefreshSession();
        return page.loadHelpCounter(c);
      }
      if (definitive(body)) {
        page._helpForget(c, 'use', row.level);
        patchRow({ pending: false, content: null,
          error: body.reasonCode === 'POINTS_INSUFFICIENT' ? '积分不足，本层未解锁' : (body.msg || '本层暂不可用') });
        return;
      }
      patchRow({ pending: true, error: '结果待确认' });
    },
    helpCounter(page, body, ok, project) {
      if (!ok(body)) return;
      const view = project(body.data);
      const byLevel = {};
      page.data.helpPanel.rows.forEach(row => { byLevel[row.level] = row; });
      const rows = view.rows.map(row => {
        const old = byLevel[row.level] || {};
        return Object.assign(row, { content: old.content || null, contentType: old.contentType || '', charge: old.charge || '', fresh: !!old.fresh }, page._runPanels && { pending: !!old.pending, error: old.error || '' });
      });
      page._helpSet({ rows, skip: view.skip, freeLeft: view.freeLeft });
    },
  };
  return { get(name) { return handlers[name]; } };
}

module.exports = { methods };
