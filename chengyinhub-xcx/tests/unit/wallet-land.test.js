'use strict';
// 护照合上落下的是哪张，票夹就一直停在哪张：护照上印的字、落下那一格、三路真票按各种先后回来以后，每一格都一样
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const X = path.resolve(__dirname, '../..'), was = { getApp: global.getApp, Page: global.Page, wx: global.wx }, G = {};
global.getApp = () => ({ globalData: G, getImgUrl: (s) => s, getUserID: () => '7', getPageSize: () => 10 });
let def; global.Page = (p) => { def = p; };
global.wx = { getStorageSync: () => '' };
require(path.join(X, 'subpackageMember/signup/index.js')); const W = require(path.join(X, 'pages/playrun/story/wallet.js'));
test.after(() => Object.assign(global, was));

const T = { id: 4, name: '最后一件失物', imgUrl: '', productType: 1 }, wait = () => new Promise((r) => { setImmediate(r); });
const own = { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, cmsTopic: T, usableState: 'USABLE', usableUntil: null, clearState: 'NOT_CLEARED' }, seat = { invitationId: 88, ownerType: 1, ownerId: 4, topicId: 4, topicName: T.name, topicCover: '', usableUntil: '' };
const other = { ...own, id: 30, ownerId: 5, cmsTopic: { ...T, id: 5, name: '别的' }, usableUntil: '2099-01-01 23:59:59' }, ok = (data) => ({ code: 200, data });
const card = (t) => t && [t.wTitle, t.wSub, t.wTag, t.wGo].join('|');

// ask：护照那边两次问到什么（null 是断网）；real：票夹里真有的
async function land({ regId = '', enter = null, ask, real }, order) {
  const put = [], vm = { ...def, data: { ...def.data }, _walletOwner: '7', _topic: { list: [], state: 'empty' }, _activity: { list: [], state: 'empty' }, _seat: { list: [], read: true }, frames: [], setData(p) { Object.assign(this.data, p); if (p.ticketList) this.frames.push(card(p.ticketList[p.currentSwiperTicket])); } };
  ['_gateTick', '_prefetchPlay', '_bgTo', '_showQrIfNoGame', '_glassSync', '_playEnter', '_deckNudge', '_playArrive', 'syncCurrentTeam'].forEach((k) => { vm[k] = () => {}; });
  G.enterTicket = enter; G.walletPic = null;
  const c = W.createWallet({ page: { data: { regId, topicId: 4, topicName: T.name, topicCover: '', productType: 1 } }, put: (v) => put.push(v), send: async (url) => { const a = /seat/.test(url) ? ask.seat : /info/.test(url) ? ask.info : ask.list; if (!a) throw new Error('断网'); return a; } });
  c.ready(); await wait(); await wait(); await wait();
  const last = put.at(-1), printed = [last.title, last.sub, last.tag, last.go].join('|');
  G.walletHand = c.hand('7'); assert.equal(vm.takeHand(), true); clearTimeout(vm._handTimer);
  for (const k of order) {
    if (k === 'topic') vm._topic = { list: structuredClone(real.topics), state: real.topics.length ? 'ready' : 'empty' }; else if (k === 'seat') vm._seat = real.miss ? { list: [], read: false, miss: true } : { list: structuredClone(real.seats), read: true }; else vm._activity = { list: [], state: 'empty' };
    vm.rebuildTicketList();
  }
  const t = vm.data.ticketList[vm.data.currentSwiperTicket]; vm._unloaded = true; c.free();
  return { printed, frames: vm.frames, t };
}
const ORDERS = [['topic', 'seat', 'act'], ['topic', 'act', 'seat'], ['seat', 'topic', 'act'], ['seat', 'act', 'topic'], ['act', 'topic', 'seat'], ['act', 'seat', 'topic']];
const list = (...r) => ok({ rows: r }), CASES = {
  自己买的: [{ regId: '31', ask: { info: ok(own) }, real: { topics: [other, own], seats: [] } }, '31'],
  '自己买的，同伴也给了席位': [{ regId: '31', ask: { info: ok(own) }, real: { topics: [other, own], seats: [seat] } }, '31'],
  '没带报名号，自己有票': [{ ask: { seat: ok([seat]), list: list(own) }, real: { topics: [other, own], seats: [seat] } }, '31'],
  只有同伴席位: [{ ask: { seat: ok([seat]), list: list() }, real: { topics: [other], seats: [seat] } }, 'seat-88'],
  '护照只问到同伴席位，票夹里还有自己的': [{ ask: { seat: ok([seat]), list: null }, real: { topics: [other, own], seats: [seat] } }, 'seat-88'],
  '护照断网，只有同伴席位': [{ ask: {}, real: { topics: [other], seats: [seat] } }, 'seat-88'],
  '护照断网，自己有票': [{ ask: {}, real: { topics: [other, own], seats: [seat] } }, '31'],
  '从票夹里同伴席位那张进来，护照断网': [{ enter: { key: '_seat', topicId: '4', owner: '7', row: seat }, ask: {}, real: { topics: [other, own], seats: [seat] } }, 'seat-88'],
  '落下的是同伴席位，票夹这一次没读成': [{ ask: { seat: ok([seat]), list: list() }, real: { topics: [other, own], seats: [], miss: true } }, 'seat-88'],
};
for (const [name, [how, id]] of Object.entries(CASES)) test(`${name}：落下以后每一格都是同一张、同一行字`, async () => {
  for (const order of ORDERS) {
    const { printed, frames, t } = await land(how, order), at = order.join('→');
    assert.match(printed, /已通关\|查看记录$/); assert.ok(frames.length > 1, at);
    assert.deepEqual([...new Set(frames)], [printed], `${at}：落下以后换了`); assert.equal(String(t.id), id, `${at}：停的不是那张`);
  }
});
