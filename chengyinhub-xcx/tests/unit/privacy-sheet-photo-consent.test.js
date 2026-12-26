'use strict';
// 隐私设置里的「照片识别」开关:单独同意 photo_model_processing / object_photo 的撤回与重新同意。
// 读 /api/compliance/consents/latest;最新是 AGREE 且为服务端当前版本才算开。关 = 直接 REVOKE,开 = 原有单独同意弹窗。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '../..');
const dir = path.join(root, 'pages/shezhi/components/privacy-sheet');
const file = path.join(dir, 'index.js');

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function mount(options = {}) {
  let definition, owner = options.signedOut ? '' : '7';
  const requests = [], records = [], dialogs = [];
  const app = {
    getUserID: () => owner, getAuthorization: () => 'token',
    sendRequest: o => requests.push(o),
    recordConsent: input => { const d = deferred(); records.push({ input, ...d }); return d.promise; },
    requestSeparateConsent: (feature, isCurrent) => { const d = deferred(); dialogs.push({ feature, isCurrent, ...d }); return d.promise; },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    Component: d => { definition = d; }, getApp: () => app, wx: {},
    require: name => name.endsWith('/toast.js') ? () => {} : createRequire(file)(name),
  });
  const component = { ...definition.methods, data: { ...definition.data, show: false },
    setData(patch) { Object.assign(this.data, patch); } };
  const open = () => { component.data.show = true; definition.observers.show.call(component, true); };
  const photoReads = () => requests.filter(r => r.url === '/api/compliance/consents/latest');
  return { component, definition, requests, records, dialogs, open, photoReads, switchAccount() { owner = '8'; } };
}

const row = (eventType, docVersion = 'v1.0') => ({ code: 200, data: {
  requestId: 'consent-1', docType: 'photo_model_processing', docVersion, scene: 'object_photo', eventType } });
const flush = () => new Promise(r => setImmediate(r));

test('state: never agreed / agreed / withdrawn / older version', () => {
  for (const [answer, on] of [[{ code: 200 }, false], [row('AGREE'), true], [row('REVOKE'), false], [row('AGREE', 'v0.9'), false]]) {
    const h = mount();
    h.open();
    const read = h.photoReads();
    assert.equal(read.length, 1);
    assert.deepEqual(JSON.parse(read[0].data), { docType: 'photo_model_processing', scene: 'object_photo' });
    assert.equal(h.component.data.photoKnown, false, '回读前不显示开关');
    read[0].success(answer);
    assert.equal(h.component.data.photoKnown, true);
    assert.equal(h.component.data.photoEnabled, on, JSON.stringify(answer));
  }
});

test('the version on the switch is the one the server requires', () => {
  const { FEATURES } = require(path.join(root, 'utils/compliance/separate-consent.js'));
  const yml = fs.readFileSync(path.join(root, '../chengyinhub-admin/src/main/resources/application.yml'), 'utf8');
  const required = yml.match(/\n\s+photo_model_processing:\s*(\S+)/);
  assert.ok(required);
  assert.equal(FEATURES.photo.docVersion, required[1]);
});

test('not signed in: no switch, no error, no request', () => {
  const h = mount({ signedOut: true });
  h.open();
  assert.equal(h.photoReads().length, 0);
  assert.equal(h.component.data.photoKnown, false);
  assert.equal(h.component.data.photoError, '');
});

test('off sends exactly one REVOKE for this agreement and shows off only after the server confirmed', async () => {
  const h = mount();
  h.open(); h.photoReads()[0].success(row('AGREE'));
  h.component.onPhotoConsentChange({ detail: { value: false } });
  await flush();
  assert.equal(h.records.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(h.records[0].input)), { docType: 'photo_model_processing', scene: 'object_photo', eventType: 'REVOKE' });
  assert.equal(h.dialogs.length, 0, '关掉不先问');
  assert.equal(h.component.data.photoEnabled, true, '确认前仍是已保存的值');
  assert.equal(h.component.data.photoBusy, true);
  h.records[0].resolve({ requestId: 'consent-2' });
  await flush();
  assert.equal(h.component.data.photoEnabled, false);
  assert.equal(h.component.data.photoBusy, false);
  assert.equal(h.records.length, 1);
});

test('a failed withdrawal keeps the saved value with one short error', async () => {
  const h = mount();
  h.open(); h.photoReads()[0].success(row('AGREE'));
  h.component.onPhotoConsentChange({ detail: { value: false } });
  await flush();
  h.records[0].reject(new Error('同意记录失败'));
  await flush();
  assert.equal(h.component.data.photoEnabled, true);
  assert.equal(h.component.data.photoError, '照片识别设置未保存，请重试');
});

