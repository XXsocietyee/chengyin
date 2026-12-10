'use strict'
const __zhView = require('../helpers/i18n-zh-view.js') // 2026-12-09 中英双语:按中文词典还原模板再断言;
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { load, post } = require('../helpers/community-square-vm');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const tick = () => new Promise((resolve) => setImmediate(resolve));

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function unguardedDecode(rel) {
  const hits = [];
  for (const file of walk(path.join(root, rel), [])) {
    if (!/\.(js|wxml|json)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const re = /decodeURIComponent\s*\(/g;
    let match;
    while ((match = re.exec(text))) {
      const before = text.slice(Math.max(0, match.index - 600), match.index);
      const tryAt = before.lastIndexOf('try');
      const catchAt = Math.max(before.lastIndexOf('catch'), before.lastIndexOf('finally'));
      if (tryAt < 0 || catchAt > tryAt) hits.push(path.relative(root, file) + ':' + match.index);
    }
  }
  return hits;
}

function mount(rel) {
  const file = path.join(root, rel);
  let definition;
  const requests = [];
  const tips = [];
  const modals = [];
  const payments = [];
  const app = {
    globalData: { user_id: 9 },
    getUserID: () => 9,
    getAuthorization: () => 'token',
    getToken: () => 'token',
    isDevEnv: () => false,
    canUseCommunity: () => true,
    getPageSize: () => 10,
    getAvatar: () => '',
    getNickname: () => '',
    tips: (message) => tips.push(message),
    goBack() {},
    recordConsent: () => Promise.resolve(),
    getRequestErrorMessage: (res, fallback) => (res && (res.msg || res.message)) || fallback,
    sendRequest(options) { requests.push(options); return { abort() {} }; },
  };
  const wx = {
    getStorageSync: () => '',
    setStorageSync() {},
    removeStorageSync() {},
    getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }),
    getSystemInfoSync: () => ({ statusBarHeight: 20 }),
    navigateTo() {},
    navigateBack() {},
    showToast() {},
    showModal() {},
    showLoading() {},
    hideLoading() {},
    requestPayment(options) { payments.push(options); },
  };
  const req = createRequire(file);
  vm.runInNewContext(read(rel), {
    Page: (value) => { definition = value; },
    Component: (value) => { definition = value; },
    getApp: () => app,
    wx,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    require: (id) => {
      if (id.endsWith('/utils/modal.js') || id.endsWith('/modal.js')) return { show: (options) => modals.push(options) };
      return req(id);
    },
  });
  const data = JSON.parse(JSON.stringify(definition.data || {}));
  const page = Object.assign({}, definition.methods || definition, {
    data,
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.replace(/\[(\d+)\]/g, '.$1').split('.');
        let node = this.data;
        while (parts.length > 1) {
          const part = parts.shift();
          const next = parts[0];
          if (node[part] == null) node[part] = /^\d+$/.test(next) ? [] : {};
          node = node[part];
        }
        node[parts[0]] = value;
      }
    },
    triggerEvent() {},
    selectComponent: () => null,
  });
  return { page, requests, tips, modals, payments, definition, app };
}

test('own comment appends one row and returning does not reload the post or comments', async () => {
  const h = load('detail');
  await h.ready(post(77, 1, { commentCount: 2 }), []);
  const gets = () => h.requests.filter((item) => item.method === 'GET' && item.url.endsWith('/comments')).length;
  const beforeGets = gets();
  h.page.setData({ commentContent: '刚写的一条', canComment: true });
  h.page.addComment();
  const command = h.asked('/api/v1/community/posts/77/comments').at(-1);
  command.success({ code: 200, data: { approvalState: 'VISIBLE', lifecycle: 'PUBLISHED', post: {} } });
  command.complete();
  await tick();
  assert.equal(h.page.data.list.length, 1);
  assert.equal(h.page.data.list[0].contents, '刚写的一条');
  assert.equal(h.page.data.list[0].pendingLocal, true);
  assert.equal(h.page.data.info.commentCount, 2);
  assert.equal(gets(), beforeGets);
  assert.equal(h.app.globalData.squareListDirtyVersion, undefined);
  assert.equal(h.app.globalData.squareListDirty, undefined);
  const count = h.requests.length;
  h.page.onShow();
  assert.equal(h.requests.length, count);
});

test('own like is local and returning does not reload the feed', async () => {
  const h = load('detail');
  await h.ready();
  h.page.lickClick({ currentTarget: { dataset: { type: 1 } } });
  const action = h.requests.filter((item) => item.url === '/api/v1/community/posts/77/actions').at(-1);
  assert.ok(action);
  action.success({ code: 200, data: post(77, 1, { viewerLiked: 1, likeCount: 4 }) });
  action.complete();
  await tick();
  assert.equal(h.page.data.info.isLiked, 1);
  assert.equal(h.app.globalData.squareListDirtyVersion, undefined);
  assert.equal(h.app.globalData.squareListDirty, undefined);
  const count = h.requests.length;
  h.page.onShow();
  assert.equal(h.requests.length, count);
});

