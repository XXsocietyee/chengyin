'use strict';
// 护照落进票夹以后直接就是票夹：故事页那头护照一直盖到页面换走；票夹那头第一次渲染就是交过来的那张票，真的读到了再换，慢、失败都不露灰壳和空
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const X = path.resolve(__dirname, '../..'), was = { getApp: global.getApp, Page: global.Page, wx: global.wx, getCurrentPages: global.getCurrentPages };
let owner = '7', sent = [], page; const G = {};
global.getApp = () => ({ globalData: G, getImgUrl: (s) => s, getUserID: () => owner, getPageSize: () => 10, getTotalPage: (t, n) => Math.ceil(t / n), getRequestErrorMessage: (r, s) => s, sendRequest: (q) => sent.push(q) });
global.Page = (p) => { page = p; }; global.wx = { getStorageSync: () => '', setStorageSync() {}, showToast() {} };
require(path.join(X, 'subpackageMember/signup/index.js')); const W = require(path.join(X, 'pages/playrun/story/wallet.js'));
test.after(() => Object.assign(global, was));

const row = { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, usableState: 'USABLE', usableUntil: null, clearState: 'CLEARED', topicCompleted: true, cmsTopic: { id: 4, name: '样例路线', imgUrl: 'a.jpg', productType: 1, intro: '介绍' }, memberPhone: '样例手机号', qrcode: '样例入场码' };
const other = { ...row, id: 40, ownerId: 5, topicCompleted: false, clearState: 'NOT_CLEARED', cmsTopic: { id: 5, name: '别的', imgUrl: 'b.jpg' } };
async function hand(answer = { code: 200, data: row }, reg = '31') {
  const w = W.createWallet({ page: { data: { regId: reg, topicId: 4, topicName: '样例路线', topicCover: 'a.jpg', productType: 1 } }, send: async () => { if (!answer) throw new Error('断网'); return answer; }, put() {} });
  w.ready(); await new Promise((r) => { setImmediate(r); }); return w.hand('7');
}
/** 开一张票夹，记下每一次 setData 以后屏上是什么 */
function open(options = {}) {
  sent = []; const vm = { ...page, data: structuredClone(page.data), seen: [] };
  vm.setData = function (p, cb) { for (const [k, v] of Object.entries(p)) if (!/[.[]/.test(k)) this.data[k] = v; const d = this.data, t = d.ticketList[d.currentSwiperTicket]; this.seen.push(d.walletState === 'ready' ? (t ? t.wKey : '空') : d.walletState); if (cb) cb(); };
  ['_prefetchPlay', '_glassSync', '_lightStart', '_waitLogin'].forEach((k) => { vm[k] = () => {}; }); vm.moves = []; vm._deckSend = (k) => vm.moves.push(k);
  vm.onLoad(options); vm.onShow(); return vm;
}
const of = (type) => sent.filter((q) => q.url === '/api/registration/list' && q.data.owner_type === type).pop(), ok = (type, rows) => of(type).success({ code: 200, data: { rows, total: rows.length } }), bad = (type) => of(type).fail({ errMsg: '样例失败' }, 500);
const seats = (rows) => { sent.find((q) => /claim-phone/.test(q.url)).success({}); const q = sent.filter((x) => /seat-invitations\/mine/.test(x.url)).pop(); if (rows) q.success({ code: 200, data: rows }); else q.fail({}); };
const steady = (vm, from = 0) => { const s = vm.seen.slice(from).filter((v) => v !== 'topic-31'); assert.deepEqual(s, [], '中间露了别的'); };

test('交过去的只有排版要的：没有手机号、入场码、介绍', async () => {
  const h = await hand(); assert.equal(h.key, '_topic'); assert.equal(h.row.id, 31); assert.doesNotMatch(JSON.stringify(h), /手机号|入场码|介绍/);
});
test('新开一张：读票以前就是那张票；读到了悄悄换，还停在它；用完就清', async () => {
  G.walletHand = await hand(); const vm = open({ topicId: '4', regId: '31' }), at = vm.seen.findIndex((v) => v !== 'loading');
  assert.equal(G.walletHand, null); assert.equal(vm.data.walletState, 'ready'); const t = structuredClone(vm.data.ticketList[0]); assert.equal(t.wTag, '已通关');
  ok(2, []); ok(1, [structuredClone(other), structuredClone(row)]); steady(vm, at); assert.ok(!(vm._hand && vm._hand.rows._topic));
  assert.deepEqual(vm.data.ticketList[vm.data.currentSwiperTicket], t, '同一张票一个字没变'); assert.deepEqual(vm.moves.filter((m) => m === 'enter'), [], '不再升一次');
});
test('真的里头没有它：以真的为准', async () => {
  G.walletHand = await hand(); const vm = open({ topicId: '4', regId: '31' }); ok(2, []); ok(1, [structuredClone(other)]); assert.equal(vm.data.ticketList[0].id, 31, '同伴席位还没回来，先不动'); seats([]);
  assert.deepEqual(vm.data.ticketList.map((t) => t.id), [40]);
});
test('要翻页才读到它：中间不丢', async () => {
  G.walletHand = await hand(); const vm = open({ topicId: '4', regId: '31' }), at = vm.seen.findIndex((v) => v !== 'loading'), many = Array.from({ length: 10 }, (_, i) => ({ ...other, id: 100 + i }));
  ok(2, []); of(1).success({ code: 200, data: { rows: many, total: 11 } }); assert.equal(of(1).data.pageNum, 2); ok(1, [structuredClone(row)]); steady(vm, at); assert.equal(vm.data.ticketList.length, 11);
});
test('读失败：两条都没读成也还是那张票', async () => {
  G.walletHand = await hand(null); const vm = open({ topicId: '4', regId: '31' }), at = vm.seen.findIndex((v) => v !== 'loading'); bad(2); bad(1); steady(vm, at); assert.equal(vm.data.walletState, 'ready');
});
test('票夹在下面：退回来以前就摆好了，别的票不先没了，读得慢、读失败都不露灰壳', async () => {
  for (const fail of [false, true]) {
    G.walletHand = null; const vm = open(); ok(2, []); ok(1, [{ ...structuredClone(row), clearState: 'NOT_CLEARED', topicCompleted: false }, structuredClone(other)]); vm.onHide();
    const h = await hand(), at = vm.seen.length, went = []; vm.route = 'subpackageMember/signup/index'; global.getCurrentPages = () => [vm, { route: 'pages/play/index' }];
    global.wx.navigateBack = (o) => { went.push(vm.data.ticketList[vm.data.currentSwiperTicket].wTag); o.success(); };
    await W.back({ topicId: 4, regId: '31' }, h); assert.deepEqual(went, ['已通关'], '换页以前票上已经是新的字'); vm.onShow(); assert.equal(vm.data.ticketList.length, 2);
    if (fail) { bad(2); bad(1); } else { ok(2, []); ok(1, [structuredClone(row), structuredClone(other)]); }
    steady(vm, at); assert.equal(vm.data.ticketList.length, 2); assert.equal(vm.data.walletState, 'ready');
  }
});
test('同伴席位的票：没有报名号也一样；真的读到了换成真的', async () => {
  const s = { invitationId: 9, ownerType: 1, ownerId: 4, topicName: '样例路线', topicCover: 'a.jpg', inviteePhone: '样例手机号' };
  for (const [answer, key] of [[{ code: 200, data: [s] }, 'seat-9'], [null, 'seat-0']]) {
    G.walletHand = await hand(answer, ''); assert.doesNotMatch(JSON.stringify(G.walletHand), /手机号/); const vm = open({ topicId: '4' }); assert.equal(vm.data.walletState, 'ready'); assert.equal(vm.data.ticketList[0].wKey, key);
    ok(2, []); ok(1, [structuredClone(other)]); assert.equal(vm.data.walletState, 'ready'); assert.equal(vm.data.ticketList[vm.data.currentSwiperTicket].wKey, key);
    sent.find((q) => /claim-phone/.test(q.url)).success({}); sent.filter((q) => /seat-invitations\/mine/.test(q.url)).pop().success({ code: 200, data: [s] });
    assert.equal(vm.data.ticketList[vm.data.currentSwiperTicket].wKey, 'seat-9'); assert.equal(vm.data.ticketList.length, 2); assert.equal(vm._hand, null);
  }
});
test('换了人、放久了的不要；没有交接的照旧从读取中开始', async () => {
  const h = await hand(); for (const x of [{ ...h, owner: '8' }, { ...h, at: Date.now() - 9000 }, null]) { G.walletHand = x; const vm = open({ topicId: '4', regId: '31' }); assert.equal(vm.data.walletState, 'loading'); assert.equal(G.walletHand, null); assert.ok(!vm._hand); ok(2, []); ok(1, [structuredClone(row)]); assert.equal(vm.data.ticketList[0].id, 31); assert.ok(vm.moves.includes('enter')); }
});

const Module = require('node:module'), DICE = path.join(X, 'pages/play/utils/dice-run.js');
/** 真的 dice-run.js；票夹的分包由 pack() 给 */
function story(pack) {
  const m = new Module(DICE); m.filename = DICE; m.paths = []; const real = m.require.bind(m), log = [], book = [], wait = []; let go;
  const M = {}; const src = require('node:fs').readFileSync(DICE, 'utf8'), req = (k) => real(k); req.async = (k) => { assert.match(k, /subpackageMember/); assert.ok(require('node:fs').existsSync(path.join(path.dirname(DICE), k))); log.push('取'); return pack(); };
  new Function('module', 'exports', 'require', 'setTimeout', 'clearTimeout', src)(M, {}, req, (f, ms) => { wait.push([ms, f]); return wait.length; }, (i) => { if (wait[i - 1]) wait[i - 1][1] = () => {}; });
  const p = { ...M.exports.methods(() => {}, { toast: (s) => log.push(s) }), data: { dice: { on: true, page: {} }, regId: '31' }, _runSessionScope: () => 'x', _boundPlayOwner: () => '7', _endRunSession: () => log.push('收尾'), setData() {}, _diceKit: { wallet: { back: () => { log.push('走'); return new Promise((ok_, no) => { go = { ok: ok_, no }; }); } } }, _diceStage: { stop: () => log.push('撤'), tell: (n) => log.push(n) }, _diceWallet: { hand: () => null, free() {} }, _plainStop() {} };
  p._diceBook = (o) => book.push(o.road);
  return { p, log, book, wait, get go() { return go; }, tick: async () => { for (let i = 0; i < 12; i++) await new Promise((r) => { setImmediate(r); }); }, async pass(ms) { const q = wait.filter((w) => w[0] === ms).pop(); q[1](); await this.tick(); } };
}
test('故事页那头：护照盖到换走；收尾只收一次；连点、按返回都只走一趟', async () => {
  let s = story(async () => {}); s.p._diceGoWallet(); s.p._diceGoWallet(); assert.equal(s.p._diceBack(), true); await s.tick(); assert.deepEqual(s.log, ['取', '走'], '换页以前什么都不撤');
  s.p._diceFree(); s.go.ok(); await s.tick(); assert.deepEqual(s.log, ['取', '走', '收尾'], '拆页面时也不撤护照');
});
test('换不成：停在护照上隔 1、2、4 秒自己再试，不撤、不说跳转失败；三次都不行写「再试一次」，点了再来', async () => {
  const s = story(async () => {}); s.p._diceGoWallet(); await s.tick(); for (const ms of [1000, 2000, 4000]) { s.go.no(new Error('样例')); await s.tick(); await s.pass(ms); }
  assert.deepEqual(s.log, ['取', '走', '走', '走', '走']); s.go.no(new Error('样例')); await s.tick(); assert.deepEqual(s.book.at(-1), { ok: true, again: true }); assert.equal(s.p._diceBack(), true, '这时按返回也不露故事页');
  s.p.onDicePage({ detail: { type: 'wallet-again' } }); await s.tick(); s.go.ok(); await s.tick(); assert.deepEqual(s.log.slice(5), ['取', '走', '收尾']); assert.ok(!s.log.includes('back') && !s.log.includes('跳转失败') && !s.log.includes('撤'));
});
test('叫了没动静：当没换成，自己再试', async () => { const s = story(async () => {}); s.p._diceGoWallet(); await s.tick(); await s.pass(3000); await s.pass(1000); assert.deepEqual(s.log, ['取', '走', '走']); });
test('票夹的分包：护照一出来就取；没到不换页；取不到隔 1、2、4 秒再取，都不行写「再试一次」', async () => {
  let give; let s = story(() => new Promise((f) => { give = f; })); s.p._diceWallet.ready = () => {}; s.p.onDiceView({ detail: { scene: 'passport' } }); await s.tick();
  assert.equal(s.log[0], '取'); s.p._diceGoWallet(); await s.tick(); assert.deepEqual(s.log, ['取']); assert.deepEqual(s.book.at(-1), { ok: false }); give(); await s.tick(); assert.deepEqual(s.log, ['取', '走']); assert.deepEqual(s.book.at(-1), { ok: true });
  s = story(async () => { throw new Error('断网'); }); s.p._diceGoWallet(); await s.tick(); for (const ms of [1000, 2000, 4000]) await s.pass(ms); assert.deepEqual(s.log, ['取', '取', '取', '取']); assert.deepEqual(s.book.at(-1), { ok: false, again: true });
});
// 组长字条 11:30：回来的先后怎么排，屏上都一直是那张票：有封面、「查看记录」、位置不动
const face = (vm) => { const t = vm.data.ticketList[vm.data.currentSwiperTicket]; return t ? [t.ownerId, t.wGo, t.wImg].join() : '空'; };
const PERM = [['t', 'a', 's'], ['t', 's', 'a'], ['a', 't', 's'], ['a', 's', 't'], ['s', 't', 'a'], ['s', 'a', 't']];
test('列表先后回来：不出灰票，按钮不倒回「开始游戏」，位置不动', async () => {
  const seat = { invitationId: 9, ownerType: 1, ownerId: 4, topicName: '样例路线', topicCover: '' }, stale = { ...structuredClone(row), clearState: 'NOT_CLEARED', topicCompleted: false };
  const act = { id: 60, ownerType: 2, ownerId: 8, registrationStatus: 2, paymentStatus: 2, cmsActivity: { id: 8, name: '样例场次', imgUrl: 'c.jpg' } };
  // 真的里头：有它也有同伴席位；服务端还没记上走完；只剩同伴席位；同伴席位读不到
  const CASES = [[[row, other], [seat]], [[other, stale], [seat]], [[other], [seat]], [[other, row], null]];
  for (const order of PERM) for (const [topics, s] of CASES) {
    G.walletHand = await hand(); const vm = open({ topicId: '4', regId: '31' }), faces = []; const set = vm.setData;
    vm.setData = function (p, cb) { set.call(this, p, cb); faces.push(face(this)); };
    for (const k of order) { if (k === 't') ok(1, structuredClone(topics)); else if (k === 'a') ok(2, [structuredClone(act)]); else seats(s && structuredClone(s)); }
    const why = order.join('') + ' ' + CASES.findIndex((c) => c[0] === topics);
    assert.deepEqual([...new Set(faces)], ['4,查看记录,a.jpg'], why); assert.ok(vm.data.ticketList.length >= 2, why + ' 真的换上来了'); assert.ok(!vm._hand || !vm._hand.show, why);
  }
});
test('真的那张换了封面：新封面取到了才换', async () => {
  let got; global.wx.getImageInfo = (o) => { got = o; };
  try {
    G.walletHand = await hand(); const vm = open({ topicId: '4', regId: '31' }), at = vm.seen.length; ok(2, []); ok(1, [{ ...structuredClone(row), cmsTopic: { ...row.cmsTopic, imgUrl: 'new.jpg' } }, structuredClone(other)]);
    assert.equal(vm.data.ticketList.length, 1, '列表还没换'); assert.deepEqual(vm.seen.slice(at).filter((v) => v !== 'topic-31'), []); assert.equal(face(vm), '4,查看记录,a.jpg'); assert.equal(got.src, 'new.jpg'); got.success({}); assert.equal(face(vm), '4,查看记录,new.jpg'); assert.equal(vm.data.ticketList.length, 2);
  } finally { delete global.wx.getImageInfo; }
});
test('场次的票按场次认：同一条线路的别的票不算它', async () => {
  const act = { id: 60, ownerType: 2, ownerId: 8, registrationStatus: 2, paymentStatus: 2, topicCompleted: true, clearState: 'CLEARED', cmsActivity: { id: 8, name: '样例场次', imgUrl: 'c.jpg' } };
  G.walletHand = { key: '_activity', owner: '7', at: Date.now(), row: act }; const vm = open(); assert.equal(vm.data.ticketList[0].id, 60);
  ok(1, [{ ...structuredClone(row), ownerId: 8, cmsTopic: { ...row.cmsTopic, id: 8 } }]); assert.deepEqual(vm.data.ticketList.map((t) => t.id), [60]); ok(2, [structuredClone(act)]); assert.equal(vm.data.ticketList[vm.data.currentSwiperTicket].id, 60); assert.equal(vm.data.ticketList.length, 2);
});
