'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = {}, sent = [];
let page, owner;
const was = { getApp: global.getApp, Page: global.Page, wx: global.wx };
test.after(() => Object.assign(global, was));
global.getApp = () => ({ globalData: G, getUserID: () => owner, getImgUrl: s => s,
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
  owner = '7';
  G.enterTicket = G.walletHand = null;
  const hand = { key: row?.invitationId ? '_seat' : '_topic', owner, topicId: 4, at: Date.now() };
  if (record) G.enterTicket = { ...hand, row, record };
  else if (row) G.walletHand = { ...hand, row: { ...row, topicCompleted: true, clearState: 'CLEARED' } };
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

for (const change of ['追加', '原票重取', '原票消失', '换账号']) test('查看记录盖图后' + change + '，只允许同一账号同一票交接', async t => {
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
  const modulePath = require.resolve('../../subpackagePass/enter/wallet.js');
  t.after(() => { delete require.cache[modulePath]; });
  p._enter = require(modulePath).create(p);
  const append = id => { p._topic.list.unshift({ ...own, id }); p.rebuildTicketList(); p._enterArm(); };
  p._enter.go('/play', () => assert.fail('不应走普通进场'));
  append(32);
  ready = true; release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.data.enterDim, true);
  if (change === '原票消失') reply(1, [another]);
  else if (change === '换账号') owner = '8';
  else if (change === '原票重取') reply(1, [another, { ...own, id: '31' }]);
  else append(33);
  t.mock.timers.tick(500);
  await new Promise(resolve => setImmediate(resolve));
  if (change === '原票消失' || change === '换账号') {
    assert.deepEqual(urls, []);
    assert.equal(G.enterTicket, null);
    assert.equal(p.data.enterDim, false);
    assert.equal(p.data.enterCut, false);
    assert.equal(p.data.enterPic, '');
    return;
  }
  assert.deepEqual(urls, ['/play']);
  assert.equal(String(G.enterTicket.row.id), '31');
  assert.equal(G.enterTicket.row.cmsTopic.imgUrl, 'upload/sample.jpg');
  assert.equal('imgArr' in G.enterTicket.row.cmsTopic, false);
  assert.equal(G.enterTicket.record, true);
  assert.equal(G.enter.short, true);
});

const another = { ...own, id: 32 }, guest = { ...seat, invitationId: 8 };
function unavailable(p, key) {
  const card = current(p);
  if (!card) return;
  assert.equal(card.wKey, key);
  assert.equal(card.wLocked, true);
  assert.equal(p._ticketTarget(card, card.kind).url, undefined);
}
function untouched(p, key) {
  const card = p.data.ticketList.find(x => x.wKey === key);
  assert.ok(card);
  assert.equal(card.wGo, '开始游戏');
  assert.notEqual(card.wTag, '已通关');
}
for (const row of [own, seat]) test('缺票不串到同线路的本人票或席位，重取只认原号 ' + (row.id || row.invitationId), t => {
  const p = open(t, row);
  reply(2, []); reply(1, [another]); seats([guest]);
  unavailable(p, row.id ? 'topic-31' : 'seat-9');
  untouched(p, 'topic-32'); untouched(p, 'seat-8');
  if (row.id) { p.retryTopic(); reply(1, [another, own]); }
  else { p.getSeatTickets(); seats([guest, seat]); }
  assert.equal(current(p).wKey, row.id ? 'topic-31' : 'seat-9');
  assert.equal(current(p).wLocked, false);
  assert.equal(current(p).wGo, '查看记录');
});
test('本人票缺失时同主题席位不继承通关，迟到的原票不抢手选票', t => {
  const p = open(t, own);
  seats([seat]); reply(1, []); reply(2, []);
  untouched(p, 'seat-9');
  p.onDeckIndex({ index: p.data.ticketList.findIndex(x => x.wSeat) });
  p.retryTopic(); reply(1, [own]);
  assert.equal(current(p).wKey, 'seat-9');
  untouched(p, 'seat-9');
});
test('手选另一张本人票后重拉整页，不跳回迟到的原票或席位', t => {
  const p = open(t, own);
  reply(1, [another]); reply(2, []); seats([seat]);
  p.onDeckIndex({ index: p.data.ticketList.findIndex(x => x.id === 32) });
  p.retryTopic(); reply(1, [own, another]);
  assert.equal(current(p).id, 32);
  untouched(p, 'topic-32');
  assert.equal(p.data.ticketList.find(x => x.id === 31).wGo, '查看记录');
});
for (const [row, cache] of [[null, false], [another, false], [seat, true], [another, true]]) {
  test('入口报名号优先，分页期间不选同线路票 ' + (row?.id || row?.invitationId || '') + cache, t => {
    const p = open(t, row, cache, { regId: '31' });
    seats([seat]); reply(2, []); reply(1, [another, { ...own, id: 33 }], 3);
    assert.ok(p.frames.every(([key]) => !key || key === 'topic-31'));
    reply(1, [own], 3);
    assert.equal(current(p).id, 31);
    untouched(p, 'topic-32'); untouched(p, 'seat-9');
  });
}
for (const order of ['tas', 'tsa', 'ats', 'ast', 'sat', 'sta']) {
  test('精确席位为空只保留锁定卡面，重取后恢复原席位 ' + order, t => {
    const p = open(t, seat);
    for (const source of order) {
      if (source === 't') reply(1, [own]);
      if (source === 'a') reply(2, []);
      if (source === 's') seats([]);
    }
    steady(p, 'seat-9');
    unavailable(p, 'seat-9');
    untouched(p, 'topic-31');
    p.retryWallet(); seats([seat]);
    assert.equal(current(p).wKey, 'seat-9');
    assert.equal(current(p).wLocked, false);
  });
}
for (const retry of [false, true]) test('精确席位读失败后重显，本人票先到不抢焦点，隐藏前重试 ' + retry, t => {
  const p = open(t, { ...seat, id: 31 });
  reply(1, [own]); reply(2, []);
  const claim = () => sent.findLast(q => q.url.endsWith('/claim-phone'));
  claim().success({});
  sent.findLast(q => q.url.endsWith('/mine')).fail({});
  assert.equal(p.data.walletState, 'ready');
  if (retry) {
    const before = claim();
    p.retryWallet();
    assert.notEqual(claim(), before);
  }
  const late = claim();
  p.onHide(); p.onShow();
  const count = sent.length;
  late.success({});
  assert.equal(sent.length, count);
  reply(1, [own]); reply(2, []); seats([guest, seat]);
  steady(p, 'seat-9');
  untouched(p, 'topic-31');
});
test('同线路另一张票先到、原票确认失效时不自动开其他票，重试读到原票再恢复', t => {
  const p = open(t, null, false, { regId: '31' });
  reply(2, []); seats([seat]); reply(1, [another]);
  assert.equal(current(p), undefined);
  const first = list(1);
  p.retryWallet();
  assert.notEqual(list(1), first);
  reply(1, [another, own]);
  assert.equal(current(p).wKey, 'topic-31');
});
test('换账号不沿用旧席位和通关状态', t => {
  const p = open(t, seat);
  reply(1, [own]); reply(2, []); seats([seat]);
  p.onHide(); owner = '8'; p.onShow();
  reply(1, [own]); reply(2, []); seats([seat]);
  assert.equal(current(p).id, 31);
  untouched(p, 'seat-9');
});
for (const field of ['regId', 'focusId']) test(field + ' 已有完成依据时标签和按钮一致，重取也不倒退', t => {
  const p = open(t, null, false, { [field]: '31' });
  reply(1, [{ ...own, clearState: 'CLEARED' }, another]);
  assert.equal(current(p).wGo, '查看记录');
  p.retryTopic(); reply(1, [{ ...own, topicCompleted: true }]);
  assert.equal(current(p).wTag, '已通关');
  p.retryTopic(); reply(1, [own]);
  assert.equal(current(p).wGo, '查看记录');
});
test('邀请号等于报名号不算本人票，失效席位不能打开', t => {
  const p = open(t, { ...seat, invitationId: 31 });
  reply(2, []); reply(1, [own]);
  seats([{ ...seat, invitationId: 31, usableUntil: '2000-01-01' }]);
  unavailable(p, 'seat-31');
  untouched(p, 'topic-31');
});
test('本人返票与列表标签矛盾时保持通关，最终失效不能操作', t => {
  const p = open(t, own);
  reply(1, [{ ...own, topicCompleted: true }]);
  assert.equal(current(p).wTag, '已通关');
  reply(2, []); seats([seat]);
  p.getTopicList(); reply(1, [{ ...own, usableState: 'EXPIRED' }]);
  unavailable(p, 'topic-31');
  untouched(p, 'seat-9');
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
