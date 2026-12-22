'use strict';
// 1222 B:登录过期先静默续期;续不上才在原页弹登录窗。绝不代为重发,换了账号不留前一个账号填的内容。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSessionStore } = require('../../utils/session/session-store.js');
const { VERSIONS } = require('../../utils/compliance/usage-consent.js');
const { createUploadClient } = require('../../utils/transport/upload-client.js');

const root = path.resolve(__dirname, '../..');
const settle = async () => { for (let i = 0; i < 80; i++) await Promise.resolve(); };
const EXPIRED = { statusCode: 401, data: { code: 401 } };

function mount({ user = '7' } = {}) {
  let app; const requests = [], logins = [], dialogs = [], toasts = [], masks = [], relaunched = [], uploads = [];
  const storage = new Map([['cy_usage_choice_v1', Object.assign({}, VERSIONS)]]);
  const page = { route: 'pages/x', data: { text: '填好的内容' }, selectComponent: id => (
    id === '#cy-modal-host' ? { open: o => dialogs.push(o) }
      : id === '#cy-loading' ? { show: () => masks.push('show'), hide: () => masks.push('hide') } : null) };
  const wx = { getStorageSync: k => storage.get(k), setStorageSync: (k, v) => storage.set(k, v), removeStorageSync: k => storage.delete(k),
    request: r => { requests.push(r); return { abort() {} }; }, uploadFile: r => { uploads.push(r); return { abort() {} }; },
    login: r => logins.push(r), reLaunch: o => relaunched.push(o.url) };
  global.wx = wx; global.getCurrentPages = () => [page];
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), { App: a => { app = a; }, wx, console, setTimeout, clearTimeout,
    getCurrentPages: () => [page],
    require: f => f === './utils/toast.js' ? Object.assign(m => toasts.push(m), { hide() { toasts.length = 0; } }) : require(path.join(root, f)) });
  const session = createSessionStore({ target: app.globalData, wx }); app.getSession = () => session;
  app.globalData.siteBaseUrl = 'http://127.0.0.1:8129'; app.loadFeatureFlags = () => {};
  if (user) { session.setUserID(user); session.setAuthorization('OLD'); }
  const h = { app, wx, page, requests, logins, dialogs, toasts, masks, relaunched, uploads, events: [],
    sent: url => requests.filter(r => r.url.endsWith(url)),
    send(url, extra) {
      app.sendRequest(Object.assign({ url, method: 'POST', success: () => h.events.push(url + ' success'),
        fail: (b, s) => h.events.push(url + ' fail ' + s), complete: () => h.events.push(url + ' complete') }, extra));
      return requests.at(-1);
    },
    // 微信登录 → 换 token;id 为空 = 服务端不给会话
    async exchange(id) {
      logins.at(-1).success({ code: 'c' }); await settle();
      requests.filter(r => r.url.endsWith('/api/login/code')).at(-1).success({ statusCode: 200,
        data: id ? { token: 'NEW', data: { id, role: 'player', userType: 1 } } : {} });
      await settle();
    },
    async expire(...sent) { sent.forEach(r => { r.success(EXPIRED); r.complete(EXPIRED); }); await settle(); await h.exchange(''); },
    async answer(confirm) { dialogs.at(-1).success({ confirm, cancel: !confirm }); await settle(); } };
  return h;
}

test('静默续期成功:不弹窗,照旧用新 token 续上', async () => {
  const h = mount(); h.send('/api/im/send').success(EXPIRED); await settle(); await h.exchange('7');
  assert.equal(h.dialogs.length, 0); assert.equal(h.sent('/api/im/send').length, 2);
});