test('on opens the existing dialog; only a saved AGREE turns it on', async () => {
  const h = mount();
  h.open(); h.photoReads()[0].success(row('REVOKE'));
  h.component.onPhotoConsentChange({ detail: { value: true } });
  await flush();
  assert.equal(h.dialogs.length, 1);
  assert.equal(h.dialogs[0].feature, 'photo');
  assert.equal(typeof h.dialogs[0].isCurrent, 'function');
  assert.equal(h.component.data.photoEnabled, false);
  h.dialogs[0].resolve();
  await flush();
  const reads = h.photoReads();
  assert.equal(reads.length, 2, '同意后回读最新记录');
  assert.equal(h.component.data.photoEnabled, false, '回读前不变');
  reads[1].success(row('AGREE'));
  assert.equal(h.component.data.photoEnabled, true);
  assert.equal(h.records.length, 0, '开关本身不另写同意');
});

test('declined or failed stays off; declining shows no error', async () => {
  for (const [message, error] of [['已拒绝，仅停止此功能', ''], ['单独同意记录失败，请重试', '照片识别设置未保存，请重试']]) {
    const h = mount();
    h.open(); h.photoReads()[0].success({ code: 200 });
    h.component.onPhotoConsentChange({ detail: { value: true } });
    await flush();
    h.dialogs[0].reject(new Error(message));
    await flush();
    assert.equal(h.component.data.photoEnabled, false, message);
    assert.equal(h.component.data.photoBusy, false, message);
    assert.equal(h.component.data.photoError, error, message);
  }
});

test('a failed read shows one short error and no switch', () => {
  const h = mount();
  h.open(); h.photoReads()[0].success({ code: 500, msg: '授权状态暂不可用' });
  assert.equal(h.component.data.photoKnown, false);
  assert.equal(h.component.data.photoError, '照片识别设置读取失败');
});

test('an account change drops the late answer', async () => {
  for (const step of ['read', 'revoke', 'dialog']) {
    const h = mount();
    h.open();
    if (step === 'read') {
      h.switchAccount();
      h.photoReads()[0].success(row('AGREE'));
      assert.equal(h.component.data.photoKnown, false, step);
      continue;
    }
    h.photoReads()[0].success(row(step === 'revoke' ? 'AGREE' : 'REVOKE'));
    h.component.onPhotoConsentChange({ detail: { value: step !== 'revoke' } });
    await flush();
    h.switchAccount();
    if (step === 'revoke') h.records[0].resolve({});
    else h.dialogs[0].resolve();
    await flush();
    assert.equal(h.component.data.photoEnabled, step === 'revoke', step);
    assert.equal(h.photoReads().length, 1, step + ':不为新账号回读');
  }
});

test('the two switches are independent', () => {
  const h = mount();
  h.open();
  const usage = h.requests.find(r => r.url === '/api/privacy/analytics/state');
  usage.success({ code: 200, data: { enabled: true } });
  h.photoReads()[0].success(row('AGREE'));
  h.component.onUsageDataChange({ detail: { value: false } });
  assert.equal(h.component.data.usageBusy, true);
  assert.equal(h.component.data.photoBusy, false, '使用数据忙不挡照片识别');
  h.component.onPhotoConsentChange({ detail: { value: false } });
  assert.equal(h.component.data.photoBusy, true);
  h.requests.find(r => r.url === '/api/privacy/analytics/set').fail({});
  assert.equal(h.component.data.usageError, '使用数据设置未保存，请重试');
  assert.equal(h.component.data.photoError, '', '一个失败不影响另一个');
});

test('the photo switch row: label 照片识别, same switch, below usage data, no helper text', () => {
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
  const usageAt = wxml.indexOf('onUsageDataChange');
  const photoRow = wxml.match(/<view wx:if="\{\{photoKnown\}\}" class="pv-sheet__switch">([\s\S]*?)<\/view>/);
  assert.ok(photoRow);
  assert.ok(wxml.indexOf(photoRow[0]) > usageAt, '在使用数据下方');
  assert.match(photoRow[1], /<text class="pv-sheet__title">照片识别<\/text>/);
  assert.match(photoRow[1], /<cy-switch checked="\{\{photoEnabled\}\}" disabled="\{\{photoBusy\}\}"/);
  assert.doesNotMatch(photoRow[1], /pv-sheet__sub/);
  assert.equal((wxml.match(/photoError/g) || []).length, 2, '一行短错误');
});
