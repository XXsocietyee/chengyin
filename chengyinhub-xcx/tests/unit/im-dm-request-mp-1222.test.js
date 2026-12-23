'use strict';
// 12-19 业主 #46/#47 小程序侧:消息请求(接受/拒绝/等待)、发送拒绝错误码、慢速模式、撤回/编辑标记。
// 合同:docs/contracts/im-dm-gate-group-extras-20261219.md。旧服务端(没有新字段)必须和今天一模一样。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const dm = require('../../subpackageB/shared/utils/im-dm-request.js');

const CHAT = path.resolve(__dirname, '../../subpackageB/pages/im/chat/index.js');
const LIST = path.resolve(__dirname, '../../subpackageB/pages/im/list/index.js');
const CHAT_WXML = fs.readFileSync(path.resolve(__dirname, '../../subpackageB/pages/im/chat/index.wxml'), 'utf8');
const LIST_WXML = fs.readFileSync(path.resolve(__dirname, '../../subpackageB/pages/im/list/index.wxml'), 'utf8');

function mountChat(options) {
  let def;
  const requests = [], tips = [], navs = [];
  const store = new Map();
  let uid = 1;
  const app = { globalData: { authorization: 'session-a' }, sendRequest: r => requests.push(r), tips: t => tips.push(t),
    getUserID: () => uid, getAvatar: () => '', getRequestErrorMessage: (_r, f) => f };
  const wx = {
    getStorageSync: k => store.has(k) ? store.get(k) : '', setStorageSync: (k, v) => store.set(k, v),
    removeStorageSync: k => store.delete(k), getWindowInfo: () => ({ windowWidth: 375, screenHeight: 800, safeArea: { bottom: 800 } }),
    navigateBack: o => navs.push(['back', o]), redirectTo: o => navs.push(['redirect', o]),
  };
  global.wx = wx; // im-send-recovery 是共享模块,读的是宿主全局 wx
  vm.runInNewContext(fs.readFileSync(CHAT, 'utf8'), { Page: p => { def = p; }, getApp: () => app, wx, require: createRequire(CHAT),
    console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, Date, JSON, Math, Number, String, Object, Array, Set, Map });
  const page = Object.assign({}, def);
  page.data = JSON.parse(JSON.stringify(def.data));
  page.setData = function (patch) {
    for (const k of Object.keys(patch)) {
      const m = /^msgs\[(\d+)\]$/.exec(k);
      if (m) { this.data.msgs[Number(m[1])] = patch[k]; continue; }
      this.data[k] = patch[k];
    }
  };
  page.selectComponent = () => null;
  page.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }) });
  page.scrollBottom = () => {};
  page.markRead = () => {};
  page.onLoad(Object.assign({ conversationId: '100', type: '1', name: '小城' }, options || {}));
  return { page, requests, tips, navs, app, switchAccount() { uid = 2; app.globalData.authorization = 'session-b'; } };
}
const last = (h, url) => h.requests.filter(r => r.url === url).at(-1);
function loaded(h, data) {
  last(h, '/api/im/messages').success({ code: 200, data: Object.assign({ list: [], hasMore: false, blocked: false, blockedByMe: false }, data) });
}
const OLD_SERVER = { list: [{ id: 5, senderId: 2, msgType: 1, content: '你好', createTime: '2026-12-22 10:00:00' }] };
const REQUEST_PERMISSION = { code: 200, data: { targetMemberId: 2, mode: 'REQUEST', canSend: true, errorCode: null, reasons: [],
  requestLimits: { textOnly: true, linksAllowed: false, maxLength: 500, remainingInWindow: 7, windowHours: 24 }, request: null } };