test('续期失败才弹;文案与按钮照稿;页面在会话清空前收到失败,按钮解锁、内容还在,登录后请求不重发', async () => {
  for (const url of ['/api/registration/pay', '/api/registration/create', '/api/im/send', '/api/club/post/create']) for (const confirm of [true, false]) {
    const h = mount();
    // 很多页面同时核对会员号和 token,对不上就不解锁按钮
    let busy = true; const mine = () => h.app.getUserID() === '7' && h.app.getAuthorization() === 'OLD';
    await h.expire(h.send(url, { fail() { if (mine()) { h.events.push('fail'); h.app.tips('登录已过期，请重新进入'); } }, complete() { if (mine()) busy = false; } }));
    assert.equal(busy, false); assert.deepEqual(h.events, ['fail']); assert.deepEqual(h.toasts, [], '不叠提示');
    assert.equal(h.dialogs.length, 1);
    const d = h.dialogs[0];
    assert.deepEqual([d.title, d.content, d.confirmText, d.cancelText], ['登录后继续', '登录已过期，填写的内容还在', '微信登录', '暂不登录']);
    await h.answer(confirm); if (confirm) await h.exchange('7');
    assert.equal(!!h.app.getUserID(), confirm);
    assert.equal(h.sent(url).length, 1, url + ' 绝不代为重发'); assert.deepEqual(h.events, ['fail']);
    assert.deepEqual(h.relaunched, []); assert.equal(h.page.data.text, '填好的内容');
  }
});

test('过期后点报名/支付:弹窗写明已过期,登录后不自动往下走,再点一次才执行', async () => {
  const h = mount(); await h.expire(h.send('/api/topic/list')); // 只有读请求过期,没弹过
  let paid = 0; const pay = () => { if (h.app.ensureLoginFor('checkout', pay)) paid++; };
  pay(); assert.equal(h.dialogs[0].content, '登录已过期，填写的内容还在');
  await h.answer(true); await h.exchange('7'); assert.equal(paid, 0);
  pay(); assert.equal(paid, 1); assert.equal(h.dialogs.length, 1);
});

test('页面在失败回调里又走一遍支付入口(活动报名补报价):登录后也不自动下单', async () => {
  const h = mount(); let created = 0;
  const pay = () => { if (h.app.ensureLoginFor('checkout', pay)) created++; };
  await h.expire(h.send('/api/registration/quote', { fail: pay }));
  assert.equal(h.dialogs.length, 1); await h.answer(true); await h.exchange('7'); assert.equal(created, 0);
});

test('只看内容的 requireLogin 过期后照常返回 true;换了账号返回 false', async () => {
  for (const id of ['7', '8']) {
    const h = mount(); await h.expire(h.send('/api/topic/list'));
    const asked = h.app.requireLogin({ reason: '登录后查看战报' });
    await h.answer(true); await h.exchange(id);
    assert.equal(await asked, id === '7');
  }
});

test('暂不登录:留在原页当游客,失败回调一次,不循环弹窗', async () => {
  const h = mount(); const r = h.send('/api/comment/add'); const slow = h.send('/api/club/join');
  await h.expire(r); await h.answer(false);
  assert.deepEqual(h.events, ['/api/comment/add fail 401', '/api/comment/add complete']);
  assert.ok(!h.app.getUserID()); assert.deepEqual(h.relaunched, []);
  slow.success(EXPIRED); await settle();
  assert.equal(h.dialogs.length, 1, '过期前发出的旧请求迟到失败,不再弹第二次');
  h.send('/api/topic/list').success(EXPIRED); await settle();
  assert.equal(h.dialogs.length, 1, '游客读请求不弹');
});

test('暂不登录后本人再点一次:再问一次;登录后仍不代为重发', async () => {
  const h = mount(); await h.expire(h.send('/api/im/send')); await h.answer(false);
  h.send('/api/im/send').success(EXPIRED); await settle();
  assert.equal(h.dialogs.length, 2);
  await h.answer(true); await h.exchange('7');
  assert.equal(h.sent('/api/im/send').length, 2, '两次都是本人点的');
});

test('同时失败的多条只弹一个;读请求先失败也不吞掉写请求的窗', async () => {
  const h = mount();
  await h.expire(h.send('/api/im/messages'), h.send('/api/im/send'), h.send('/api/comment/add'));
  assert.equal(h.dialogs.length, 1);
  await h.answer(true); await h.exchange('7');
  assert.equal(h.events.filter(e => e.endsWith('fail 401')).length, 3);
  assert.equal(h.events.filter(e => e.endsWith('complete')).length, 3);
});