test('refreshing comments that are already on screen keeps an inline error', async () => {
  const h = load('detail');
  await h.ready();
  h.page.getList(1, true);
  const refresh = h.asked('/api/v1/community/posts/77/comments').at(-1);
  refresh.fail({ errMsg: 'timeout' });
  await tick();
  assert.match(h.page.data.commentRefreshError, /网络/);
  assert.equal(h.page.data.commentsState, 'ready');
  assert.match(__zhView('pages/square/detail/index.wxml'), /commentRefreshError/);
});

test('leaving the detail, template and activity list clears pending timers', () => {
  const detail = load('detail');
  detail.page._reportLeaveTimer = 41;
  detail.page._likeBurstTimer = 42;
  detail.page.onHide();
  assert.equal(detail.page._reportLeaveTimer, null);
  assert.equal(detail.page._likeBurstTimer, null);

  const template = mount('pages/template/index.js');
  template.page._scrollStopTimer = 7;
  const previousGetApp = global.getApp;
  const previousWx = global.wx;
  global.getApp = () => template.app;
  global.wx = { setNavigationBarColor() {}, setBackgroundColor() {} };
  try { template.page.onHide(); }
  finally {
    if (previousGetApp) global.getApp = previousGetApp; else delete global.getApp;
    if (previousWx) global.wx = previousWx; else delete global.wx;
  }
  assert.equal(template.page._scrollStopTimer, null);

  const list = mount('pages/activity/list/index.js');
  list.page._searchTimer = 8;
  list.page.onHide();
  assert.equal(list.page._searchTimer, null);
  assert.equal(list.page._hidden, true);
});

test('decodeURIComponent in the activity, square and template pages stays inside try', () => {
  assert.deepEqual(unguardedDecode('pages/activity'), []);
  assert.deepEqual(unguardedDecode('pages/square'), []);
  assert.deepEqual(unguardedDecode('pages/template'), []);
});

test('profile load failure stays on the signup page and keeps a chosen participant', () => {
  const h = mount('pages/activity/baoming/baoming.js');
  h.page.setData({
    pageState: 'ready',
    selectedAddress: { id: 7, fullName: '林一', mobilePhone: '13800138000' },
    userInfo: { realName: '林一', phone: '13800138000', email: '', point: 0 },
  });
  h.page.getUserInfo();
  h.requests.at(-1).fail();
  assert.match(h.page.data.profileError, /个人资料没加载出来/);
  assert.equal(h.page.data.userInfo.realName, '林一');
  assert.match(read('pages/activity/baoming/baoming.wxml'), /profileError/);
  assert.match(read('pages/activity/baoming/baoming.js'), /支付结果未确认，请到订单查看，勿重复支付/);
  assert.match(read('pages/activity/baoming/baoming.js'), /支付结果待确认/);
});

// bd5eb62f(晚于本用例 8b8012f4 五分钟):收银台已拉起后的非取消失败不再直接判失败、也不允许原地重付,
// 而是先回读原订单;回读不是「已付」一律停在「支付结果待确认」(禁止重建订单),由 modal 指去订单。
function readyCheckout(h) {
  h.page.setData({
    pageState: 'ready',
    activityId: 100,
    selectedTicket: { id: 1, price: 50 },
    selectedAddress: { id: 1, fullName: '林一', mobilePhone: '13800138000' },
    userInfo: { realName: '林一', phone: '13800138000', email: '', point: 0 },
    hostShareChecked: true,
    hostShareConsentReady: true,
    totalAmount: 50,
    paymentReady: true,
    merchantClosed: false,
    quoteRefusal: '',
  });
  h.page._hostShareConsentReady = true;
  h.page._quoteSign = 'qs_ok';
  h.page._signupSubscriptionRequested = true;
  h.page._initWorkflow();
}

function withPaymentWx(fn) {
  const previousWx = global.wx;
  global.wx = {
    showLoading() {},
    hideLoading() {},
    showToast() {},
    getStorageSync() { return ''; },
    setStorageSync() {},
    removeStorageSync() {},
  };
  try { return fn(); } finally {
    if (previousWx) global.wx = previousWx;
    else delete global.wx;
  }
}