// ---------- 纯函数 ----------
test('dmState: none / incoming (pending + declined) / waiting; anything else is today\'s chat', () => {
  assert.equal(dm.dmState(null), 'none');
  assert.equal(dm.dmState(undefined), 'none');
  assert.equal(dm.dmState({ role: 'RECIPIENT', status: 'PENDING' }), 'incoming');
  assert.equal(dm.dmState({ role: 'RECIPIENT', status: 'DECLINED' }), 'incoming');
  assert.equal(dm.dmState({ role: 'REQUESTER', status: 'PENDING' }), 'waiting');
  assert.equal(dm.dmState({ role: 'RECIPIENT', status: 'ACCEPTED' }), 'none');
  assert.equal(dm.dmState({ role: 'OTHER', status: 'PENDING' }), 'none');
  assert.equal(dm.dmState([]), 'none');
});
test('list grouping takes only RECIPIENT + PENDING', () => {
  assert.equal(dm.isIncomingRequest({ dmRequest: { role: 'RECIPIENT', status: 'PENDING' } }), true);
  assert.equal(dm.isIncomingRequest({ dmRequest: { role: 'RECIPIENT', status: 'DECLINED' } }), false);
  assert.equal(dm.isIncomingRequest({ dmRequest: { role: 'REQUESTER', status: 'PENDING' } }), false);
  assert.equal(dm.isIncomingRequest({}), false);
});
test('requestLimits only for REQUEST + canSend, using the server maximum', () => {
  assert.deepEqual(dm.requestLimits(REQUEST_PERMISSION.data), { maxLength: 500, hint: '仅文字 · 不含链接 · 500 字内' });
  assert.equal(dm.requestLimits({ mode: 'FREE', canSend: true }), null);
  assert.equal(dm.requestLimits({ mode: 'REQUEST', canSend: false, errorCode: 'IM_DM_REQUEST_RATE_LIMITED' }), null);
  assert.equal(dm.requestLimits(null), null);
});
test('sendRefusal only for IM_* error codes; slow mode carries capped seconds', () => {
  assert.equal(dm.sendRefusal({ code: 500, msg: '操作失败，请稍后重试' }), null);
  assert.equal(dm.sendRefusal({ code: 500, msg: '对方暂不可联系' }), null);
  assert.deepEqual(dm.sendRefusal({ code: 429, msg: '慢速模式', errorCode: 'IM_SLOW_MODE', data: { retryAfterSeconds: 12.2 } }),
    { errorCode: 'IM_SLOW_MODE', msg: '慢速模式', retryAfter: 13 });
  assert.equal(dm.sendRefusal({ code: 429, errorCode: 'IM_SLOW_MODE', data: { retryAfterSeconds: 99999 } }).retryAfter, 3600);
  assert.equal(dm.sendRefusal({ code: 409, errorCode: 'IM_DM_REQUEST_NOT_ACCEPTED' }).msg, '发送失败');
});
test('recall and edit marks', () => {
  assert.equal(dm.recallText({ status: 1, extraJson: '{"recalled":true,"recalledBy":"SENDER"}' }), '消息已撤回');
  assert.equal(dm.recallText({ status: 1, extraJson: '{"recalled":true,"recalledBy":"ADMIN"}' }), '管理员撤回了一条消息');
  assert.equal(dm.recallText({ status: 1, msgType: 2, extraJson: 'not json' }), '消息已撤回');
  assert.equal(dm.recallText({ status: 0 }), '');
  assert.equal(dm.recallText({ msgType: 1 }), '');
  assert.equal(dm.isEdited({ msgType: 1, extraJson: '{"edited":true,"editCount":1}' }), true);
  assert.equal(dm.isEdited({ msgType: 3, extraJson: '{"edited":true}' }), false);
});

