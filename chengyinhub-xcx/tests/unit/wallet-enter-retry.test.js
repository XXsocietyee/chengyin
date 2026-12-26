'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = {}, sent = [];
let page;
const was = { getApp: global.getApp, Page: global.Page, wx: global.wx };
test.after(() => Object.assign(global, was));
global.getApp = () => ({ globalData: G, getUserID: () => '7', getImgUrl: s => s,
  getPageSize: () => 2, getTotalPage: (n, size) => Math.ceil(n / size), sendRequest: q => sent.push(q) });
global.wx = { getStorageSync: () => '', showToast() {} };
global.Page = p => { page = p; };
require('../../subpackageMember/signup/index.js');

const own = { id: 31, ownerId: 4, ownerType: 1, registrationStatus: 2, paymentStatus: 2,
  cmsTopic: { id: 4, name: '样例', diceOn: true }, topicCompleted: false, clearState: 'NOT_CLEARED' };
const seat = { invitationId: 9, ownerId: 4, ownerType: 1, topicName: '样例', diceOn: true };
const current = p => p.data.ticketList[p.data.currentSwiperTicket];
function steady(p, key) {
  assert.ok(p.frames.length > 1);
  for (const frame of p.frames) assert.deepEqual(frame, [key, '查看记录']);
}
const list = type => sent.findLast(q => q.data && q.data.owner_type === type);
const reply = (type, rows, total = rows.length) => list(type).success({ code: 200, data: { rows, total } });
function seats(rows) {
  sent.findLast(q => q.url.endsWith('/claim-phone')).success({});
  sent.findLast(q => q.url.endsWith('/mine')).success({ code: 200, data: rows });
}
function open(t, row, record = false, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  sent.length = 0;
  G.enterTicket = G.walletHand = null;
  const hand = { key: row.invitationId ? '_seat' : '_topic', owner: '7', topicId: 4, at: Date.now() };
  if (record) G.enterTicket = { ...hand, row, record };
  else G.walletHand = { ...hand, row: { ...row, topicCompleted: true, clearState: 'CLEARED' } };
  const p = { ...page, data: structuredClone(page.data), frames: [], _prefetchPlay() {}, _glassSync() {},
    setData(o) {
      Object.assign(this.data, o);
      if (o.ticketList) this.frames.push([current(this)?.wKey, current(this)?.wGo]);
    } };
  p.onLoad({ topicId: '4', ...options });
  return p;
}

test('本人票读取失败、重试分页和追加同主题票，全程保留原报名号', t => {
  const p = open(t, own);
  seats([seat]); reply(2, []); list(1).fail({}, 500);
  p.retryWallet();
  reply(1, [{ ...own, id: 32 }, { ...own, id: 33 }], 3);
  reply(1, [own], 3);
  steady(p, 'topic-31');
  assert.equal(p.data.ticketList.length, 4);
  assert.equal(p.data.ticketList.find(x => x.wSeat).wGo, '开始游戏');
});

test('席位重取后仍按邀请号定位，同主题的其他票不继承通关状态', t => {
  const p = open(t, seat);
  reply(1, [own]); reply(2, []);
  sent.findLast(q => q.url.endsWith('/claim-phone')).success({});
  sent.findLast(q => q.url.endsWith('/mine')).fail({});
  p.getSeatTickets(); seats([{ ...seat, invitationId: 8 }, seat]);
  steady(p, 'seat-9');
  assert.deepEqual(p.data.ticketList.filter(x => x.wKey !== 'seat-9').map(x => x.wGo), ['开始游戏', '开始游戏']);
});

test('查看记录中途返回，原列表尚未同步完成状态也不重演进场', t => {
  const p = open(t, own, true);
  reply(1, [own]); reply(2, []); seats([]);
  steady(p, 'topic-31');
  assert.equal(current(p).wSoft, 'STARDUST');
  assert.equal(current(p).wEnter, undefined);
});

test('原票尚在重取，等分包和盖图期间追加票，查看记录仍只换一次页', async t => {
  const p = open(t, { ...own, cmsTopic: { ...own.cmsTopic, imgArr: 'upload/sample.jpg,upload/second.jpg' } }), urls = [];
  reply(2, []); seats([]); list(1).fail({}, 500); p.retryWallet();
  const ahead = require('../../subpackagePass/enter/ahead.js');
  let ready = false, release;
  t.mock.method(ahead, 'has', () => ready);
  t.mock.method(ahead, 'pack', name => name === 'play' && !ready ? new Promise(resolve => { release = resolve; }) : Promise.resolve(true));
  t.mock.method(require('../../utils/pet-choice.js'), 'current', () => 'peng');
  t.mock.method(ahead, 'warm', async () => {});
  const canvas = { getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(32) }) }) };
  t.mock.method(require('../../subpackagePass/enter/page-shot.js'), 'flat', async () => ({ canvas }));
  const query = { in: () => query, select: () => query, fields: () => query, exec: done => done([]) };
  const before = global.wx;
  t.after(() => { global.wx = before; });
  global.wx = { ...before, createSelectorQuery: () => query, createOffscreenCanvas: () => canvas,
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    canvasToTempFilePath: q => q.success({ tempFilePath: '/sample.jpg' }), redirectTo: q => urls.push(q.url) };
  p._enter = require('../../subpackagePass/enter/wallet.js').create(p);
  const append = id => { p._topic.list.unshift({ ...own, id }); p.rebuildTicketList(); p._enterArm(); };
  p._enter.go('/play', () => assert.fail('不应走普通进场'));
  append(32);
  ready = true; release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.data.enterDim, true);
  append(33);
  t.mock.timers.tick(500);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(urls, ['/play']);
  assert.equal(G.enterTicket.row.id, 31);
  assert.equal(G.enterTicket.row.cmsTopic.imgUrl, 'upload/sample.jpg');
  assert.equal('imgArr' in G.enterTicket.row.cmsTopic, false);
  assert.equal(G.enterTicket.record, true);
  assert.equal(G.enter.short, true);
});

test('退回已有票夹时旧席位不盖住护照交来的第一帧，隐藏前的请求失效', t => {
  const p = open(t, own);
  reply(1, [own]); reply(2, []); seats([seat]);
  p.getSeatTickets();
  const claim = sent.findLast(q => q.url.endsWith('/claim-phone'));
  p.onHide();
  G.walletHand = { key: '_seat', owner: '7', at: Date.now(), row: { ...seat, topicCompleted: true } };
  p.frames = [];
  p.takeHand();
  const count = sent.length;
  claim.success({});
  assert.equal(sent.length, count);
  p.onShow();
  reply(1, [own]); reply(2, []); seats([seat]);
  steady(p, 'seat-9');
});

test('未带编号的交接超过八秒，列表返回后仍能认回票', t => {
  const p = open(t, { ...seat, invitationId: '0' });
  t.mock.timers.tick(8100);
  reply(1, [own]); reply(2, []); seats([seat]);
  assert.equal(current(p).wKey, 'topic-31');
  assert.ok(p.frames.every(([, go]) => go === '查看记录'));
});

for (const pic of ['', '/sample.jpg']) test('中途返回' + (pic ? '有交接图才倒放' : '无图不盖黑'), t => {
  G.enter = pic ? { pic } : null;
  const p = open(t, own, false, { enterBack: '1' });
  assert.equal(p.data.enterDim, !!pic);
  assert.equal(p.data.enterPic, pic);
  assert.equal(!!p._enterHome, !!pic);
});
