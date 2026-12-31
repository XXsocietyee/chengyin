'use strict';
// L10-064 / L10-068:onLaunch 不在无页面时设导航栏色;启动时藏一次 tab 位(2026-11-24 复核恢复,冷启动直达任一 tab 页不留空条);窗口/胶囊读失败也照样建好 globalData。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '../..');

function launch(wxPatch, entry = { query: {} }, owner = '') {
  const calls = [];
  const storage = new Map();
  const wx = Object.assign({
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release', version: '1.0.0' } }),
    getExtConfigSync: () => ({}),
    getStorageSync: (k) => storage.get(k), setStorageSync: (k, v) => storage.set(k, v), removeStorageSync: (k) => storage.delete(k),
    getWindowInfo: () => ({ statusBarHeight: 30, windowWidth: 375 }),
    getMenuButtonBoundingClientRect: () => ({ width: 87, height: 32, top: 34, right: 360, bottom: 66, left: 273 }),
    hideTabBar: () => calls.push('hideTabBar'),
    setNavigationBarColor: () => calls.push('setNavigationBarColor'),
    getUpdateManager: () => ({ onCheckForUpdate() {}, onUpdateReady() {}, onUpdateFailed() {} }),
    onNetworkStatusChange() {}, getNetworkType() {}, onMemoryWarning() {},
    showToast() {}, hideToast() {},
  }, wxPatch);
  let config;
  const ctx = { App: (c) => { config = c; }, getApp: () => config, getCurrentPages: () => [], wx, Promise, setTimeout, clearTimeout, console,
    require: (r) => (r.startsWith('.') ? require(path.join(ROOT, r)) : require(r)) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'), ctx, { filename: 'app.js' });
  config.appInitial = () => Promise.resolve();
  config.initPrivacyAuthorization = () => {};
  config.getSession = () => ({ restore() {}, clearSession() {}, getAuthorization: () => '', getUserID: () => owner });
  if (owner) config.getUsageConsent = () => ({ granted: () => true });
  config.onLaunch(entry);
  return { app: config, calls };
}

test('onLaunch 藏一次 tab 位(冷启动直达漫游 / 达人 / 我的也不留空条),不在没有页面时设原生导航栏色', () => {
  const { calls } = launch();
  assert.equal(calls.filter((c) => c === 'hideTabBar').length, 1);
  assert.deepEqual(calls.filter((c) => c === 'setNavigationBarColor'), []);
});

test('窗口信息与胶囊读取抛错时,globalData 仍然完整建立', () => {
  const { app } = launch({ getWindowInfo: () => { throw new Error('pc'); }, getMenuButtonBoundingClientRect: () => null });
  assert.ok(app.globalData.siteBaseUrl, '没有 siteBaseUrl 所有请求都会失败');
  assert.equal(app.globalData.statusBarHeight, 20);
  assert.equal(app.globalData.menuButtonInfo.height, 32);
});

function missing(entry, query = {}, shown) {
  const routes = [], files = new Map();
  const api = {
    getStorageSync: k => files.get(k), setStorageSync: (k, v) => files.set(k, v), removeStorageSync: k => files.delete(k),
    restartMiniProgram() {}, reLaunch: o => routes.push(o), redirectTo: () => assert.fail('找不到页时不能依赖当前页面'),
  };
  const storyRestart = require('../../pages/playrun/story/restart')
  const restart = require('../../pages/play/utils/play-restart');
  storyRestart.save(api, { memberId: '9', routeSessionId: '123', topicId: '7' }, '31');
  const { app } = launch(api, entry, '9');
  if (shown) app.onShow(shown);
  app.onPageNotFound({ path: entry.path, isEntryPage: true, query });
  assert.equal(files.has('cy_play_restart'), !!app._playRestart?.sent);
  return { routes, app, api, restart };
}

test('M1b 真 App 启动 other 后找不到页，直接去原局，不先开首页', () => {
  const { app, routes, api, restart } = missing({ path: 'bad/restart', query: {} });
  assert.deepEqual(routes.map(o => o.url), ['/pages/play/index']);
  assert.equal(restart.enter(app, api, {}).routeSessionId, '123');
  assert.equal(app._playRestart, null);
});

test('重定向的游玩页也找不到时，只回首页一次', () => {
  const { app, routes } = missing({ path: 'bad/restart' });
  app.onPageNotFound({ path: 'pages/play/index', isEntryPage: false });
  routes[0].fail();
  assert.deepEqual(routes.map(o => o.url), ['/pages/play/index', '/pages/index/index']);
  assert.equal(app._playRestart, null);
});

test('失效分享卡和迟到的场景码都保留原有兜底', () => {
  const share = missing({ path: 'pages/topic/catalog/detail', scene: 1007 }, { id: '17' });
  assert.deepEqual(share.routes.map(o => o.url), ['/pages/topic/index/index?id=17']);
  const scan = missing({ path: 'bad/scan' }, { scene: 'abc' });
  assert.deepEqual(scan.routes.map(o => o.url), ['/pages/index/index']);
  assert.equal(scan.app._playRestart, null);
});

test('冷启动后 onShow 才带出分享票，取消接续并走原来的缺页兜底', () => {
  const { app, routes } = missing({ path: 'bad/link' }, {}, { scene: 1044, shareTicket: 't' });
  assert.deepEqual(routes.map(o => o.url), ['/pages/index/index']);
  assert.equal(app._playRestart, null);
});

test('M1b 启动、onShow 都保留扫码 scene，无查询和分享票时仍走缺页接续', () => {
  const e = { path: 'bad/restart', scene: 1047, query: {} };
  const { app, routes } = missing(e, {}, e);
  assert.deepEqual(routes.map(o => o.url), ['/pages/play/index']);
  assert.ok(app._playRestart.sent);
});