// ---------- 聊天页 ----------
test('old server without dmRequest: same input bar as today and no permission call', () => {
  const h = mountChat();
  loaded(h, OLD_SERVER);
  assert.equal(h.page.data.dmState, 'none');
  assert.equal(h.page.data.requestHint, '');
  assert.equal(h.page._canSend(), true);
  assert.equal(h.requests.some(r => r.url === '/api/im/dm/permission'), false);
  const empty = mountChat();
  last(empty, '/api/im/messages').success({ code: 200, data: { list: [], hasMore: false, blocked: false } });
  assert.equal(empty.requests.some(r => r.url === '/api/im/dm/permission'), false, 'old server: no pre-check even on an empty chat');
  assert.equal(empty.page._canSend(), true);
});
test('switch off (dmRequest null on an existing chat): unchanged, no pre-check', () => {
  const h = mountChat();
  loaded(h, Object.assign({ dmRequest: null }, OLD_SERVER));
  assert.equal(h.page.data.dmState, 'none');
  assert.equal(h.requests.some(r => r.url === '/api/im/dm/permission'), false);
});
test('no request, first message to a stranger: text only, 500 limit, plus button hidden', () => {
  const h = mountChat({ peer: '2' });
  loaded(h, { dmRequest: null });
  const permission = last(h, '/api/im/dm/permission');
  assert.equal(permission.data.target_member_id, 2);
  permission.success(REQUEST_PERMISSION);
  assert.equal(h.page.data.requestHint, '仅文字 · 不含链接 · 500 字内');
  assert.equal(h.page.data.requestMax, 500);
  h.page.onPlus();
  assert.equal(h.page.data.plusSheetShow, false);
  assert.match(CHAT_WXML, /class="plus" style="\{\{requestHint \|\| dmState !== 'none' \? 'display: none;' : ''\}\}"/);
  assert.match(CHAT_WXML, /maxlength="\{\{requestMax \|\| 140\}\}"/);
  assert.match(CHAT_WXML, /sendNotice \|\| requestHint\}\}<\/view>/, 'the limits are written above the composer');
});
test('free mode or failed pre-check keeps today\'s composer', () => {
  for (const answer of [r => r.success({ code: 200, data: { mode: 'FREE', canSend: true, reasons: ['MUTUAL_FOLLOW'] } }),
    r => r.fail({}), r => r.successStatusAbnormal({}, 404), r => r.success({ code: 500, msg: 'x' })]) {
    const h = mountChat({ peer: '2' });
    loaded(h, { dmRequest: null });
    answer(last(h, '/api/im/dm/permission'));
    assert.equal(h.page.data.requestHint, '');
    assert.equal(h.page._canSend(), true);
    assert.deepEqual(h.tips, []);
  }
});
test('without a peer id the pre-check finds the counterparty from the own conversation list', () => {
  const h = mountChat();
  loaded(h, { dmRequest: null });
  last(h, '/api/im/conversations').success({ code: 200, data: [{ conversationId: 100, type: 1, counterparty: { id: 2 } }] });
  assert.equal(last(h, '/api/im/dm/permission').data.target_member_id, 2);
});
test('sender: after the first message the input becomes 等待对方接受', () => {
  const h = mountChat({ peer: '2' });
  loaded(h, { dmRequest: null });
  last(h, '/api/im/dm/permission').success(REQUEST_PERMISSION);
  h.page.onInput({ detail: { value: '周末一起骑车吗' } });
  h.page.onSend();
  last(h, '/api/im/send').success({ code: 200, data: { id: 9, senderId: 1, msgType: 1, content: '周末一起骑车吗', createTime: '2026-12-22 10:00:00' } });
  assert.equal(h.page.data.dmState, 'waiting');
  assert.equal(h.page._dmBlocksSend(), true);
  assert.match(CHAT_WXML, /dmState === 'waiting'\}\}" class="input-notice">等待对方接受</);
  assert.match(CHAT_WXML, /wx:if="\{\{dmState === 'none'\}\}" class="inp-wrap"/);
});
test('waiting from the server; a declined request still looks like waiting to the sender', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { requestId: 1, conversationId: 100, role: 'REQUESTER', status: 'PENDING' }, list: [{ id: 9, senderId: 1, msgType: 1, content: 'hi' }] });
  assert.equal(h.page.data.dmState, 'waiting');
  assert.equal(h.requests.some(r => r.url === '/api/im/dm/permission'), false);
  assert.equal(/DECLINED|已拒绝|拒绝了/.test(fs.readFileSync(CHAT, 'utf8').replace(/\/\/.*$/gm, '').replace(/IM_DM_REQUEST_\w+/g, '')
    .split('_decideDmRequest')[0]), false, 'no requester-side declined wording');
});
test('accepted on the other side: the next poll gives the normal input back', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { role: 'REQUESTER', status: 'PENDING' }, list: [{ id: 9, senderId: 1, msgType: 1, content: 'hi', createTime: '2026-12-22 10:00:00' }] });
  h.page._hidden = false;
  h.page.pollNew();
  last(h, '/api/im/messages').success({ code: 200, data: { list: [], hasMore: false, dmRequest: null } });
  assert.equal(h.page.data.dmState, 'none');
  assert.equal(h.page._canSend(), true);
});
test('recipient: accept/decline bar; accept opens the normal input at once', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { role: 'RECIPIENT', status: 'PENDING' }, list: [{ id: 9, senderId: 2, msgType: 1, content: '你好' }] });
  assert.equal(h.page.data.dmState, 'incoming');
  assert.equal(h.page._dmBlocksSend(), true);
  h.page.onInput({ detail: { value: '先回一句' } });
  h.page.onSend();
  assert.equal(h.requests.some(r => r.url === '/api/im/send'), false, 'no reply before accepting');
  assert.match(CHAT_WXML, /bind:tap="onDmDecline">拒绝<\/cy-btn>/);
  assert.match(CHAT_WXML, /bind:tap="onDmAccept">接受<\/cy-btn>/);
  assert.match(CHAT_WXML, /bindtap="onMore"/, 'block and report stay in 更多');
  h.page.onDmAccept();
  h.page.onDmAccept();
  const accepts = h.requests.filter(r => r.url === '/api/im/dm/request/accept');
  assert.equal(accepts.length, 1, 'double tap sends once');
  assert.equal(accepts[0].data.conversation_id, 100);
  assert.equal(h.page.data.dmBusy, 'accept');
  accepts[0].success({ code: 200, msg: '操作成功' });
  assert.equal(h.page.data.dmState, 'none');
  assert.equal(h.page.data.dmBusy, '');
  assert.equal(h.page._dmBlocksSend(), false);
  assert.equal(h.page._canSend(), true);
  assert.equal(h.page.data.text, '先回一句', 'text typed before accepting is still there');
});
test('recipient: decline goes back to the list', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { role: 'RECIPIENT', status: 'PENDING' }, list: [{ id: 9, senderId: 2, msgType: 1, content: '你好' }] });
  h.page.onDmDecline();
  last(h, '/api/im/dm/request/decline').success({ code: 200 });
  assert.equal(h.navs[0][0], 'back');
  assert.equal(h.page._deleted, true);
});
test('recipient who declined earlier and reopens still sees accept/decline', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { role: 'RECIPIENT', status: 'DECLINED' }, list: [{ id: 9, senderId: 2, msgType: 1, content: '你好' }] });
  assert.equal(h.page.data.dmState, 'incoming');
});
test('accept/decline refused: server text shown, button released, NOT_FOUND re-reads', () => {
  const h = mountChat();
  loaded(h, { dmRequest: { role: 'RECIPIENT', status: 'PENDING' }, list: [{ id: 9, senderId: 2 }] });
  const reads = h.requests.filter(r => r.url === '/api/im/messages').length;
  h.page.onDmDecline();
  last(h, '/api/im/dm/request/decline').success({ code: 409, msg: '已接受的会话不能拒绝', errorCode: 'IM_DM_REQUEST_FORBIDDEN' });
  assert.deepEqual(h.tips, ['已接受的会话不能拒绝']);
  assert.equal(h.page.data.dmBusy, '');
  assert.equal(h.navs.length, 0);
  assert.equal(h.requests.filter(r => r.url === '/api/im/messages').length, reads + 1);
  h.page.onDmAccept();
  last(h, '/api/im/dm/request/accept').fail({});
  assert.equal(h.tips.at(-1), '网络异常，请重试');
  assert.equal(h.page.data.dmState, 'incoming');
});
test('blocked conversation keeps today\'s disabled input and skips the pre-check', () => {
  const h = mountChat({ peer: '2' });
  loaded(h, { dmRequest: null, blocked: true, blockedByMe: true });
  assert.equal(h.page.data.disabled, true);
  assert.equal(h.page.data.disabledText, '你已拉黑对方，无法发送消息');
  assert.equal(h.requests.some(r => r.url === '/api/im/dm/permission'), false);
});
test('account change while accept or the pre-check is running: late answers are dropped', () => {
  const h = mountChat({ peer: '2' });
  loaded(h, { dmRequest: null });
  const permission = last(h, '/api/im/dm/permission');
  h.switchAccount();
  permission.success(REQUEST_PERMISSION);
  assert.equal(h.page.data.requestHint, '');
  const g = mountChat();
  loaded(g, { dmRequest: { role: 'RECIPIENT', status: 'PENDING' }, list: [{ id: 9, senderId: 2 }] });
  g.page.onDmAccept();
  g.switchAccount();
  last(g, '/api/im/dm/request/accept').success({ code: 200 });
  assert.equal(g.page.data.dmState, 'incoming');
  g.page.onDmDecline();
  assert.equal(g.requests.filter(r => r.url === '/api/im/dm/request/decline').length, 0, 'old account cannot decline');
});

