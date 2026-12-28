'use strict';
// 1.05 圣诞颂歌逐点击审查 A(docs/review/carol-taps-1217/a-buy-story.md)客户端修复:
//   A1 到达因缺定位被拒 → 取位置后接着到达      A2 非首章不接开场混音      A3 新人券只在报价高于券价时套用
//   A5 「确认支付结果」遮罩只开一层、取消也关    A6 换章停上一章旁白        A7「今天先到这儿」先撤返回守卫
//   A8 新人券在途不能付款                        A9 套券失败原文过售止 / 字段名转写
//   A10「重新开始」改「不再提示」               A11 续玩记录按账号        A12 后台播放器被接走转暂停;栈里有游玩页就回去
//   A13 开场片「跳过」+ 未就绪 5 秒看门狗        A14 开放闸用服务端时间    A15 同一混音不换源重播    A16 远端新城先等清单
require('../helpers/loaded-acts.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 主题页结算(真页面装进沙箱) ----------

function setByPath(target, key, value) {
  const parts = key.split('.');
  let cur = target;
  parts.slice(0, -1).forEach((p) => { if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {}; cur = cur[p]; });
  cur[parts[parts.length - 1]] = value;
}

function loadTopic() {
  const PAGE_PATH = path.join(ROOT, 'pages/topic/index/index.js');
  const requests = []; const loads = []; const consents = [];
  let config = null;
  const previous = { getApp: global.getApp, Page: global.Page };
  global.getApp = () => ({
    globalData: { statusBarHeight: 20, navBarHeight: 44 },
    getUserType: () => 1, getUserID: () => 500, tips() {},
    sendRequest: (o) => { requests.push(o); },
    recordConsent: () => { consents.push(1); return Promise.resolve({ code: 200 }); },
  });
  global.Page = (c) => { config = c; };
  global.wx = {
    showLoading: () => loads.push('show'), hideLoading: () => loads.push('hide'), showToast() {}, showModal() {},
    requestPayment() {}, requestSubscribeMessage() {}, navigateTo() {}, redirectTo() {}, getSystemInfo() {},
    getSystemInfoSync: () => ({ platform: 'ios' }), getStorageSync: () => '', setStorageSync() {},
    createSelectorQuery: () => { const q = { in: () => q, select: () => q, selectAll: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec: () => {} }; return q; },
  };
  delete require.cache[PAGE_PATH];
  try { require(PAGE_PATH); } finally { global.getApp = previous.getApp; global.Page = previous.Page; delete require.cache[PAGE_PATH]; }
  const vm = Object.assign({}, config, {
    setData(patch, cb) { Object.entries(patch).forEach(([k, v]) => setByPath(this.data, k, v)); if (cb) cb(); },
  });
  vm.data = JSON.parse(JSON.stringify(config.data));
  vm.data.info = { id: 9920101, name: '圣诞颂歌', endDate: '' };
  vm.data.id = 9920101;
  vm.lockedTip = () => false;
  vm._initWorkflow();
  const open = () => {
    vm._signupParts = { realName: '张三', phone: '13800001111' };
    vm._signupProfile = vm._signupParts;
    vm.onSelfPlayGoCheckout();
  };
  const last = (url) => requests.filter((r) => r.url === url).pop();
  return { vm, requests, loads, consents, open, last };
}

test('A3:报价 ¥0(通票覆盖 / 免费)时不套新人券,券留着;报价 ¥9.9 才套', async () => {
  for (const [pay, applied] of [[0, false], [1, false], [9.9, true]]) {
    const h = loadTopic(); h.open();
    h.last('/api/registration/quote').success({ code: 200, data: { payAmount: pay } });
    h.last('/api/coupon/newcomer').success({ code: 200, data: { state: 'claimed', code: 'NEW1', price: 1 } });
    const quotes = h.requests.filter((r) => r.url === '/api/registration/quote');
    assert.equal(quotes.length, applied ? 2 : 1, 'pay ' + pay);
    if (applied) assert.equal(quotes[1].data.promoCode, 'NEW1');
    else assert.equal(h.vm.data.checkout.promoCode, '');
    assert.equal(h.vm.data.checkout.promoLoading, applied, '没套就收起「核验中」');
    h.vm._unloaded = true;
  }
});

test('A3 / A9:新人券先到、报价后到 → 等报价;报价被拒(售止)不再套券', async () => {
  const h = loadTopic(); h.open();
  h.last('/api/coupon/newcomer').success({ code: 200, data: { state: 'eligible', price: 1 } });
  h.last('/api/coupon/newcomer/claim').success({ code: 200, data: { code: 'NEW2', price: 1 } });
  assert.equal(h.requests.filter((r) => r.url === '/api/registration/quote').length, 1, '报价没回来不套');
  assert.equal(h.vm.data.checkout.promoLoading, true);
  h.last('/api/registration/quote').success({ code: 200, data: { payAmount: 9.9 } });
  await sleep(350);
  const quotes = h.requests.filter((r) => r.url === '/api/registration/quote');
  assert.equal(quotes.length, 2);
  assert.equal(quotes[1].data.promoCode, 'NEW2');
  h.vm._unloaded = true;

  const r = loadTopic(); r.open();
  r.last('/api/coupon/newcomer').success({ code: 200, data: { state: 'claimed', code: 'NEW3', price: 1 } });
  r.last('/api/registration/quote').success({ code: 500, msg: 'saleEndAt 已到，自玩通行证不可再售' });
  await sleep(350);
  assert.equal(r.requests.filter((x) => x.url === '/api/registration/quote').length, 1, '被拒的报价不再自动套券');
  assert.equal(r.vm.data.checkout.promoLoading, false);
  r.vm._unloaded = true;
});

test('A9:套券失败的原话先转售止文案,带字段名的原文不给玩家看', () => {
  const h = loadTopic(); h.open();
  h.last('/api/registration/quote').success({ code: 200, data: { payAmount: 9.9 } });
  h.last('/api/coupon/newcomer').success({ code: 200, data: { state: 'ineligible', price: 1 } });
  h.vm.setData({ 'checkout.promoCode': 'ABC' });
  h.vm.onCheckoutPromoApply();
  h.last('/api/registration/quote').success({ code: 500, msg: 'saleEndAt 已到，自玩通行证不可再售' });
  assert.equal(h.vm.data.checkout.promoError, '已停售');
  h.vm.setData({ 'checkout.promoCode': 'ABC' });
  h.vm.onCheckoutPromoApply();
  h.last('/api/registration/quote').successStatusAbnormal({ msg: 'promoCode invalid_state' });
  assert.equal(h.vm.data.checkout.promoError, '暂不可购买');
  h.vm.setData({ 'checkout.promoCode': 'ABC' });
  h.vm.onCheckoutPromoApply();
  h.last('/api/registration/quote').success({ code: 200, data: { payAmount: 9.9, promoCodeApplied: false, promoErrorMsg: '该优惠码已被使用' } });
  assert.equal(h.vm.data.checkout.promoError, '该优惠码已被使用', '中文原话照常显示');
  h.vm._unloaded = true;
});

test('A8:新人券还在领(优惠码核验中)时点支付不建单、不记同意;组件支付键同样挡住并置灰', () => {
  const h = loadTopic(); h.open();
  h.last('/api/registration/quote').success({ code: 200, data: { payAmount: 9.9 } });
  h.vm.setData({ selfPlayConsentChecked: true });
  assert.equal(h.vm.data.checkout.promoLoading, true);
  h.vm.onSelfPlayConfirm();
  assert.equal(h.consents.length, 0);
  assert.equal(h.requests.filter((r) => r.url === '/api/registration/create').length, 0);
  h.vm._unloaded = true;

  const comp = read('pages/topic/components/cy/self-play-checkout/index.js');
  assert.match(comp, /if \(this\.data\.loading \|\| this\.data\.promoLoading \|\| v\.loading \|\| v\.refused\) return;/);
  assert.match(read('pages/topic/components/cy/self-play-checkout/index.wxml'), /ck__pay \{\{loading \|\| promoLoading \|\| view\.loading \? 'is-busy' : ''\}\}/);
});

test('A8:结算层关掉重开后,上一轮领券的晚到回包作废,不套到新一轮上', () => {
  const h = loadTopic(); h.open();
  const first = h.last('/api/coupon/newcomer');
  h.vm.setData({ selfPlayCheckoutShow: false });
  h.open();
  h.last('/api/registration/quote').success({ code: 200, data: { payAmount: 9.9 } });
  first.success({ code: 200, data: { state: 'claimed', code: 'OLD', price: 1 } });
  assert.equal(h.vm.data.checkout.promoCode, '');
  assert.equal(h.vm.data.checkout.promoLoading, true, '新一轮还在等自己的回包');
  h.vm._unloaded = true;
});

test('A5:「确认支付结果」遮罩核对两次也只开一层;取消 / 成功各关一次', () => {
  for (const end of ['onPayCancel', 'onPaySuccess', 'onPayFail', 'onPayUnknown']) {
    const h = loadTopic();
    let handlers = null;
    h.vm._workflow = { submit: (payload, hs) => { handlers = hs; return true; }, getState: () => 'paying' };
    h.vm._onSelfPlayPaid = () => {}; h.vm._showCheckoutFailure = () => {}; h.vm._showPaymentUnknown = () => {};
    h.vm._signupProfile = { realName: '张三', phone: '13800001111' };
    h.vm._createSelfPlayOrder(9920101);
    handlers.onPayVerifying({});
    handlers.onPayVerifying({});
    assert.deepEqual(h.loads, ['show'], end + ':只开一层');
    handlers[end]({});
    assert.deepEqual(h.loads, ['show', 'hide'], end + ':关掉');
    handlers.onPayFail({});
    assert.deepEqual(h.loads, ['show', 'hide'], '不是本页开的不再关');
  }
});

// ---------- 游玩页 ----------

function bgMgr() {
  const calls = [];
  const mgr = {
    paused: true, startTime: 0,
    play() { this.paused = false; calls.push({ op: 'play' }); },
    pause() { this.paused = true; calls.push({ op: 'pause' }); },
    stop() { this.paused = true; calls.push({ op: 'stop' }); },
    onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {},
  };
  Object.defineProperty(mgr, 'src', {
    get() { return this._src || ''; },
    set(v) { this._src = v; this.paused = false; calls.push({ op: 'src', src: v, startTime: this.startTime }); },
  });
  return { mgr, calls };
}

function leadPage(narration, chapter, nodes) {
  const flow = require('../../pages/play/utils/flow-walk.js');
  return Object.assign({
    _carolLead: true,
    data: { carol: true, isPreview: false, isMock: false, allDone: false, topicId: 9920101, chapter, nodes },
    _storyNarration: narration,
    _narration() { return narration; },
  }, flow.methods());
}

test('A2:onLoad 先放了开场混音,/nodes 回来是第 2 章 → 停掉;首章已有完成站也停', () => {
  const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');
  for (const [chapter, nodes] of [
    [{ id: 9920112, blocks: [] }, []],
    [{ id: 9920111, blocks: [] }, [{ nodeId: 1, chapterId: 9920111, done: true }]],
  ]) {
    const { mgr, calls } = bgMgr();
    const n = createStoryNarration({ wx: { getBackgroundAudioManager: () => mgr } });
    const page = leadPage(n, chapter, nodes);
    n.reveal([page._leadClip(9920101)]);
    assert.match(n.held(), /\|carol-lead$/);
    page._resumeCarolLead();
    assert.equal(page._carolLead, false);
    assert.equal(n.held(), '', '第一章开场朗读不再盖在第 ' + chapter.id + ' 章上');
    assert.ok(calls.some((c) => c.op === 'stop'));
  }
  // 章节门那一路同一判定
  const play = read('pages/play/index.js');
  assert.match(play, /if \(this\._carolLead && \(this\._leadOff\(chapter\.id\) \|\| savedGates\.length/);
  assert.match(play, /if \(this\._carolLead\) this\._narration\(\)\.reveal\(\[this\._leadClip\(options\.topicId\)\]\);/);
});

test('A2:开场片不出「跳过」也不出暂停(业主 12-17 两次);没看完不算看完,游玩页不接 10.1 秒混音', () => {
  const wxml = read('subpackageMember/signup/index.wxml');
  assert.ok(!/bindtap="finishCarol">跳过/.test(wxml) && !/sky-control/.test(wxml));
  assert.match(read('subpackageMember/signup/index.js'), /this\._playedIntro = !!e && e\.type === 'ended'/);
});

test('A15:首章服务端配音 URL 与 onLoad 那段不是同一个文件名时,后台播放器接着念,不换源从 10.1 秒重来', () => {
  const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');
  const { mgr, calls } = bgMgr();
  const n = createStoryNarration({ wx: { getBackgroundAudioManager: () => mgr } });
  const voice = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/narr-1213/xmas-narr-1-91bcda-s1.m4a';
  const page = leadPage(n, { id: 9920111, blocks: [{ key: 'cap-open', type: 'cap', voice }] }, [{ nodeId: 1, chapterId: 9920111, done: false }]);
  n.reveal([page._leadClip(9920101)]);
  assert.equal(calls.filter((c) => c.op === 'src').length, 1);
  page._resumeCarolLead();
  assert.equal(calls.filter((c) => c.op === 'src').length, 1, '没有换源');
  assert.equal(n.held(), '9920111|cap-open', '正文段落的 key 记成已读,进正文不再从头念');
  assert.equal(n.reveal([{ key: '9920111|cap-open', url: voice }]), false);
});

test('A6:换章(读完无站章 / 到站溶解)先停上一章旁白,包括暂停着的', () => {
  const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');
  const { mgr } = bgMgr();
  const n = createStoryNarration({ wx: { getBackgroundAudioManager: () => mgr } });
  const page = leadPage(n, { id: 1 }, []);
  n.reveal([{ key: '1|a', url: 'https://x/a.m4a' }]);
  n.pause();
  assert.equal(n.held(), '1|a');
  page._narrNewChapter();
  assert.equal(n.held(), '');
  assert.equal(n.reveal([{ key: '2|b', url: 'https://x/b.m4a' }]), true, '新章段落直接念,不排在上一章后面');
  const play = read('pages/play/index.js');
  // 两个换章入口(读完无站章「继续」/ 到站溶解)都落到 openChapterFull;真换章、不是只读回看、不是结局章才停
  assert.match(play, /const chapterChanged = !readOnly && this\._shownChapterId != null && this\._shownChapterId !== chapterKey; if \(chapterChanged && !chap0\.ending\) this\._narrNewChapter\(\);/);
});

test('A7:「今天先到这儿」走 goBackDetail(先撤返回守卫再退),不再弹「回到主题列表？」', async () => {
  const xp = require('../../pages/play/utils/xmas-play.js');
  global.wx = { showToast() {}, setStorageSync() {}, getStorageSync: () => '' };
  global.getApp = () => ({ getUserID: () => 7 });
  let back = 0;
  const page = Object.assign({ data: { topicId: 9920101, isPreview: true }, goBackDetail: () => { back += 1; } }, xp.methods());
  page._xmasNote = () => {};
  page.xmasPause();
  await sleep(260);
  assert.equal(back, 1);
});

test('A11:续玩记录带账号;城市页只认当前账号的,旧记录 / 别的账号不显示', () => {
  const storage = {};
  const store = { getStorageSync: (k) => storage[k], setStorageSync: (k, v) => { storage[k] = v; }, removeStorageSync: (k) => { delete storage[k]; } };
  global.getApp = () => ({ getUserID: () => 7 });
  const xp = require('../../pages/play/utils/xmas-play.js');
  global.wx = store;
  xp.noteRun({ topicId: '9920201', regId: '5', chapter: '第二节', done: false }, store);
  const picker = require('../../subpackageJourney/pages/xmas/xmas-picker.js');
  const key = picker.RESUME_KEY;
  assert.equal(storage[key].m, '7');
  const r = picker.readResume(store, null, 7);
  assert.ok(r && r.topicId === '9920201');
  assert.equal(picker.readResume(store, null, 8), null, '换号不显示上个账号的继续');
  storage[key] = { topicId: '9920201', chapter: '第二节' };
  assert.equal(picker.readResume(store, null, 7), null, '没记账号的旧记录不显示');
});

test('A12:后台播放器被别的游玩页接走,回到旧页 sync 转成暂停;点一下就接着念', () => {
  const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');
  const { mgr, calls } = bgMgr();
  const api = { getBackgroundAudioManager: () => mgr };
  const a = createStoryNarration({ wx: api });
  const b = createStoryNarration({ wx: api });
  a.reveal([{ key: '1|a', url: 'https://x/a.m4a' }]);
  b.reveal([{ key: '1|b', url: 'https://x/b.m4a' }]);
  a.sync();
  assert.equal(a.playing(), '', '不再显示「在念」');
  assert.equal(a.held(), '1|a', '手上那段留着,播放器显示暂停');
  assert.equal(a.resume(), true);
  assert.equal(calls.filter((c) => c.op === 'src').pop().src, 'https://x/a.m4a', '一次点击就从这一段重新起播');
});

function loadCity(stack, wxExtra) {
  const P = path.join(ROOT, 'subpackageJourney/pages/xmas/city/index.js');
  const picker = path.join(ROOT, 'subpackageJourney/pages/xmas/xmas-picker.js');
  delete require.cache[P]; delete require.cache[picker];
  const navs = [];
  let config = null;
  global.getApp = () => ({ globalData: { statusBarHeight: 20, navBarHeight: 44 }, getUserID: () => 7 });
  global.Page = (c) => { config = c; };
  global.getCurrentPages = () => stack;
  global.wx = Object.assign({ getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {},
    navigateTo: (o) => { navs.push(['to', o.url]); if (o.complete) o.complete(); },
    navigateBack: (o) => navs.push(['back', o.delta]), redirectTo: (o) => navs.push(['redirect', o.url]) }, wxExtra || {});
  require(P);
  const vm = Object.assign({}, config, { setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); } });
  vm.data = JSON.parse(JSON.stringify(config.data));
  return { vm, navs };
}

test('A11 / A12:城市页「继续」—— 栈里有这一局的游玩页就退回去;没有就去票夹落在这条路线的票上', () => {
  const play = { route: 'pages/play/index', options: { topicId: '9920201' } };
  const h = loadCity([{ route: 'pages/index/index' }, play, { route: 'subpackageJourney/pages/xmas/city/index' }]);
  h.vm.data.resume = { topicId: '9920201', regId: '5' };
  h.vm.continueRun();
  assert.deepEqual(h.navs, [['back', 1]]);
  const g = loadCity([{ route: 'subpackageJourney/pages/xmas/city/index' }]);
  g.vm.data.resume = { topicId: '9920201', regId: '5' };
  g.vm.continueRun();
  assert.deepEqual(g.navs, [['to', '/subpackageMember/signup/index?topicId=9920201']]);
});

test('A10:续玩条的次按钮叫「不再提示」(只清本机记录,服务端进度不动)', () => {
  const wxml = read('subpackageJourney/pages/xmas/city/index.wxml');
  assert.match(wxml, /bindtap="restart" aria-role="button" aria-label="不再提示"[^>]*>不再提示<\/view>/);
  assert.doesNotMatch(wxml, />重新开始</);
});

test('A16:本地没有的城先等远端清单;拉完还没有就回选城页,不停在空页', () => {
  const h = loadCity([], { request: (o) => o.fail() });
  h.vm.onLoad({ city: 'nowhere' });
  assert.deepEqual(h.navs, [['redirect', '/subpackageJourney/pages/xmas/index']]);
  assert.equal(h.vm.data.found, false);
});

// ---------- 票夹 ----------

test('A13:开场片没起来时 5 秒看门狗;起来后 12 秒;没起来时暂停键不出、点了也不清计时', () => {
  const P = path.join(ROOT, 'subpackageMember/signup/index.js');
  delete require.cache[P];
  let config = null;
  global.getApp = () => ({ globalData: {}, getImgUrl: (x) => x });
  global.Page = (c) => { config = c; };
  global.wx = { getStorageSync: () => '' };
  require(P);
  const timers = [];
  const realSet = global.setTimeout, realClear = global.clearTimeout;
  global.setTimeout = (fn, ms) => { timers.push(ms); return timers.length; };
  global.clearTimeout = () => {};
  try {
    const vm = { data: { skyReady: false, skyPaused: false }, _carolTicket: {}, setData(p) { Object.assign(this.data, p); } };
    config._skyWatch.call(vm);
    assert.equal(timers.pop(), 5000);
    config.toggleCarol.call(Object.assign(vm, { _skyWatch: config._skyWatch }), { type: 'tap' });
    assert.equal(vm.data.skyPaused, false, '没起来时点暂停无效');
    vm.data.skyReady = true;
    config._skyWatch.call(vm);
    assert.equal(timers.pop(), 12000);
  } finally { global.setTimeout = realSet; global.clearTimeout = realClear; }
  assert.ok(!/bindtap="toggleCarol"/.test(read('subpackageMember/signup/index.wxml')), '业主 12-17:没有暂停键');
});

test('A14:票夹开放闸按列表行的 serverNow 判,手机时间慢了也能开始', () => {
  const P = path.join(ROOT, 'subpackageMember/signup/index.js');
  delete require.cache[P];
  global.getApp = () => ({ globalData: {}, getImgUrl: (x) => x });
  global.Page = () => {};
  global.wx = { getStorageSync: () => '' };
  const realNow = Date.now;
  Date.now = () => Date.parse('2026-12-14T10:00:00+08:00');   // 手机时间慢了三天
  try {
    const { walletCard } = require(P);
    const card = walletCard({ kind: 'topic', wType: '城市定向', cmsTopic: { id: 9920001 }, usableState: 'USABLE', serverNow: Date.parse('2026-12-17T14:00:00+08:00') });
    assert.equal(card.wGate, false);
    delete require.cache[P];
    const again = require(P).walletCard({ kind: 'topic', wType: '城市定向', cmsTopic: { id: 9920001 }, usableState: 'USABLE', serverNow: Date.parse('2026-12-14T23:00:00+08:00') });
    assert.equal(again.wGate, true, '服务端还没到开放日照样置灰');
    assert.equal(again.wGateText, '还有 1 小时 0 分');
  } finally { Date.now = realNow; }
});

// ---------- A1 到达缺定位 ----------

test('A1:到达因 ARRIVE_LOCATION_MISSING 被拒 → 没开定位走 _locateThen、已开定位强制重取,之后接着到达;30 秒内不重复', () => {
  const lo = require('../../pages/play/utils/play-location-once.js');
  const calls = [];
  const page = Object.assign(lo.methods(), { data: { topicId: 9920001, gpsOk: false }, _loc: { latitude: 1 },
    _locateThen: (fn) => calls.push(['locate', fn]), _relocateForced: (fn) => calls.push(['relocate', fn]),
    onArriveTap: () => calls.push(['arrive']) });
  assert.equal(page._arriveRefix({ errorCode: 'ARRIVE_TOO_FAR' }), false, '别的拒绝照旧');
  assert.equal(page._arriveRefix({ reasonCode: 'ARRIVE_LOCATION_MISSING' }), true);
  assert.equal(calls[0][0], 'locate');
  assert.equal(page._loc, null);
  calls[0][1]();
  assert.deepEqual(calls[1], ['arrive'], '取到位置后接着到达');
  assert.equal(page._arriveRefix({ reasonCode: 'ARRIVE_LOCATION_MISSING' }), false, '30 秒内不重复,落回原提示');
  page._arriveFixAt = 0; page.data.gpsOk = true;
  assert.equal(page._arriveRefix({ errorCode: 'ARRIVE_LOCATION_INVALID' }), true);
  assert.equal(calls.at(-1)[0], 'relocate');
  assert.match(read('pages/play/index.js'), /if \(locOnce\.isStartRefusal\(r\)\) that\._startRefusal\(r\.msg, \(\) => that\.onArriveTap\(\)\); else if \(that\._arriveRefix\(r\)\) that\.setData\(\{ arrivalGuard: NO_GUARD, carolSheet: '' \}\);/);
  // 上海首站坐标已由数据去掉(业主决定),freeStart 不变
  assert.equal(require('../../utils/location/play-start.js').freeStart(9920001), true);
});
