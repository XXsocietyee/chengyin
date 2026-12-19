'use strict';
// 2026-12-14 业主「一开始不需要在第一站附近，起点不用卡太紧；起点没有圣诞树，也没有扫站点码；点开启定位没有任何反馈」:
//   · 圣诞颂歌(xmas-gate.isCarol)不设开局闸:打开首站玩法 / 点到达都不问定位、不判 300 米(首站带坐标时也一样)
//   · 圣诞颂歌没有「扫站点码 / 扫码到达」:说明与引导的取消键是「暂不开启」,点了不开扫码,站点卡不给扫码兜底
//   · 其它路线照旧;取位置失败(手机定位关 / 隐私 / 拒绝 / 超时)一律有看得见的反馈
const test = require('node:test');
const assert = require('node:assert/strict');

const CAROL = 9920001, OTHER = 31;

function harness(topicId, nodeExtra) {
  const requests = [], dialogs = [], toasts = [], scans = [], arrived = [];
  let locate = null;
  let definition;
  const app = { getUserID: () => 7, sendRequest: (request) => requests.push(request) };
  global.getApp = () => app;
  global.Page = (page) => { definition = page; };
  global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {},
    showToast: (o) => toasts.push(o.title), showModal: (o) => dialogs.push(o), scanCode: (o) => scans.push(o),
    getLocation: (o) => { if (locate) locate(o); } };
  const file = require.resolve('../../pages/play/index.js');
  delete require.cache[file]; require(file);
  const page = Object.assign({}, definition, { data: structuredClone(definition.data) });
  Object.assign(page.data, { topicId, loading: true });
  page.setData = function (patch, callback) {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.split('.'); let target = this.data;
      for (const part of parts.slice(0, -1)) target = target[part] || (target[part] = {});
      target[parts.at(-1)] = value;
    }
    if (callback) callback();
  };
  for (const method of ['_applyStoryVars', '_applyLook', '_probeCasebook', '_ensureSessionClock',
    '_syncIdleStats', '_syncRunState', '_restoreRunSession', 'loadTeamProgress', '_loadPlayerGameModule',
    'refreshThemeBackpack', '_consumePendingStart', '_startThemeBgm', 'loadHudCharacter',
    'loadSessionStats', '_openStory', 'openFinish', 'openChapterFull', 'watchLocation']) page[method] = () => {};
  page.rebuild = function () { this.data.allDone = this.data.nodes.every((node) => node.done); };
  page.arrive = (nodeId, via) => arrived.push([nodeId, via]);
  async function load() {
    page.loadData(true);
    const pending = requests.splice(0);
    assert.equal(pending[0].url, '/api/play/nodes');
    pending[0].success({ code: 200, data: { registered: true, playable: true, topicId, mode: 1,
      chapters: [{ chapterId: 1, name: '第一章' }], nodes: [Object.assign({ nodeId: 11, latitude: 31.2, longitude: 121.4 }, nodeExtra)] } });
    await new Promise((resolve) => setImmediate(resolve));
    return page.data.nodes.find((n) => String(n.nodeId) === '11');
  }
  return { page, dialogs, toasts, scans, arrived, load, setLocate: (fn) => { locate = fn; } };
}

test('圣诞颂歌:首站带坐标也不问定位、不判 300 米,点到达直接到达', async () => {
  const h = harness(CAROL); const node = await h.load();
  assert.ok(node && node.lat && node.lng, '首站带坐标');
  let resumed = 0;
  assert.equal(h.page._startGate(node, () => { resumed += 1; }), false, '开局闸放行');
  h.page._loc = { latitude: 39.9, longitude: 116.4, accuracy: 10, capturedAt: Date.now() };   // 在北京
  assert.equal(h.page._startTooFar(node), '', '不判 300 米');
  h.page._loc = null;
  h.page.data.sheet = { node };
  h.page.onArriveTap();
  assert.deepEqual(h.arrived, [[11, 'arrive']]);
  assert.equal(h.dialogs.length, 0, '没有任何定位说明');
  assert.equal(h.page._startModesAvailable(), false, '也不给「换个方式开局」');
});

test('圣诞颂歌:主动开定位时取消键是「暂不开启」,点了不开扫码;站点卡不给扫码兜底', async () => {
  const h = harness(CAROL); await h.load();
  h.page.data.nextNode = { nodeId: 11 };
  h.page.requestPlayLocation();
  assert.equal(h.dialogs.length, 1);
  assert.equal(h.dialogs[0].cancelText, '暂不开启');
  assert.doesNotMatch(h.dialogs[0].content, /第一站/);
  assert.equal(h.page.data.locAsked, false, 'locAsked 只管站点卡「扫码到达」兜底');
  h.dialogs[0].success({ confirm: false });
  assert.equal(h.scans.length, 0, '不打开扫码');
  // 微信里拒绝授权的引导:取消键同样「暂不开启」
  h.page._locationGuide({ errMsg: 'getLocation:fail auth deny' });
  assert.equal(h.dialogs.at(-1).title, '打开定位');
  assert.equal(h.dialogs.at(-1).cancelText, '暂不开启');
  h.dialogs.at(-1).success({ cancel: true });
  assert.equal(h.scans.length, 0);
});