// 每一个合同错误码:字回到输入框、不留重发也没用的失败气泡、页面写服务端原话。
const CODES = ['IM_DM_REQUEST_NOT_ACCEPTED', 'IM_DM_REQUEST_NEEDS_ACCEPT', 'IM_DM_REQUEST_TEXT_ONLY', 'IM_DM_REQUEST_NO_LINKS',
  'IM_DM_REQUEST_TOO_LONG', 'IM_DM_REQUEST_RATE_LIMITED', 'IM_DM_REQUEST_NOT_FOUND', 'IM_DM_REQUEST_FORBIDDEN',
  'IM_SLOW_MODE', 'IM_MESSAGE_NOT_FOUND', 'IM_NOT_GROUP_MESSAGE', 'IM_NOT_MESSAGE_SENDER', 'IM_EDIT_TEXT_ONLY', 'IM_EDIT_WINDOW_EXPIRED',
  'IM_RECALL_WINDOW_EXPIRED', 'IM_MESSAGE_STATE_CONFLICT', 'IM_GROUP_ADMIN_REQUIRED', 'IM_PIN_LIMIT', 'IM_CONTENT_REJECTED',
  'IM_BAD_REQUEST', 'IM_LOGIN_REQUIRED', 'IM_BLOCKED', 'IM_CONVERSATION_CLOSED'];
