'use strict';
// 组队落地页（landing）和选座页（seats）：只在这一局开了掷骰时借 diceAhead 提前取 playrun/play，失败静默、不重复取。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('../helpers/ui-sandbox-vm.js');

const X = path.join(__dirname, '../..');
const pause = () => new Promise((r) => setImmediate(r));

function loadPage(rel, opts = {}) {
  const requests = [];
  const asyncCalls = [];
  const aheadCalls = [];
  let config;
  const mockAhead = {
    diceOn(info) {
      try {
        const r = info && info.journeyRules;
        const d = (typeof r === 'string' ? JSON.parse(r) : r).diceRun;
        return !!d && d.enabled === true;
      } catch (e) { return false; }
    },
    diceAhead(on) { aheadCalls.push(on); return !!on; },
  };
  const reqFn = Object.assign((id) => {
    const abs = path.resolve(path.dirname(path.join(X, rel)), id);
    if (abs.endsWith('journey-api.js')) {
      return {
        ok: (r) => r && Number(r.code) === 200,
        choices: () => Promise.resolve({ code: 200, data: null }),
        seats: () => Promise.resolve({ code: 200, data: { topicId: 42, ownerType: 1, ownerId: 42, seats: [] } }),
        gift: () => Promise.resolve({ code: 200, data: null }),
        referral: () => Promise.resolve({ code: 200, data: null }),
      };
    }
    if (abs.endsWith('journey-view.js')) {
      return {
        seatsView: (d) => ({ topicId: d.topicId, ownerType: 1, ownerId: 42, seats: [] }),
        giftView: () => ({ valid: false, stateText: '' }),
        referralView: () => ({ valid: false, stateText: '' }),
      };
    }
    if (abs.endsWith('lobby-view.js')) return { lobbyView: () => ({}), playUrl: () => '/pages/play/index?topicId=42' };
    if (abs.endsWith('join-view.js')) return { modeTiles: () => null };
    if (abs.endsWith('morph-success.js')) return { cancel() {}, settle(_p, _k, fn) { fn(); }, holdFor: () => 0 };
    if (abs.endsWith('page-motion.js')) return { enter() {}, beats: () => () => {} };
    if (abs.endsWith('topic-share.js')) return { resolveTopicCover: () => '' };
    if (abs.endsWith('art.js')) return {};
    if (abs.endsWith('modal.js')) return {};
    throw new Error('unexpected require: ' + id);
  }, {
    async: (id) => {
      asyncCalls.push(id);
      if (opts.failAsync) return Promise.reject(new Error('断网'));
      if (id.endsWith('dice-ahead.js')) return Promise.resolve(mockAhead);
      return Promise.reject(new Error('unexpected async: ' + id));
    },
  });
  const box = {
    getApp: () => ({
      getUserID: () => 'u1',
      getImgUrl: (x) => x,
      sendRequest: (r) => requests.push(r),
    }),
    Page: (c) => { config = c; },
    require: reqFn,
    wx: { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, navigateTo() {}, switchTab() {}, navigateBack() {} },
    setTimeout: () => 1,
    clearTimeout() {},
    console,
  };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(X, rel), 'utf8'), box);
  const page = Object.assign({}, config, {
    data: JSON.parse(JSON.stringify(config.data || {})),
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb.call(this); },
  });
  return { page, requests, asyncCalls, aheadCalls };
}

test('选座页 seats：开了掷骰才调 diceAhead(true)，未开传 false，失败静默', async () => {
  const s1 = loadPage('subpackageJourney/pages/seats/index.js');
  s1.page._loadExtras({ topicId: 42, ownerType: 1 });
  const r1 = s1.requests.find((r) => r.url === '/api/topic/info-to-user');
  assert.ok(r1, 'seats 必须发 /api/topic/info-to-user');
  r1.success({ code: 200, data: { id: 42, name: '测试线', journeyRules: '{"diceRun":{"enabled":true}}' } });
  await pause();
  assert.deepEqual(s1.aheadCalls, [true]);
  assert.equal(s1.page._dicePre, true);

  // 未开掷骰：不触发提前下载
  const s2 = loadPage('subpackageJourney/pages/seats/index.js');
  s2.page._loadExtras({ topicId: 43, ownerType: 1 });
  s2.requests.find((r) => r.url === '/api/topic/info-to-user').success({ code: 200, data: { id: 43, name: '普通线', journeyRules: '{}' } });
  await pause();
  assert.deepEqual(s2.aheadCalls, [false]);
  assert.equal(s2.page._dicePre, false);

  // 断网失败静默，不抛错
  const s3 = loadPage('subpackageJourney/pages/seats/index.js', { failAsync: true });
  s3.page._loadExtras({ topicId: 42, ownerType: 1 });
  s3.requests.find((r) => r.url === '/api/topic/info-to-user').success({ code: 200, data: { id: 42, name: '测试线', journeyRules: '{"diceRun":{"enabled":true}}' } });
  await pause();
  assert.equal(s3.asyncCalls.length, 1);
  assert.equal(s3.page._dicePre, undefined);
});

test('组队落地页 landing：席位入口带 topicId 时，开了掷骰才调 diceAhead(true)，失败静默', async () => {
  const l1 = loadPage('subpackageJourney/pages/landing/index.js');
  l1.page._kind = 'seat';
  l1.page._token = 'tok1';
  l1.page._topicId = 42;
  l1.page._renderSeat(1);
  assert.equal(l1.page.data.state, 'ready', '不挡首屏 ready');
  const r1 = l1.requests.find((r) => r.url === '/api/topic/info-to-user');
  assert.ok(r1, 'landing 必须发 /api/topic/info-to-user');
  r1.success({ code: 200, data: { id: 42, journeyRules: '{"diceRun":{"enabled":true}}' } });
  await pause();
  assert.deepEqual(l1.aheadCalls, [true]);
  assert.equal(l1.page._dicePre, true);

  // 再次触发不重复请求
  l1.page._preloadDice(42);
  assert.equal(l1.requests.filter((r) => r.url === '/api/topic/info-to-user').length, 1);

  // 失败静默
  const l2 = loadPage('subpackageJourney/pages/landing/index.js', { failAsync: true });
  l2.page._topicId = 42;
  l2.page._preloadDice(42);
  l2.requests[0].success({ code: 200, data: { id: 42, journeyRules: '{"diceRun":{"enabled":true}}' } });
  await pause();
  assert.equal(l2.asyncCalls.length, 1);
});
