'use strict';
const { exactId, reader, sameReader } = require('../../../utils/user-character.js');
const { newSessionKey } = require('../../../utils/roam-recovery.js');
const TERMINAL = ['APPLIED', 'REJECTED', 'CANCELLED'];
const i18n = require('../../../utils/i18n');
require('../../i18n/roamTeamCmd');
const tt = (k, p) => i18n.t('roamTeamCmd', k, p);

// One frozen intention per actor/domain/target. Absence from the server never clears it.
// settle(第十一轮 g2,j4 F1):终态回执是确定结果 —— APPLIED / CANCELLED 静默归档,REJECTED 归档后把后端理由
// 放进 outcome 交给页面贴在按钮旁;只有结果未知(UNKNOWN / 记录读写失败)才需要恢复卡(card)。
// 不传 settle 的调用方保持原语义:终态回执留到用户点确认。
function createRecovery({ app, platform, domain, targetId, scopeKey, changed, terminal, settle }) {
  let target = exactId(targetId);
  const actor = reader(app);
  const key = 'cy-team-event-command-v1:' + actor.id + ':' + domain + ':' + (scopeKey ? 'scope:' + encodeURIComponent(scopeKey) : target);
  let record = null, busy = false, disposed = false, storageError = '', outcome = null;
  const current = () => !disposed && sameReader(app, actor);
  const emit = () => {
    if (!current()) return;
    changed({ state: storageError ? 'STORAGE_ERROR' : record ? record.result && record.result.state || 'UNKNOWN' : '',
      requestId: record ? record.command.requestId : '', action: record ? record.command.action : '',
      input: record ? JSON.parse(JSON.stringify(record.command)) : null,
      receipt: record && record.result ? JSON.parse(JSON.stringify(record.result)) : null,
      label: record ? ({ 'attendance-config': tt('aAttCfg'), 'attendance-verify': tt('aAttVerify'), 'attendance-claim': tt('aAttClaim'), 'attendance-rotate': tt('aAttRotate'), join: tt('aJoin'), apply: tt('aApply'), signup: tt('aSignup'), quit: tt('aQuit'), kick: tt('aKick'), disband: tt('aDisband'), 'join-mode': tt('aJoinMode'), withdraw: tt('aWithdraw'), handle: tt('aHandle'), schedule: tt('aSchedule'), pause: tt('aPause'), resume: tt('aResume') }[record.command.action] || tt('aOrig')) : tt('saving'),
      outcome: outcome ? { ...outcome } : null,
      card: !!storageError || !!record && !(settle && record.result),
      busy, message: storageError || (record && record.result && record.result.message) || tt('pendingMsg') });
  };
  // Another page can settle or replace this slot while this instance is alive.
  // Never overwrite its durable intention or resurrect an acknowledged receipt.
  function ownsSnapshot() {
    try {
      const saved = platform.getStorageSync(key);
      if (JSON.stringify(saved || null) === JSON.stringify(record)) return true;
      storageError = tt('eOtherPage');
    } catch (_) { storageError = tt('eUnreadable'); }
    emit();
    return false;
  }
  function save(next) {
    platform.setStorageSync(key, next);
    const check = platform.getStorageSync(key);
    if (JSON.stringify(check) !== JSON.stringify(next)) throw new Error('原请求保存未确认');
    record = next;
  }
  try {
    const saved = platform.getStorageSync(key);
    if (saved) {
      if (!target && scopeKey) target = exactId(saved.targetId);
      if (saved.version !== 1 || saved.actor !== actor.id || saved.domain !== domain || !target || saved.targetId !== target
          || !saved.command || !/^[a-f0-9]{32}$/.test(saved.command.requestId)
          || saved.command.targetId !== target || typeof saved.command.action !== 'string') throw new Error('原请求记录无法识别，请保留记录');
      if (saved.result && (saved.result.requestId !== saved.command.requestId || !TERMINAL.includes(saved.result.state))) throw new Error('结果记录无法识别');
      record = saved;
    }
  } catch (error) { storageError = tt('eUnsafe'); }
  // Settled receipts leave only a plain outcome; the durable slot is archived so no card stays behind.
  function settleRecord() {
    if (!settle || !record || !record.result || busy) return;
    const r = record.result;
    outcome = { state: r.state, action: record.command.action, errorCode: r.errorCode || '',
      message: r.state === 'REJECTED' ? String(r.message || '') : '' };
    api.acknowledge();
  }
  emit();
  function send(mode) {
    if (!current() || !record || storageError || busy || record.result) return;
    if (!ownsSnapshot()) return;
    busy = true; emit();
    const command = JSON.parse(JSON.stringify(record.command));
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true; busy = false;
      if (!current() || !ownsSnapshot()) return;
      if (result && result.requestId === command.requestId && TERMINAL.includes(result.state)) {
        try { save({ ...record, result }); }
        catch (error) { storageError = tt('eResultSave'); emit(); return; }
        emit(); terminal(result, command); settleRecord(); return;
      }
      // Includes 4xx/5xx, malformed JSON and UNKNOWN. They do not prove rollback or non-arrival.
      emit();
    };
    try {
      const request = {
        method: 'POST', header: { 'Content-Type': 'application/json' }, hideLoading: true, autoErrorToast: false,
        data: JSON.stringify(mode === 'query' ? { requestId: command.requestId } : command),
        success: res => finish(res && res.code == 200 ? res.data : null),
        successStatusAbnormal: () => finish(null), fail: () => finish(null) };
      // Literal paths keep every domain/mode visible to the existing route scanner.
      if (domain === 'TEAM') {
        if (mode === 'query') app.sendRequest({ ...request, url: '/api/team/command/query' });
        else if (mode === 'cancel') app.sendRequest({ ...request, url: '/api/team/command/cancel' });
        else app.sendRequest({ ...request, url: '/api/team/command' });
      } else if (domain === 'SIGNUP') {
        if (mode === 'query') app.sendRequest({ ...request, url: '/api/official/signup-command/query' });
        else if (mode === 'cancel') app.sendRequest({ ...request, url: '/api/official/signup-command/cancel' });
        else app.sendRequest({ ...request, url: '/api/official/signup-command' });
      } else {
        if (mode === 'query') app.sendRequest({ ...request, url: '/api/official/command/query' });
        else if (mode === 'cancel') app.sendRequest({ ...request, url: '/api/official/command/cancel' });
        else app.sendRequest({ ...request, url: '/api/official/command' });
      }
    } catch (error) { finish(null); }
  }
  const api = {
    setTarget(value) { if (!record && !busy && current()) target = exactId(value); },
    async start(action, payload) {
      if (current() && !record && !busy) outcome = null;
      if (!current() || record || storageError || busy || !actor.id || !actor.token || !target) { emit(); return; }
      if (!ownsSnapshot()) return;
      busy = true; emit();
      try {
        const requestId = await newSessionKey(platform);
        if (!current()) { busy = false; return; }
        if (!ownsSnapshot()) { busy = false; emit(); return; }
        // Persistence precedes dispatch. Keep the exact original payload, including null/empty values.
        const command = { ...JSON.parse(JSON.stringify(payload || {})), targetId: target, action, requestId };
        save({ version: 1, actor: actor.id, domain, targetId: target, command });
      } catch (error) {
        storageError = tt('eSave'); busy = false; emit(); return;
      }
      busy = false; send('submit');
    },
    query: () => send('query'), retry: () => send('submit'), cancel: () => send('cancel'),
    acknowledge() {
      if (!current() || !record || !record.result || busy) return;
      if (!ownsSnapshot()) return;
      try {
        platform.removeStorageSync(key);
        if (platform.getStorageSync(key)) throw new Error('clear failed');
        record = null; emit();
      } catch (error) { storageError = tt('eArchive'); emit(); }
    },
    pending: () => !!record || !!storageError || busy,
    dispose() { disposed = true; },
  };
  // A terminal receipt stored by an earlier page (killed before archiving) settles the same way on reopen.
  if (settle && record && record.result && current()) settleRecord();
  return api;
}
module.exports = { createRecovery };