const EXPECT = {
  IM_DM_REQUEST_NOT_ACCEPTED: d => assert.equal(d.dmState, 'waiting'),
  IM_DM_REQUEST_NEEDS_ACCEPT: d => assert.equal(d.dmState, 'incoming'),
  IM_DM_REQUEST_TEXT_ONLY: d => { assert.equal(d.requestMax, 500); assert.equal(d.sendNotice, 'server words'); },
  IM_DM_REQUEST_NO_LINKS: d => { assert.equal(d.requestHint, '仅文字 · 不含链接 · 500 字内'); assert.equal(d.sendNotice, 'server words'); },
  IM_DM_REQUEST_TOO_LONG: d => assert.equal(d.requestMax, 500),
  IM_DM_REQUEST_RATE_LIMITED: d => assert.equal(d.sendNotice, 'server words'),
  IM_BLOCKED: d => { assert.equal(d.disabled, true); assert.equal(d.disabledText, 'server words'); },
  IM_CONVERSATION_CLOSED: d => { assert.equal(d.disabled, true); assert.equal(d.disabledText, 'server words'); },
  IM_SLOW_MODE: d => { assert.equal(d.slowLeft, 30); assert.equal(d.sendNotice, ''); },
};
for (const code of CODES) {
  test('send refused with ' + code + ': typed text kept, no dead bubble, server words shown', () => {
    const h = mountChat();
    loaded(h, { dmRequest: null, list: [{ id: 5, senderId: 2, msgType: 1, content: 'hi' }] });
    h.page.onInput({ detail: { value: '  我的原话  ' } });
    h.page.onSend();
    assert.equal(h.page.data.text, '');
    const send = last(h, '/api/im/send');
    send.success({ code: 409, msg: 'server words', errorCode: code, data: code === 'IM_SLOW_MODE' ? { retryAfterSeconds: 30 } : undefined });
    assert.equal(h.page.data.text, '我的原话');
    assert.equal(h.page.data.msgs.some(m => String(m.id).startsWith('tmp_')), false);
    assert.equal(h.page.data.sending, false);
    (EXPECT[code] || (d => assert.equal(d.sendNotice, 'server words')))(h.page.data);
  });
}
test('a refused send while the user already typed more keeps the old text in a failed bubble', () => {
  const h = mountChat();
  loaded(h, { dmRequest: null, list: [{ id: 5, senderId: 2 }] });
  h.page.onInput({ detail: { value: '第一句' } });
  h.page.onSend();
  h.page.onInput({ detail: { value: '第二句' } });
  last(h, '/api/im/send').success({ code: 403, msg: 'no', errorCode: 'IM_CONTENT_REJECTED' });
  assert.equal(h.page.data.text, '第二句');
  const bubble = h.page.data.msgs.find(m => String(m.id).startsWith('tmp_'));
  assert.equal(bubble.content, '第一句');
  assert.equal(bubble.failed, true);
});
test('a minor (same answer as blocked, no errorCode) and other non-coded failures behave as today: failed bubble with retry', () => {
  const h = mountChat();
  loaded(h, { list: [{ id: 5, senderId: 2 }] });
  h.page.onInput({ detail: { value: '原话' } });
  h.page.onSend();
  last(h, '/api/im/send').success({ code: 500, msg: '对方暂不可联系' });
  const bubble = h.page.data.msgs.find(m => String(m.id).startsWith('tmp_'));
  assert.equal(bubble.failed, true);
  assert.deepEqual(h.tips, ['对方暂不可联系']);
  assert.equal(h.page.data.sendNotice, '');
});
test('slow mode countdown blocks sending and allows it again at zero', () => {
  const h = mountChat();
  loaded(h, { list: [{ id: 5, senderId: 2 }] });
  h.page.onInput({ detail: { value: '慢一点' } });
  h.page.onSend();
  last(h, '/api/im/send').success({ code: 429, msg: '慢速模式', errorCode: 'IM_SLOW_MODE', data: { retryAfterSeconds: 3 } });
  assert.equal(h.page.data.slowLeft, 3);
  const sends = h.requests.filter(r => r.url === '/api/im/send').length;
  h.page.onSend();
  assert.equal(h.requests.filter(r => r.url === '/api/im/send').length, sends, 'blocked during countdown');
  h.page._slowUntil = Date.now() - 1;
  h.page._tickSlowMode();
  assert.equal(h.page.data.slowLeft, 0);
  h.page.onSend();
  assert.equal(h.requests.filter(r => r.url === '/api/im/send').length, sends + 1);
  assert.match(CHAT_WXML, /slowLeft \+ ' 秒后可再发送'/);
});
test('recalled messages render as one grey line, checked before msgType', () => {
  const h = mountChat();
  loaded(h, { list: [
    { id: 5, senderId: 2, msgType: 2, status: 1, content: '', extraJson: '{"recalled":true,"recalledBy":"SENDER"}', createTime: '2026-12-22 10:00:00' },
    { id: 6, senderId: 2, msgType: 3, status: 1, content: '', extraJson: '{"recalled":true,"recalledBy":"ADMIN"}', createTime: '2026-12-22 10:01:00' },
    { id: 7, senderId: 2, msgType: 1, status: 0, content: '正常', createTime: '2026-12-22 10:02:00' }] });
  const [a, b, c] = h.page.data.msgs;
  assert.equal(a.recallText, '消息已撤回');
  assert.equal(b.recallText, '管理员撤回了一条消息');
  assert.equal(b.card, null);
  assert.equal(c.recallText, '');
  const recallAt = CHAT_WXML.indexOf('wx:if="{{item.recallText}}"');
  assert.ok(recallAt > 0 && recallAt < CHAT_WXML.indexOf("<block wx:elif=\"{{item.msgType == 3 && (item.card.cardType === 'location'"));
  h.page.doReport();
  assert.equal(last(h, '/api/im/report').data.message_id, 7, 'report skips recalled messages');
});
test('edited messages carry 已编辑 next to the time', () => {
  const h = mountChat();
  loaded(h, { list: [{ id: 5, senderId: 2, msgType: 1, status: 0, content: '新字', extraJson: '{"edited":true,"editCount":1}', createTime: '2026-12-22 10:00:00' },
    { id: 6, senderId: 1, msgType: 1, content: '没改' }] });
  assert.equal(h.page.data.msgs[0].edited, true);
  assert.equal(h.page.data.msgs[1].edited, false);
  assert.match(CHAT_WXML, /\{\{item\.edited \? '已编辑' : ''\}\}<\/text>/);
});
test('no new keyframes or layout transitions in the touched styles', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../../subpackageB/pages/im/chat/index.wxss'), 'utf8');
  const block = css.slice(css.indexOf('.dm-bar'));
  assert.equal(/@keyframes|transition|animation/.test(block.split('\n').slice(0, 3).join('\n')), false);
});

