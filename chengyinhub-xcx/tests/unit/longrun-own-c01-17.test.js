'use strict';
// Written only; NOT_RUN. Authorization material is fixture-only and never persisted.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
function load() {
  let definition, member = '11';
  const logins = [], runs = [], actions = [];
  global.getApp = () => ({ globalData: {}, getUserID: () => member }); global.Page = v => { definition = v; };
  global.wx = { login: r => logins.push(r), getWeRunData: r => runs.push(r), showToast() {} };
  const file = path.resolve(__dirname, '../../pages/play/index.js'); delete require.cache[file]; require(file);
  const game = { action: (...args) => actions.push(args) };
  const page = Object.assign({}, definition, { data: { activityId: 9, topicId: 8, playKit: { kit: { type: 'steps' } } },
    _playKitNodeId: 31, selectComponent: () => game });
  return { page, logins, runs, actions, account: value => { member = value; } };
}
test('steps reads remain login then getWeRunData then original action', () => {
  const h = load(); h.page._submitSteps(); assert.equal(h.runs.length, 0);
  h.logins[0].success({ code: 'fixture-login-code' }); assert.equal(h.runs.length, 1);
  h.runs[0].success({ encryptedData: 'fixture-encrypted', iv: 'fixture-iv' });
  assert.deepEqual(h.actions, [['SUBMIT_STEPS', { code: 'fixture-login-code', encryptedData: 'fixture-encrypted', iv: 'fixture-iv' }]]);
});
for (const change of ['node', 'kit', 'account', 'unload', 'component']) test('steps payload ignores changed ' + change, () => {
  const h = load(); h.page._submitSteps(); h.logins[0].success({ code: 'fixture-login-code' });
  if (change === 'node') h.page._playKitNodeId = 32;
  if (change === 'kit') h.page.data.playKit.kit = { type: 'steps' };
  if (change === 'account') h.account('22');
  if (change === 'unload') h.page._playDisposed = true;
  if (change === 'component') h.page.selectComponent = () => ({});
  h.runs[0].success({ encryptedData: 'fixture-encrypted', iv: 'fixture-iv' });
  assert.deepEqual(h.actions, []);
});

test('微信运动等回调时防连点，失败后可再试，离开后不改下一题', () => {
  const { page, logins, runs, actions } = load();
  const kit = page.data.playKit.kit = { type: 'walk' };
  page.setData = patch => { page.data.playKit.kit.syncing = patch['playKit.kit.syncing']; };
  page._submitSteps();
  page._submitSteps();
  assert.equal(logins.length, 1);
  assert.equal(kit.syncing, true);
  logins[0].fail();
  assert.equal(kit.syncing, false);
  page._submitSteps();
  logins[1].success({ code: 'fixture' });
  page._submitSteps();
  assert.equal(logins.length, 2);
  assert.equal(kit.syncing, true);
  runs[0].success({});
  assert.equal(kit.syncing, false);
  assert.equal(actions.length, 1);
  page._submitSteps();
  page.data.playKit.kit = { type: 'walk' };
  logins[2].fail();
  assert.equal(page.data.playKit.kit.syncing, undefined);
});
