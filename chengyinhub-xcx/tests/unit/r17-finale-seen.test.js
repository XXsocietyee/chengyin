// review-1221 P1-6:看过的结局不再重放。原来这两个方法写在同一行的 // 后面,从没生效,只查源码字样的用例照样绿 —— 这里真的调用。
const test = require('node:test');
const assert = require('node:assert/strict');

const store = {};
global.getApp = () => ({ globalData: { features: {} }, isDevEnv: () => false, sendRequest() {} });
global.wx = { getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: (k) => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }), getWindowInfo: () => ({ statusBarHeight: 20 }), getSystemInfoSync: () => ({ statusBarHeight: 20 }) };
let definition;
global.Page = (value) => { definition = value; };
require('../../pages/play/index.js');

const page = (run, data, look) => Object.assign({}, definition, { data: Object.assign({ allDone: true }, data), _look: look,
  _runSessionScope: () => ({ ownerId: '7', memberId: '7', topicId: 31, activityId: 5, routeSessionId: run }) });

test('整条走完记一次,同一局回看不重放;新的一局照放', () => {
  const p = page('100');
  assert.equal(p._finSeen(), false);
  p._markFinSeen();
  assert.equal(p._finSeen(), true);
  assert.equal(page('100')._finSeen(), true, '重进页面仍记得');
  assert.equal(page('101')._finSeen(), false, '新的一局');
});

test('只走完一章不算看过结局', () => {
  const p = page('200', { allDone: false });
  p._markFinSeen();
  assert.equal(p._finSeen(), false);
});

test('圣诞颂歌与圣诞寻树回看照放:礼物页 / 圣诞卡只在那里', () => {
  const carol = page('300', { carol: true }), tree = page('301', {}, { palette: 'XMAS' });
  carol._markFinSeen(); tree._markFinSeen();
  assert.equal(carol._finSeen(), false);
  assert.equal(tree._finSeen(), false);
});
