// F4 P0-2:长表单页的系统返回(安卓返回键 / iOS 侧滑)在有未保存内容时先确认,不直接丢弃。
// 复用 cy-back-guard(与 club/edit 的 page-container 同一套原生返回守卫)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const PAGES = [
  { page: 'pages/publish/activity/index', handler: 'onNavBack', show: /dirty && !submitting/ },
  { page: 'pages/club/create/index', handler: 'onBackGesture', show: /logo \|\| cover/ },
  { page: 'pages/club/notify/index', handler: 'requestBack', show: /title \|\| content/ },
  { page: 'pages/club/event-ops/index', handler: 'requestBack', show: /canManage/ },
];

test('四个长表单页都挂了 cy-back-guard,返回手势走带确认的出口', () => {
  for (const p of PAGES) {
    const json = JSON.parse(read(p.page + '.json'));
    assert.equal(json.usingComponents['cy-back-guard'], '/components/cy/back-guard/index', p.page);
    const wxml = read(p.page + '.wxml');
    const m = wxml.match(/<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="(\w+)" \/>/);
    assert.ok(m, p.page);
    assert.match(m[1], p.show, p.page);
    assert.equal(m[2], p.handler, p.page);
    const js = read(p.page + '.js');
    assert.match(js, new RegExp('\\n  ' + p.handler + '\\(\\) \\{'), p.page);
    // 确认放弃后先撤守卫再退页,否则 navigateBack 会被 page-container 吃掉
    assert.match(js, /releaseNativeBackGuards\(\(\) =>/, p.page);
  }
});

function loadPage(file, extraGlobals) {
  let config;
  const modals = [];
  const nav = [];
  global.getApp = () => ({ globalData: {}, sendRequest() {} });
  global.Page = (c) => { config = c; };
  global.getCurrentPages = () => [{}, {}];
  global.wx = Object.assign({
    getSystemInfoSync: () => ({}),
    showModal: (o) => modals.push(o),
    navigateBack: (o) => nav.push(['back', o]),
    switchTab: (o) => nav.push(['tab', o]),
  }, extraGlobals);
  const full = path.join(root, file);
  delete require.cache[require.resolve(full)];
  require(full);
  const vm = Object.assign({}, config);
  vm.data = JSON.parse(JSON.stringify(config.data));
  vm.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
  return { vm, modals, nav };
}

test('群发通知:空表单直接返回,写了内容先问', () => {
  const { vm, modals, nav } = loadPage('pages/club/notify/index.js');
  vm.requestBack();
  assert.equal(nav.length, 1);
  assert.equal(modals.length, 0);
  vm.data.content = '周六集合改到 9 点';
  vm.requestBack();
  assert.equal(modals.length, 1);
  assert.equal(nav.length, 1);
});

test('活动运营:排期改动后返回先问,未改动直接返回', () => {
  const { vm, modals, nav } = loadPage('pages/club/event-ops/index.js');
  vm._markSeriesBaseline();
  vm.requestBack();
  assert.equal(modals.length, 0);
  assert.equal(nav.length, 1);
  vm.data.capacity = '20';
  vm.requestBack();
  assert.equal(modals.length, 1);
  assert.equal(nav.length, 1);
});

test('F4 P0-3 活动运营「添加日期」:表单有改动先确认,不再直接清空', () => {
  const wxml = read('pages/club/event-ops/index.wxml');
  assert.match(wxml, /bindtap="startNewDate"[\s\S]{0,200}添加日期/);
  const { vm, modals } = loadPage('pages/club/event-ops/index.js');
  vm.data.topics = [];
  vm._markSeriesBaseline();
  vm.data.capacity = '20';
  vm.data.customDates = ['2026-12-05', '2026-12-12'];
  vm.startNewDate();
  assert.equal(modals.length, 1);
  assert.equal(vm.data.capacity, '20');
  assert.deepEqual(vm.data.customDates, ['2026-12-05', '2026-12-12']);
  modals[0].success({ confirm: true });
  assert.equal(vm.data.capacity, '');
  vm.startNewDate();
  assert.equal(modals.length, 1, '未改动的表单不弹确认');
});
