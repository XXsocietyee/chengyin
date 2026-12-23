'use strict';
// 隐私设置里的「使用数据」开关:/api/privacy/analytics/state 与 /set(docs/api/analytics-opt-out.md)。
// 只显示服务端已保存的值;读取/保存中禁用,失败时保持已保存的值并给一句短错误;迟到回包丢弃。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createRequire } = require('node:module');

const dir = path.resolve(__dirname, '../../pages/shezhi/components/privacy-sheet');
const file = path.join(dir, 'index.js');

function mount() {
  let definition, owner = '1';
  const requests = [];
  const app = {
    getUserID: () => owner, getAuthorization: () => 'token',
    // 照片识别开关另有测试(privacy-sheet-photo-consent.test.js);这里只看使用数据的两条路由。
    sendRequest: options => { if (options.url.startsWith('/api/privacy/analytics/')) requests.push(options); },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    Component: d => { definition = d; }, getApp: () => app, wx: {},
    require: name => name.endsWith('/toast.js') ? () => {} : createRequire(file)(name),
  });
  const component = { ...definition.methods, data: { ...definition.data, show: false },
    setData(patch) { Object.assign(this.data, patch); } };
  const open = () => { component.data.show = true; definition.observers.show.call(component, true); };
  return { component, definition, requests, open, switchAccount() { owner = '2'; } };
}

const ok = enabled => ({ code: 200, data: { enabled, changedAt: null, source: 'MEMBER' } });

test('opening loads the saved value; the switch appears only once it is known', () => {
  const h = mount();
  h.open();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].url, '/api/privacy/analytics/state');
  assert.equal(h.requests[0].method, 'POST');
  assert.equal(h.component.data.usageKnown, false);
  assert.equal(h.component.data.usageBusy, true);
  h.requests[0].success(ok(true));
  assert.equal(h.component.data.usageKnown, true);
  assert.equal(h.component.data.usageEnabled, true);
  assert.equal(h.component.data.usageBusy, false);
});

test('switching off shows the saved value until the server confirms', () => {
  const h = mount();
  h.open(); h.requests[0].success(ok(true));
  h.component.onUsageDataChange({ detail: { value: false } });
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[1].url, '/api/privacy/analytics/set');
  assert.deepEqual(JSON.parse(h.requests[1].data), { enabled: false });
  assert.equal(h.component.data.usageEnabled, true, '保存中仍是已保存的值');
  assert.equal(h.component.data.usageBusy, true, '保存中禁用');
  h.requests[1].success(ok(false));
  assert.equal(h.component.data.usageEnabled, false);
  assert.equal(h.component.data.usageError, '');
});

test('a failed save keeps the saved value and shows a short error', () => {
  for (const outcome of ['server', 'network', 'shape']) {
    const h = mount();
    h.open(); h.requests[0].success(ok(true));
    h.component.onUsageDataChange({ detail: { value: false } });
    if (outcome === 'server') h.requests[1].success({ code: 500, errorCode: 'ANALYTICS_PREFERENCE_UNAVAILABLE', msg: 'x' });
    else if (outcome === 'network') h.requests[1].fail({ errMsg: 'request:fail' });
    else h.requests[1].success({ code: 200, data: {} });
    assert.equal(h.component.data.usageEnabled, true, outcome);
    assert.equal(h.component.data.usageBusy, false, outcome);
    assert.equal(h.component.data.usageError, '使用数据设置未保存，请重试', outcome);
  }
});

test('a failed load shows the short error and no switch; not signed in shows neither', () => {
  const h = mount();
  h.open(); h.requests[0].fail({ errMsg: 'request:fail' });
  assert.equal(h.component.data.usageKnown, false);
  assert.equal(h.component.data.usageError, '使用数据设置读取失败');

  const guest = mount();
  guest.open(); guest.requests[0].success({ code: 500, errorCode: 'ANALYTICS_LOGIN_REQUIRED' });
  assert.equal(guest.component.data.usageKnown, false);
  assert.equal(guest.component.data.usageError, '');
});

test('no request while busy, before the value is known, or for the same value', () => {
  const h = mount();
  h.open();
  h.component.onUsageDataChange({ detail: { value: false } });
  assert.equal(h.requests.length, 1, '还不知道已保存的值时不保存');
  h.requests[0].success(ok(false));
  h.component.onUsageDataChange({ detail: { value: false } });
  assert.equal(h.requests.length, 1, '同值不发');
  h.component.onUsageDataChange({ detail: { value: true } });
  h.component.onUsageDataChange({ detail: { value: true } });
  assert.equal(h.requests.length, 2, '在途时不再发');
});

test('late replies after leaving the page or changing account are ignored', () => {
  for (const transition of ['hide', 'detach', 'account']) {
    const h = mount();
    h.open(); h.requests[0].success(ok(true));
    h.component.onUsageDataChange({ detail: { value: false } });
    if (transition === 'hide') h.definition.pageLifetimes.hide.call(h.component);
    else if (transition === 'detach') h.definition.lifetimes.detached.call(h.component);
    else h.switchAccount();
    h.requests[1].success(ok(false));
    assert.equal(h.component.data.usageEnabled, true, transition);
  }
});

test('usage data requests do not cancel a running location withdrawal', () => {
  const h = mount();
  const current = h.component.privacyActionCurrent();
  h.open();
  assert.equal(current(), true);
});

test('the usage data switch uses the same component and look as the other settings switches, short label, no new colour or motion', () => {
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
  const json = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8');
  assert.equal((wxml.match(/<cy-switch\b/g) || []).length, 2, '使用数据 + 照片识别');
  assert.equal(json.usingComponents['cy-switch'], '/components/cy/switch/index');
  const row = wxml.match(/<view wx:if="\{\{usageKnown\}\}" class="pv-sheet__switch">([\s\S]*?)<\/view>/);
  assert.ok(row, '开关行');
  assert.match(row[1], /<text class="pv-sheet__title">使用数据<\/text>/);
  assert.match(row[1], /checked="\{\{usageEnabled\}\}" disabled="\{\{usageBusy\}\}"/);
  assert.doesNotMatch(row[1], /pv-sheet__sub/, '没有说明文字');
  assert.doesNotMatch(wxss, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, '不加新颜色');
  const added = wxss.slice(wxss.indexOf('.pv-sheet__switch'), wxss.indexOf('.pv-sheet__sub {'));
  assert.doesNotMatch(added, /transition|animation/, '不加新动效');
});
