'use strict';
// 1222 A:「暂不同意」按文件版本记在本机,启动不再重复问;它永远不算同意,也不放行任何等待同意的流程。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { VERSIONS, createUsageConsent } = require('../../utils/compliance/usage-consent.js');
const { createSessionStore } = require('../../utils/session/session-store.js');
const { clearStorageForLogout } = require('../../utils/roam-player-memory.js');

const root = path.resolve(__dirname, '../..');
const CHOICE = 'cy_usage_choice_v1', DECLINED = 'cy_usage_declined_v1';
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const nextTick = () => new Promise(resolve => setTimeout(resolve, 5));

// 每次 launch = 一次冷启动:新的 app 实例,同一份本机存储
function launch(storage = new Map()) {
  let app, gates = 0; const requests = [], logins = [];
  const pages = [{ route: 'pages/index/index', showPrivacyGate() { gates++; } }];
  const wx = { getStorageSync: k => storage.get(k), setStorageSync: (k, v) => storage.set(k, v), removeStorageSync: k => storage.delete(k),
    request: r => { requests.push(r); return { abort() {} }; }, login: r => logins.push(r), showLoading() {}, hideLoading() {}, hideToast() {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), { App: a => { app = a; }, wx, console, setTimeout, clearTimeout,
    getCurrentPages: () => pages,
    require: f => f === './utils/toast.js' ? Object.assign(() => {}, { hide() {} }) : require(path.join(root, f)) });
  app.isDevEnv = () => false;
  app.globalData = { siteBaseUrl: 'http://127.0.0.1:8129', features: {} };
  const session = createSessionStore({ target: app.globalData, wx }); app.getSession = () => session;
  session.restore();
  return { app, wx, storage, requests, logins, pages, gates: () => gates,
    async start() { await app.appInitial({}); await nextTick(); } };
}
function load(h, rel) {
  let def; const file = path.join(root, rel);
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { Page: d => { def = d; }, Component: d => { def = d; }, getApp: () => h.app,
    getCurrentPages: () => h.pages, wx: Object.assign(h.wx, { navigateBack() {} }), console, setTimeout, clearTimeout, require: createRequire(file) });
  const inst = Object.assign({}, def, def.methods || {}, { data: JSON.parse(JSON.stringify(def.data)), triggerEvent() {} });
  inst.setData = patch => Object.assign(inst.data, patch);
  return inst;
}
const decline = h => load(h, 'components/cy/privacy-gate/index.js').disagreePrivacy();

test('首次启动照旧问一次;点「暂不同意」后再次冷启动不再问', async () => {
  const first = launch(); await first.start();
  assert.equal(first.gates(), 1);
  decline(first);
  const second = launch(first.storage); await second.start();
  assert.equal(second.gates(), 0);
});

test('文件升版后重新问', async () => {
  for (const key of Object.keys(VERSIONS)) {
    const h = launch(new Map([[DECLINED, Object.assign({}, VERSIONS, { [key]: 'v0.1' })]]));
    await h.start();
    assert.equal(h.gates(), 1, key);
  }
});

test('记住的「暂不同意」不算同意:不登录、不建号、不补传、不解除等待', async () => {
  const h = launch(new Map([[DECLINED, Object.assign({}, VERSIONS)], ['user_id', '7'], ['authorization', 'cached']]));
  await h.start(); await settle();
  const consent = h.app.getUsageConsent();
  assert.equal(consent.granted(), false);
  assert.equal(h.app.hasPendingPrivacyAuthorization(), true);
  await consent.syncPending();
  assert.equal(h.logins.length, 0);
  assert.deepEqual(h.requests.map(r => r.url.replace(/^http:\/\/[^/]+/, '')), ['/api/config/features'], '只有原来就有的公开开关请求');
  assert.equal([...h.storage.keys()].some(k => k.startsWith('cy_usage_pending_v1:')), false);
  let released = false; consent.ensure().then(() => { released = true; }, () => {});
  await settle(); assert.equal(released, false);
});