test('只有读请求过期:不弹窗,行为照旧', async () => {
  const h = mount(); await h.expire(h.send('/api/topic/list'));
  assert.equal(h.dialogs.length, 0); assert.deepEqual(h.events, ['/api/topic/list fail 401', '/api/topic/list complete']);
});

test('换成另一个账号登录:关掉原页面,不重发,也不恢复原动作', async () => {
  const h = mount(); await h.expire(h.send('/api/im/send')); await h.answer(true); await h.exchange('8');
  assert.deepEqual(h.relaunched, ['/pages/index/index']); assert.equal(h.sent('/api/im/send').length, 1);

  const later = mount(); await later.expire(later.send('/api/topic/list'));
  let resumed = 0; later.app.ensureLoginFor('post', () => { resumed++; });
  await later.answer(true); await later.exchange('8');
  assert.equal(resumed, 0); assert.deepEqual(later.relaunched, ['/pages/index/index']);
});

test('静默续期换回另一个账号:同样关掉原页面,请求停止', async () => {
  const h = mount(); h.send('/api/im/send').success(EXPIRED); await settle(); await h.exchange('8');
  assert.equal(h.sent('/api/im/send').length, 1); assert.deepEqual(h.relaunched, ['/pages/index/index']);
});

test('一直没登录的游客照旧:原文案,登录后续上一次;登录不算换账号', async () => {
  const h = mount({ user: '' }); h.send('/api/club/join').success(EXPIRED); await settle();
  assert.notEqual(h.dialogs[0].content, '登录已过期，填写的内容还在');
  await h.answer(true); await h.exchange('8');
  assert.equal(h.sent('/api/club/join').length, 2); assert.deepEqual(h.relaunched, []);
});

test('页面自己的「提交中」遮罩先收掉,不挡登录窗', async () => {
  const h = mount(); const loading = require('../../utils/loading.js');
  loading.show('提交中'); const r = h.send('/api/registration/create'); await h.expire(r);
  assert.equal(h.masks.at(-1), 'hide'); assert.equal(loading.hide(), false, '页面之后的 hide 是空操作');
});

test('等续期时已离页(abort):不回调、不弹窗', async () => {
  const h = mount(); const control = h.app.sendRequest({ url: '/api/im/send', method: 'POST', fail: () => h.events.push('fail') });
  h.requests.at(-1).success(EXPIRED); await settle(); control.abort(); await h.exchange('');
  assert.deepEqual(h.events, []); assert.equal(h.dialogs.length, 0);
});

test('上传:续期失败照旧报失败一次,弹同一个窗;登录后不代为重传', async () => {
  const h = mount(); const done = [];
  h.app.getUploadClient().uploadAll(['a.jpg', 'b.jpg'], { onDone: r => done.push([r, h.app.getUserID()]) });
  h.app.getUploadClient().uploadOne('c.m4a', { path: '/x', onDone: r => done.push([r, h.app.getUserID()]) });
  h.uploads.forEach(u => u.success({ statusCode: 401, data: '{"code":401}' })); await settle(); await h.exchange('');
  assert.equal(h.dialogs.length, 1);
  assert.deepEqual(done.map(([r, who]) => [r.ok, who]), [[false, '7'], [false, '7']]);
  await h.answer(true); await h.exchange('7');
  assert.equal(h.uploads.length, 3); assert.equal(done.length, 2);
});

test('上传:等续期时已取消的,不回调也不弹窗', async () => {
  let back, expire; const done = [], sent = [], prompts = [];
  const client = createUploadClient({ wxUploadFile: o => { sent.push(o); }, getBaseUrl: () => 'x', getUserID: () => '7', getAuthorization: () => 'T',
    onExpiring: fn => { expire = fn; }, reLogin: cb => { back = cb; }, promptExpired: o => prompts.push(o) });
  for (const start of [o => client.uploadOne('a.jpg', o), o => client.uploadAll(['a.jpg'], o)]) {
    const control = start({ onDone: r => done.push(r) });
    sent.at(-1).success({ statusCode: 401, data: '{}' });
    control.abort(); expire(); back(false);
    assert.deepEqual(done, []); assert.deepEqual(prompts, []);
  }
});
