'use strict';
// 「声音克隆」开关:门店角色页(pages/merchant)与站点角色表单(pages/topic)各一份相同副本,改一处要同步另一处。开关只显示服务端已保存的状态 ——
// 最新一条 voice_clone_processing / merchant_voice 记录是 AGREE 且版本等于服务端现行版本(currentVersion)才是开。
// 关:一次确认后记 REVOKE(服务端同一事务停用本人录音生成的所有角色声音);开:走既有单独同意弹窗。
// 请求进行中开关禁用;离开页面或换了账号后回来的结果一律丢弃。
const modal = require('../../../utils/modal.js');

const DOC_TYPE = 'voice_clone_processing';
const SCENE = 'merchant_voice';
const OFF_CONFIRM = '关闭后，用你录音生成的角色声音会停用，且不能恢复。';
const READ_FAILED = '声音克隆状态读取失败';

function isOn(row) {
  return !!row && row.docType === DOC_TYPE && row.scene === SCENE && row.eventType === 'AGREE'
    && typeof row.currentVersion === 'string' && !!row.currentVersion && row.docVersion === row.currentVersion;
}

function readState(app) {
  return new Promise((resolve, reject) => {
    try {
      app.sendRequest({
        url: '/api/compliance/consents/latest', method: 'POST',
        data: JSON.stringify({ docType: DOC_TYPE, scene: SCENE }),
        header: { 'Content-Type': 'application/json' }, hideLoading: true, autoErrorToast: false,
        success: (res) => (res && Number(res.code) === 200 ? resolve(isOn(res.data)) : reject(Error(READ_FAILED))),
        successStatusAbnormal: () => reject(Error(READ_FAILED)),
        fail: () => reject(Error(READ_FAILED)),
      });
    } catch (e) { reject(Error(READ_FAILED)); }
  });
}

function confirmOff() {
  return new Promise((resolve) => {
    try {
      modal.show({ title: '', content: OFF_CONFIRM, confirmText: '关闭', cancelText: '取消',
        success: (r) => resolve(!!(r && r.confirm)), fail: () => resolve(false) });
    } catch (e) { resolve(false); }
  });
}

/**
 * @param host     page 或 component(读写 data.voiceCloneOn / data.voiceCloneBusy)
 * @param alive    () => boolean,页面/表单仍是同一代且可见
 * @param options  { onWithdrawn(): 撤回成功后重读本页声音状态; onError(message) }
 */
function createVoiceCloneSwitch(host, app, alive, options) {
  options = options || {};
  let seq = 0;
  const member = () => String(app.getUserID() || '');
  function guard() {
    const mine = ++seq; const owner = member();
    return () => !!owner && mine === seq && owner === member() && alive();
  }
  function show(on) { host.setData({ voiceCloneOn: !!on, voiceCloneBusy: false }); }
  function load() {
    const current = guard();
    host.setData({ voiceCloneBusy: true });
    return readState(app).then((on) => { if (current()) show(on); },
      () => { if (current()) show(host.data.voiceCloneOn); });
  }
  function change(desired) {
    const saved = !!host.data.voiceCloneOn;
    if (host.data.voiceCloneBusy || !!desired === saved) { show(saved); return Promise.resolve(); }
    const current = guard();
    host.setData({ voiceCloneBusy: true });
    let withdrew = false;
    const write = desired
      ? app.requestSeparateConsent('voice', current).then(() => true)
      : confirmOff().then((yes) => {
        if (!yes || !current()) return false;
        return app.recordConsent({ docType: DOC_TYPE, scene: SCENE, eventType: 'REVOKE' }).then(() => { withdrew = true; return true; });
      });
    return write.then((written) => {
      if (!current()) return;
      if (!written) { show(saved); return; }
      return readState(app).then((on) => on, () => !withdrew).then((on) => {
        if (!current()) return;
        show(on);
        if (withdrew && options.onWithdrawn) options.onWithdrawn();
      });
    }).catch((e) => {
      if (!current()) return;
      show(saved);
      const message = String((e && e.message) || '');
      if (options.onError && message && message.indexOf('已拒绝') !== 0) options.onError('声音克隆没有改成，请重试');
    });
  }
  return { load, change };
}

module.exports = { createVoiceCloneSwitch, isOn, OFF_CONFIRM, DOC_TYPE, SCENE };