test('其它路线照旧:首站开局问定位,取消键「扫站点码」并打开扫码,超出 300 米拦下', async () => {
  const h = harness(OTHER); const node = await h.load();
  h.page.data.merchantCount = 1;   // routes16 N2:有合作商家站 = 现场有站点码(真页面由 rebuild 数出来,这里 rebuild 是桩)
  h.page.data.nextNode = { nodeId: 11 };
  assert.equal(h.page._startGate(node, () => {}), true);
  assert.equal(h.dialogs.length, 1);
  assert.equal(h.dialogs[0].cancelText, '扫站点码');
  assert.equal(h.dialogs[0].content, '确认你在第一站附近，只在本页前台使用。');
  assert.equal(h.page.data.locAsked, true);
  h.dialogs[0].success({ confirm: false });
  assert.equal(h.scans.length, 1, '「扫站点码」接着打开扫码到达');
  h.page._loc = { latitude: 39.9, longitude: 116.4, accuracy: 10, capturedAt: Date.now() };
  assert.match(h.page._startTooFar(node), /离起点太远/);
  // 一局只问一次:之后不再弹说明
  h.page.requestPlayLocation();
  assert.equal(h.dialogs.length, 1);
});

for (const [errMsg, expect] of [
  ['getLocation:fail:ERROR_NOCELL&WIFI_LOCATIONSWITCHOFF', { modal: '打开手机定位' }],
  ['getLocation:fail system permission denied', { modal: '打开手机定位' }],
  ['getLocation:fail privacy permission is not authorized', { toast: '需先同意隐私保护指引才能定位' }],
  ['getLocation:fail api scope is not declared in the privacy agreement', { toast: '需先同意隐私保护指引才能定位' }],
  ['getLocation:fail auth deny', { modal: '打开定位' }],
  ['getLocation:fail timeout', { toast: '定位失败，请稍后再试' }],
  ['', { toast: '定位失败，请稍后再试' }],
]) for (const topicId of [CAROL, OTHER]) test('定位失败有反馈 topic ' + topicId + ': ' + (errMsg || '(空)'), async () => {
  const h = harness(topicId); await h.load();
  h.setLocate((o) => o.fail({ errMsg }));
  h.page.requestPlayLocation();
  assert.equal(h.dialogs.length, 1);
  h.dialogs[0].success({ confirm: true });
  if (expect.modal) assert.equal(h.dialogs.at(-1).title, expect.modal);
  else { assert.equal(h.dialogs.length, 1, '不再弹窗'); assert.deepEqual(h.toasts, [expect.toast]); }
  assert.equal(h.page.data.gpsOk, false);
});

test('手机定位关的弹窗本页只弹一次,之后改轻提示', () => {
  const ps = require('../../utils/location/play-start.js');
  const dialogs = [], toasts = [];
  global.wx = { showModal: (o) => dialogs.push(o), showToast: (o) => toasts.push(o.title) };
  const page = { data: { topicId: OTHER } };
  const err = { errMsg: 'getLocation:fail:ERROR_NOCELL&WIFI_LOCATIONSWITCHOFF' };
  ps.guide(page, err); ps.guide(page, err);
  assert.equal(dialogs.length, 1);
  assert.deepEqual(toasts, [ps.OFF_TEXT]);
  assert.equal(ps.failKind({ errMsg: 'getLocation:fail auth denied' }), 'denied');
  assert.equal(ps.freeStart(9921501), true);
  assert.equal(ps.freeStart(9920002), false);
});

test('routes16 N2:没有站点码的城市路线(无合作商家站)照旧问定位,但取消键是「暂不开启」,不打开扫码、站点卡不给扫码兜底', async () => {
  const h = harness(OTHER); const node = await h.load();
  h.page.data.nextNode = { nodeId: 11 };
  assert.equal(h.page.data.merchantCount, 0);
  assert.equal(h.page._startGate(node, () => {}), true);
  assert.equal(h.dialogs[0].cancelText, '暂不开启');
  assert.equal(h.page.data.locAsked, false);
  h.dialogs[0].success({ confirm: false });
  assert.equal(h.scans.length, 0);
  h.page._offerStartModes = () => false;   // 已开局 / 无替代开局时才落到轻提示
  h.page._locationDeclinedToast();
  assert.equal(h.toasts.at(-1), '定位未开启');
});