// ---------- 消息列表 ----------
function mountList(options) {
  let page;
  const requests = [], navs = [];
  const app = { globalData: {}, getUserID: () => '71', getAuthorization: () => 'session-a', getUserRole: () => '', getUserType: () => 1,
    sendRequest: r => requests.push(r) };
  vm.runInNewContext(fs.readFileSync(LIST, 'utf8'), { Page: p => { page = p; }, getApp: () => app,
    wx: { navigateTo: o => navs.push(o) }, require: createRequire(LIST), console, setTimeout: () => 0, clearTimeout() {} });
  page.data = JSON.parse(JSON.stringify(page.data));
  page.setData = patch => Object.assign(page.data, patch);
  page.selectComponent = () => ({ close() {} });
  page.onLoad(options || {});
  return { page, requests, navs };
}
const rows = (extra) => [
  { conversationId: 1, type: 1, unread: 1, counterparty: { id: 11, nickname: '熟人' }, dmRequest: null },
  { conversationId: 2, type: 1, unread: 1, counterparty: { id: 12, nickname: '陌生人' }, dmRequest: { role: 'RECIPIENT', status: 'PENDING' } },
  { conversationId: 3, type: 1, unread: 0, counterparty: { id: 13, nickname: '我发出的' }, dmRequest: { role: 'REQUESTER', status: 'PENDING' } },
].concat(extra || []);
test('list: incoming requests leave the inbox and show as one 消息请求 row with the count', () => {
  const h = mountList();
  h.requests.find(r => r.url === '/api/im/conversations').success({ code: 200, data: rows() });
  assert.deepEqual(h.page.data.viewList.map(c => c.conversationId), [1, 3]);
  assert.equal(h.page.data.requestCount, 1);
  assert.match(LIST_WXML, /title="消息请求"/);
  h.page.openRequests();
  assert.equal(h.navs[0].url, '/subpackageB/pages/im/list/index?requests=1');
});
test('list: requests view shows only incoming requests and no invites or tabs', () => {
  const h = mountList({ requests: '1' });
  assert.equal(h.requests.some(r => r.url === '/api/coop/list'), false);
  h.requests.find(r => r.url === '/api/im/conversations').success({ code: 200, data: rows() });
  assert.deepEqual(h.page.data.viewList.map(c => c.conversationId), [2]);
  assert.equal(h.page.data.requestsMode, true);
  assert.match(LIST_WXML, /wx:if="\{\{requestsMode\}\}" class="invite-strip__title">消息请求</);
});
test('list: none or old server without dmRequest looks exactly like today', () => {
  for (const data of [rows().map(r => Object.assign({}, r, { dmRequest: null })), rows().map(r => { const c = Object.assign({}, r); delete c.dmRequest; return c; })]) {
    const h = mountList();
    h.requests.find(r => r.url === '/api/im/conversations').success({ code: 200, data });
    assert.deepEqual(h.page.data.viewList.map(c => c.conversationId), [1, 2, 3]);
    assert.equal(h.page.data.requestCount, 0);
    assert.equal(h.page.data.tabs[0].badge, 2);
  }
  assert.match(LIST_WXML, /wx:if="\{\{!requestsMode && activeTab === 'in' && requestCount/);
});
test('list: opening a chat passes the counterparty id for the pre-check', () => {
  const h = mountList();
  h.page.openChat({ currentTarget: { dataset: { id: 2, name: '陌生人', avatar: '', type: 1, peer: 12 } } });
  assert.match(h.navs[0].url, /&peer=12$/);
  const g = mountList();
  g.page.openChat({ currentTarget: { dataset: { id: 2, type: 1, peer: 'x' } } });
  assert.equal(/peer=/.test(g.navs[0].url), false);
});

// ---------- 编辑/撤回变更流(合同 /messages after_change_id) ----------
function openGroupLike(firstData) {
  const h = mountChat();
  loaded(h, Object.assign({ list: [
    { id: 5, senderId: 2, msgType: 2, status: 0, content: '/images/d_profile.png', createTime: '2026-12-22 10:00:00' },
    { id: 6, senderId: 2, msgType: 1, status: 0, content: '原文', createTime: '2026-12-22 10:01:00' }] }, firstData));
  h.page._hidden = false;
  return h;
}
test('change feed: new server polls with after_change_id and a recalled message turns into the grey line in an open chat', () => {
  const h = openGroupLike({ dmRequest: null });
  h.page.pollNew();
  const poll = last(h, '/api/im/messages');
  assert.equal(poll.data.after_change_id, 0);
  poll.success({ code: 200, data: { list: [], hasMore: false, dmRequest: null, nextChangeId: 41, changesHasMore: false, changes: [
    { id: 5, conversationId: 100, senderId: 2, msgType: 2, status: 1, content: '', extraJson: '{"recalled":true,"recalledBy":"ADMIN"}', createTime: '2026-12-22 10:00:00' },
    { id: 6, conversationId: 100, senderId: 2, msgType: 1, status: 0, content: '新字', extraJson: '{"edited":true,"editCount":1}', createTime: '2026-12-22 10:01:00' },
    { id: 999, conversationId: 100, senderId: 2, msgType: 1, status: 1, content: '' }] } });
  const byId = Object.fromEntries(h.page.data.msgs.map(m => [m.id, m]));
  assert.equal(byId[5].recallText, '管理员撤回了一条消息');
  assert.equal(byId[5].card, null);
  assert.equal(byId[6].displayContent, '新字');
  assert.equal(byId[6].edited, true);
  assert.equal(byId[999], undefined, 'ids not on screen are ignored');
  assert.equal(h.page.data.msgs.length, 2);
  h.page.pollNew();
  assert.equal(last(h, '/api/im/messages').data.after_change_id, 41);
});
test('change feed: old server (no dmRequest key) never gets the parameter', () => {
  const h = openGroupLike({});
  h.page.pollNew();
  assert.equal('after_change_id' in last(h, '/api/im/messages').data, false);
});
test('change feed: a reply without nextChangeId stops using it', () => {
  const h = openGroupLike({ dmRequest: null });
  h.page.pollNew();
  last(h, '/api/im/messages').success({ code: 200, data: { list: [], hasMore: false, dmRequest: null } });
  h.page.pollNew();
  assert.equal('after_change_id' in last(h, '/api/im/messages').data, false);
});
test('messages emptied after account deletion render as one neutral grey line without name or avatar', () => {
  assert.equal(dm.recallText({ status: 0, msgType: 1, content: '消息已删除', extraJson: '{"deletedMessage":true}' }), '消息已删除');
  assert.equal(dm.recallText({ status: 2, msgType: 1, extraJson: '{"deletedMessage":true}' }), '消息已删除');
  assert.equal(dm.recallText({ status: 0, msgType: 1, content: '消息已删除' }), '', 'plain text that happens to match stays a bubble');
  assert.equal(dm.recallText({ status: 0, msgType: 1, extraJson: '{"deletedMessage":"yes"}' }), '');
  const h = mountChat();
  loaded(h, { list: [
    { id: 8, senderId: 2, msgType: 1, status: 0, content: '消息已删除', extraJson: '{"deletedMessage":true}', createTime: '2026-12-22 10:00:00' },
    { id: 9, senderId: 2, msgType: 1, status: 0, content: '正常', createTime: '2026-12-22 10:01:00' }] });
  const [gone, kept] = h.page.data.msgs;
  assert.equal(gone.recallText, '消息已删除');
  assert.equal(gone.displayContent, '');
  assert.equal(gone.card, null);
  assert.equal(kept.recallText, '');
  h.page.doReport();
  assert.equal(last(h, '/api/im/report').data.message_id, 9, 'report skips emptied messages');
});