test('首页定位:记住的「暂不同意」下已登录用户也不弹定位说明、不定位、不留同意记录', async () => {
  const seed = () => new Map([['user_id', '7'], ['authorization', 'cached']]);
  const ask = storage => {
    const h = launch(storage), page = load(h, 'pages/index/index.js');
    h.wx.getLocation = () => assert.fail('不得定位');
    page.requestHomeCityConsent({ epoch: 0, memberId: '7', authorization: 'cached' });
    return { h, page };
  };
  const no = ask(seed().set(DECLINED, Object.assign({}, VERSIONS))); await settle();
  assert.ok(!no.page.data.locationPrompt); assert.equal(no.h.requests.length, 0);
  const yes = ask(seed().set(CHOICE, Object.assign({}, VERSIONS)));
  assert.equal(yes.page.data.locationPrompt.title, '首页城市定位', '对照:真同意时才会问');
  for (const file of ['pages/index/index.js', 'pages/roam/index.js', 'utils/analytics.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /cy_usage_declined|\.declined\(\)/, file);
  }
});

test('旧同意没删掉时也以「暂不同意」为准', () => {
  const storage = new Map([[CHOICE, Object.assign({}, VERSIONS)]]);
  const make = () => createUsageConsent({ wx: { getStorageSync: k => storage.get(k), setStorageSync: (k, v) => storage.set(k, v),
    removeStorageSync() { throw new Error('storage unavailable'); } }, openGate() {}, getUserID: () => '', getAuthorization: () => '' });
  const consent = make();
  assert.equal(consent.granted(), true);
  consent.refuse(true);
  assert.equal(consent.granted(), false);
  assert.equal(make().granted(), false, '下次启动也不得翻成同意');
});

test('用户点登录时再问;同意后清掉「暂不同意」并继续登录', async () => {
  const h = launch(new Map([[DECLINED, Object.assign({}, VERSIONS)]])); await h.start();
  h.app.firstLogin(); await settle();
  assert.equal(h.gates(), 1); assert.equal(h.logins.length, 0, '没同意前不得 wx.login');
  h.app.agreeUsageConsent({ detail: {} }, true).catch(() => {}); await settle();
  assert.equal(h.logins.length, 1);
  assert.equal(h.storage.has(DECLINED), false);
  assert.equal(launch(h.storage).app.getUsageConsent().granted(), true);
});

test('后台静默续期不弹隐私闸,也不 wx.login', async () => {
  const h = launch(new Map([[DECLINED, Object.assign({}, VERSIONS)], ['user_id', '7'], ['authorization', 'cached']])); await h.start();
  let result; h.app.reLogin(ok => { result = ok; }); await settle();
  assert.equal(result, false); assert.equal(h.gates(), 0); assert.equal(h.logins.length, 0);
});

test('不是亲手点的不记:系统返回离开、弹窗打不开', async () => {
  const back = launch(); await back.start();
  load(back, 'pages/privacy/index.js').onUnload();
  assert.equal(back.storage.has(DECLINED), false);
  const again = launch(back.storage); await again.start(); assert.equal(again.gates(), 1);

  const broken = launch(); broken.pages[0] = { route: 'pages/no-gate' };
  broken.wx.navigateTo = o => { o.fail({}); o.complete(); };
  broken.app.firstLogin(); await settle();
  assert.equal(broken.storage.has(DECLINED), false);
});

test('设置 → 隐私与定位:记住「暂不同意」后仍能进去同意;只看不选不会改掉原选择', async () => {
  const h = launch(new Map([[DECLINED, Object.assign({}, VERSIONS)]])); await h.start();
  const look = load(h, 'pages/privacy/index.js'); look.onLoad();
  assert.equal(look.data.pendingAuthorization, true, '同意按钮仍在');
  look.onUnload(); assert.equal(h.storage.has(DECLINED), true);
  const page = load(h, 'pages/privacy/index.js'); page.onLoad();
  page.data.serviceAgreed = true; page.agreePrivacy({ detail: {} }); await settle();
  assert.equal(h.app.getUsageConsent().granted(), true);
  page.onUnload();
  assert.equal(h.app.getUsageConsent().granted(), true); assert.equal(h.storage.has(DECLINED), false);
});

test('退出账号保留这台手机的选择', () => {
  const storage = new Map([[DECLINED, Object.assign({}, VERSIONS)], ['user_id', '7']]);
  clearStorageForLogout({ getStorageInfoSync: () => ({ keys: [...storage.keys()] }), getStorageSync: k => storage.get(k), removeStorageSync: k => storage.delete(k) });
  assert.equal(storage.has(DECLINED), true);
});