test('a launched payment failure tells the player to check the order and hides WeChat errMsg', () => {
  const h = mount('pages/activity/baoming/baoming.js');
  const raw = 'requestPayment:fail system error trace_id=internal-123';
  const payParams = {
    timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's',
  };
  withPaymentWx(() => {
    try {
      readyCheckout(h);
      h.page.handlePayment();
      const create = h.requests.find((item) => item.url === '/api/registration/create');
      assert.ok(create, '应先建单再拉起支付');
      create.success({
        code: '200',
        data: { registrationId: 1001, payableAmount: 50, payParams },
      });
      assert.equal(h.payments.length, 1);
      h.payments[0].fail({ errMsg: raw });

      // 先回读原订单:同一块面板停在「确认支付结果」,不报失败、不说未扣款
      const sheet = h.page.data.resultSheet;
      assert.equal(sheet.kind, 'loading');
      assert.equal(sheet.title, '确认支付结果');
      const verify = h.requests.filter((item) => item.url === '/api/registration/info').at(-1);
      assert.ok(verify, '收银台拉起后的失败必须回读原订单');
      assert.equal(verify.data.id, 1001);
      verify.success({ code: 200, data: { paymentStatus: 3, registrationStatus: 1 } });

      // 回读不是「已付」:收面板,modal 指去订单,不展示微信 errMsg、不声称未扣款
      assert.equal(h.page.data.resultSheet.show, false);
      const notice = h.modals.at(-1);
      assert.ok(notice, '结果待确认必须有说明');
      assert.equal(notice.title, '支付结果待确认');
      assert.match(notice.content, /请勿重复支付/);
      assert.match(notice.content, /订单/);
      const shown = [h.page.data.resultSheet.title, h.page.data.resultSheet.sub, h.page.data.resultSheet.why,
        h.page.data.submitError, notice.title, notice.content].join('\n');
      assert.equal(shown.includes(raw), false);
      assert.doesNotMatch(shown, /requestPayment:fail/);
      assert.doesNotMatch(`${notice.content}\n${h.page.data.submitError}`, /未扣款/);

      // 待确认期间再点报名:不重建订单、不再拉收银台,重新说明一遍
      const creates = h.requests.filter((item) => item.url === '/api/registration/create').length;
      h.page.handlePayment();
      assert.equal(h.requests.filter((item) => item.url === '/api/registration/create').length, creates);
      assert.equal(h.payments.length, 1);
      assert.match(h.modals.at(-1).content, /请勿重复支付/);
    } finally {
      if (h.page._workflow) h.page._workflow.destroy();
    }
  });
});

test('payment cancel closes the sheet; missing pay params never open the cashier and say not charged', () => {
  const h = mount('pages/activity/baoming/baoming.js');
  const payParams = {
    timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's',
  };
  withPaymentWx(() => {
    try {
      readyCheckout(h);
      h.page.handlePayment();
      h.requests.filter((item) => item.url === '/api/registration/create').at(-1).success({
        code: '200',
        data: { registrationId: 1002, payableAmount: 50, payParams },
      });
      h.payments.at(-1).fail({ errMsg: 'requestPayment:fail cancel' });
      assert.equal(h.tips.at(-1), '您已取消支付');
      assert.equal(h.page.data.resultSheet.show, false);

      h.page.handlePayment();
      const beforePanel = h.payments.length;
      h.requests.filter((item) => item.url === '/api/registration/create').at(-1).success({
        code: '200',
        data: { registrationId: 1003, payableAmount: 0, payParams: { timeStamp: '' } },
      });
      assert.equal(h.payments.length, beforePanel, '缺支付参数时不得拉起收银台');
      assert.equal(h.page.data.resultSheet.sub, '未扣款，可重试');
      assert.equal(h.page.data.resultSheet.why, '支付发起失败，请重试');
    } finally {
      if (h.page._workflow) h.page._workflow.destroy();
    }
  });
});

test('a refused broadcast recovery stays on the card', () => {
  const h = mount('pages/activity/official-mine/index.js');
  h.page.data.broadcasts = [{ id: '9007199254740993', _canRecover: true }];
  h.page.recoverBroadcast({ currentTarget: { dataset: { index: 0 } } });
  h.modals[0].success({ confirm: true });
  h.requests[0].success({ code: 409, msg: '不会重发' });
  assert.equal(h.page.data.recoverError, '不会重发');
  assert.equal(h.page.data.recoverErrorIndex, 0);
  assert.ok(h.tips.includes('不会重发'));
  assert.match(h.requests[1].url, /\/stats$/);
  assert.match(read('pages/activity/official-mine/index.wxml'), /recoverError/);
});

test('one failed activity source keeps the rows that did load', () => {
  const h = mount('pages/square/components/cy/post-compose/index.js');
  h.page.loadActivityOptions();
  const joined = h.requests.find((item) => item.url === '/api/registration/list');
  const hosted = h.requests.find((item) => item.url === '/api/activity/list');
  joined.success({ code: 200, data: { rows: [{ ownerType: 2, cmsActivity: { id: 8, name: '夜跑' } }] } });
  hosted.fail();
  assert.equal(h.page.data.activityError, true);
  assert.equal(h.page.data.activityList.length, 1);
  assert.equal(h.page.data.activityList[0].name, '夜跑');
  assert.match(__zhView('pages/square/components/cy/post-compose/index.wxml'), /有一部分活动没加载出来/);
});
