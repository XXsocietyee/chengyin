const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../..');

function mount() {
  let def; const modals = []; const navs = [];
  global.getApp = () => ({ globalData: {}, getUserID: () => '7', getAuthorization: () => 'Bearer x', sendRequest() { return { abort() {} }; }, tips() {} });
  global.Page = v => { def = v; };
  global.getCurrentPages = () => [{}, {}];
  global.wx = { showModal: o => modals.push(o), navigateBack: () => navs.push('back'), switchTab: () => navs.push('tab'),
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }),
    getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20 }), getMenuButtonBoundingClientRect: () => ({}) };
  const file = path.join(ROOT, 'pages/gerenziliao/gerenziliao.js');
  delete require.cache[file]; require(file);
  const page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)),
    setData(patch, cb) { for (const k of Object.keys(patch)) { if (k.includes('.')) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: patch[k] }); } else this.data[k] = patch[k]; } if (cb) cb(); } });
  page.selectComponent = () => null;
  return { page, modals, navs };
}

test('ACC-19:资料页有没保存的改动时返回先确认,确认放弃才离开;没改动直接返回', () => {
  const { page, modals, navs } = mount();
  Object.assign(page.data, { loaded: true, userInfo: Object.assign({}, page.data.userInfo, { name: '小王', introduction: '原介绍' }) });
  page.markProfileSaved();
  assert.equal(page.data.dirty, false);
  page.requestBack();
  assert.equal(navs.length, 1, '没改动直接返回'); assert.equal(modals.length, 0);

  page.setData({ tempIntroduction: '新介绍' }); page.confirm();
  assert.equal(page.data.dirty, true, '改了介绍 = 有未保存修改');
  page.requestBack();
  assert.equal(navs.length, 1, '先不离开'); assert.equal(modals.length, 1);
  modals[0].success({ confirm: false, cancel: true });
  assert.equal(navs.length, 1, '继续编辑'); assert.equal(page.data.dirty, true);
  page.requestBack(); modals[1].success({ confirm: true });
  assert.equal(navs.length, 2, '确认放弃才离开');
});

test('ACC-19:物理返回/侧滑由 page-container 守卫', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/gerenziliao/gerenziliao.wxml'), 'utf8');
  assert.match(wxml, /<cy-nav-bar overlay custom-back bind:back="requestBack" \/>/);
  assert.match(wxml, /<page-container show="\{\{dirty && !backGuardOff\}\}"[^>]*bind:afterleave="onNativeBackGuard"/);
});
