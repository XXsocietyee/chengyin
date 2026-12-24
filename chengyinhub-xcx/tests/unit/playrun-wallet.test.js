'use strict';
// 护照演完那张票上的字，和真的票夹页（subpackageMember/signup/index.js）拿同样的一行报名算出来的，一个字都不差；走完的票还在票夹里，跳过去正好停在它
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const X = path.resolve(__dirname, '../..'), was = { getApp: global.getApp, Page: global.Page, wx: global.wx }, store = {};
global.getApp = () => ({ globalData: {}, getImgUrl: (s) => s, getUserID: () => '7', getPageSize: () => 10 });
let page; global.Page = (p) => { page = p; };
global.wx = { getStorageSync: (k) => store[k] || '' };
const signup = require(path.join(X, 'subpackageMember/signup/index.js')), W = require(path.join(X, 'pages/playrun/story/wallet.js'));
test.after(() => Object.assign(global, was));

const day = (n) => { const d = new Date(Date.now() + n * 864e5 + 288e5); return `${d.toISOString().slice(0, 10)} 23:59:59`; };
const topic = { id: 4, name: '最后一件失物', imgUrl: 'a.jpg', productType: 1 }, act = { id: 9, name: '周六那场', imgUrl: 'b.jpg', startDate: '2026-12-26 14:00:00', addressName: '甲处' };
const base = { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, cmsTopic: topic, usableState: 'USABLE', usableUntil: null };
const rows = {
  刚走完: { ...base, clearState: 'CLEARED', topicCompleted: true }, 走完还剩三天: { ...base, clearState: 'CLEARED', topicCompleted: true, usableUntil: day(3) }, 走完今天到期: { ...base, clearState: 'CLEARED', topicCompleted: true, usableUntil: day(0) },
  服务器还没记上: { ...base, clearState: 'NOT_CLEARED' }, 老接口: { ...base, usableState: undefined, usableUntil: undefined, topicCompleted: true, cmsTopic: { ...topic, endDate: day(5).slice(0, 10) } },
  亲子票: { ...base, clearState: 'CLEARED', topicCompleted: true, party: { adultCount: 1, childCount: 1 } }, 自由探索: { ...base, clearState: 'NONE', cmsTopic: { ...topic, productType: 2 } }, 退款中: { ...base, clearState: 'NOT_CLEARED', refundApplication: { status: 0, payoutStatus: 5 } },
  还没开始: { ...base, usableState: 'UPCOMING', usableFrom: '2027-01-02 00:00:00', clearState: 'NOT_CLEARED' }, 场次: { ...base, ownerType: 2, cmsTopic: null, cmsActivity: act, clearState: 'NONE' }, 场次没写时间: { ...base, ownerType: 2, cmsTopic: null, cmsActivity: { ...act, startDate: '' }, clearState: 'NONE', usableUntil: day(1) },
  没封面: { ...base, clearState: 'CLEARED', topicCompleted: true, cmsTopic: { ...topic, imgUrl: '' } },
};
// 真的票夹页把一行报名变成卡上的字
function wallet(list, opt) {
  const vm = { ...page, data: { ...page.data }, _topic: { list: list.filter((r) => r.ownerType === 1), state: 'ready' }, _activity: { list: list.filter((r) => r.ownerType === 2), state: 'ready' }, _seat: { list: [] }, _wantTopicId: '', _wantRegId: '', ...opt, setData(p) { Object.assign(this.data, p); } };
  ['_gateTick', '_prefetchPlay', '_bgTo', '_showQrIfNoGame', '_glassSync', '_playEnter', '_deckNudge', '_playArrive'].forEach((k) => { vm[k] = () => {}; });
  vm.rebuildTicketList(); return vm.data;
}

for (const [name, row] of Object.entries(rows)) test(`${name}：和票夹页一个字不差`, () => {
  for (const walked of [0, 3]) {
    store.cy_run_progress = walked ? { 31: walked } : {};
    const [real] = wallet([structuredClone(row)]).ticketList, mine = W.words(row, walked);
    assert.deepEqual(mine, { title: real.wTitle, sub: real.wSub, tag: real.wTag, go: real.wGo, image: real.wImg });
  }
});

test('走完的票还在票夹里；带报名号过去正好停在它，退回去的也还停在它', () => {
  const list = [{ ...base, id: 30, ownerId: 5, cmsTopic: { ...topic, id: 5, name: '别的' }, clearState: 'NOT_CLEARED', usableUntil: day(1) }, { ...rows.场次, id: 32 }, rows.刚走完, { ...rows.刚走完, id: 33, usableUntil: day(9) }].map((r) => structuredClone(r));
  assert.equal(signup.usableTicket(rows.刚走完), true);
  const a = wallet(list, { _wantTopicId: '4', _wantRegId: '31' }), i = a.currentSwiperTicket; assert.equal(a.ticketList[i].id, 31); assert.equal(a.ticketList[i].wTag, '已通关'); assert.equal(a.walletState, 'ready');
  const b = wallet(list, { _focusId: '31', _walletOwner: '7', _refreshOnShow: false, syncCurrentTeam() {} }); assert.equal(b.ticketList[b.currentSwiperTicket].id, 31);
  assert.equal(signup.usableTicket({ ...rows.刚走完, usableState: 'EXPIRED' }), false, '过期的不进票夹：那时候停不到它');
});

test('票夹在下面就退回去，不在就开一张；读不到报名就用手上的，读到了换成服务器那一行', async () => {
  const went = [], stack = (l) => { global.getCurrentPages = () => l.map((route) => ({ route })); };
  Object.assign(global.wx, { navigateBack: (o) => { went.push(o.delta); o.success(); }, redirectTo: (o) => { went.push(o.url); o.success(); }, reLaunch: (o) => { went.push(`re${o.url}`); o.success(); } });
  stack(['pages/index/index', 'subpackageMember/signup/index', 'pages/play/index']); await W.back({ topicId: 4, regId: '31' });
  stack(['subpackageMember/signup/index', 'pages/play/index', 'pages/playrun/index/index']); await W.back({ topicId: 4, regId: '31' });
  stack(['pages/topic/index/index', 'pages/play/index']); await W.back({ topicId: 4, regId: '31' }); stack(['pages/play/index', 'pages/playrun/index/index']); await W.back({ topicId: 4 });
  assert.deepEqual(went, [1, 2, '/subpackageMember/signup/index?topicId=4&regId=31', 're/subpackageMember/signup/index?topicId=4']);
  const got = [], vm = { data: { regId: '31', topicId: 4, topicName: '最后一件失物', topicCover: 'a.jpg' } }, wait = () => new Promise((r) => { setImmediate(r); });
  let answer = Promise.reject(new Error('断网')); answer.catch(() => {}); const c = W.createWallet({ page: vm, send: () => answer, put: (v) => got.push(v) });
  c.ready(); await wait(); assert.equal(got.length, 1); assert.deepEqual([got[0].tag, got[0].go], ['已通关', '查看记录']);
  answer = Promise.resolve({ code: 200, data: rows.走完还剩三天 }); c.ready(); await wait(); assert.equal(got[1].sub, '城市定向 · 剩 3 天'); c.ready(); await wait(); assert.equal(got.length, 2, '问到了就不再问');
  const d = W.createWallet({ page: vm, send: () => answer, put: () => got.push('晚到') }); d.ready(); d.free(); await wait(); assert.equal(got.filter((v) => v === '晚到').length, 1, '走了以后回来的不写');
});
