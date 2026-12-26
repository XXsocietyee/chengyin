'use strict';
// 票夹、护照三处：护照回来的票停在正中、挪上屏再画一格；底下备着的护照跟着走过的站更新；只有轮播图的主题也有封面
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const X = path.resolve(__dirname, '../..'), was = { getApp: global.getApp, Page: global.Page, Component: global.Component, Behavior: global.Behavior, wx: global.wx }, G = {};
global.getApp = () => ({ globalData: G, getImgUrl: (s) => `https://img/${s}`, getUserID: () => '7', getPageSize: () => 10 });
let page; global.Page = (p) => { page = p; };
let part; global.Component = (c) => { part = c; }; global.Behavior = (b) => b;
global.wx = { getStorageSync: () => '', getDeviceInfo: () => ({}), getWindowInfo: () => ({}) };
require(path.join(X, 'subpackageMember/signup/index.js'));
require(path.join(X, 'subpackagePass/run-passport/index.js'));
test.after(() => Object.assign(global, was));

const row = { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, cmsTopic: { id: 4, name: '最后一件失物', imgUrl: '' } };
const wallet = () => {
  const calls = [];
  const vm = { ...page, data: { ...page.data }, _walletOwner: '7', _topic: { list: [] }, _activity: { list: [] }, _seat: { list: [], read: true }, setData(p, then) { Object.assign(this.data, p); if (then) then(); } };
  ['_gateTick', '_prefetchPlay', '_bgTo', '_showQrIfNoGame', '_glassSync', '_playEnter', '_deckNudge', '_playArrive', 'syncCurrentTeam', '_picOn', '_enterArm'].forEach((k) => { vm[k] = () => {}; });
  vm._glass = { pending: 0, drawn: true, home: (i) => calls.push(['home', i]), kick: () => calls.push(['kick', vm.data.glassAway]) };
  return { vm, calls };
};

test('护照交回来：卡带直接摆到这一张正中；画布挪上屏以后再画一格', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { vm, calls } = wallet();
  G.walletHand = { key: '_topic', row, owner: '7', at: Date.now() };
  assert.equal(vm.takeHand(), true);
  assert.deepEqual(calls, [['home', 0]]);
  vm.data.glassAway = true; vm.data.walletState = 'ready'; vm._glassReveal();
  t.mock.timers.tick(64);
  assert.deepEqual(calls.filter((c) => c[0] === 'kick'), [['kick', false]]);
});

test('平常进票夹（没有护照交接）不多画', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { vm, calls } = wallet();
  vm.data.walletState = 'ready'; vm.data.ticketList = [{ wKey: 'a' }]; vm._glassReveal();
  t.mock.timers.tick(500);
  assert.deepEqual(calls, []);
});

test('卡带 home：进场、左探、拖到一半都收掉，停在那一张', () => {
  const { GlassDeck } = require(path.join(X, 'subpackageMember/signup/glass-deck.js'));
  const d = Object.assign(Object.create(GlassDeck.prototype), { enter: { t: 1, v: 0 }, nudgeAt: 5, nudgeWait: true, drag: { on: true }, snap: {}, nudge: {}, velocity: 2, scroll: 1.4, target: 3, kick() {} });
  d.home(2);
  assert.deepEqual([d.enter, d.drag, d.snap, d.nudge, d.nudgeAt, d.nudgeWait, d.scroll, d.target, d.index], [null, null, null, null, 0, false, 2, 2, 2]);
});

test('底下备着的护照：走过的站晚一步才记上，重备；演起来以后、内容没变，都不重备', () => {
  const stop = (n) => ({ name: `第${n}站`, time: '', pics: [] }), trips = (n) => [{ id: 's', stops: Array.from({ length: n }, (_, i) => stop(i + 1)) }];
  let opened = 0;
  const vm = { ...part.methods, data: { show: true, data: { wait: true, trips: trips(1) } }, _open: () => { opened += 1; }, _wait() {}, _hold() {}, _card() {} };
  vm._job = { gone: 0, seen: false, walked: vm._walk() }; vm._key = vm._sign();
  const say = () => part.observers['show, data'].call(vm, true);
  say(); assert.equal(opened, 0);
  vm.data.data = { wait: true, trips: trips(6) }; say(); assert.equal(opened, 1);
  vm._job.gone = 1; say(); assert.equal(opened, 1);
});

test('只有轮播图的主题：护照交票那一行也带上封面', () => {
  const withCover = require(path.join(X, 'pages/play/utils/row-cover.js'));
  assert.equal(withCover({ data: { cmsTopic: { imgUrl: '', imgArr: 'a.jpg,b.jpg' } } }).data.cmsTopic.imgUrl, 'https://img/a.jpg');
  assert.equal(withCover({ data: { rows: [{ cmsActivity: { imgArr: '["c.jpg"]' } }] } }).data.rows[0].cmsActivity.imgUrl, 'https://img/c.jpg');
  assert.equal(withCover({ data: { cmsTopic: { imgUrl: 'main.jpg', imgArr: 'a.jpg' } } }).data.cmsTopic.imgUrl, 'main.jpg');
  assert.equal(withCover(null), null);
});
