'use strict';
// 队伍页一期(2026-12-22,原型第 6 版):队伍详情背景 = 路线封面、按钮按身份 × 状态、二维码弹窗下载 / 分享;
// 主题详情的队伍卡:只认本主题本人队伍、展开只请求一次、换主题后旧回包不覆盖。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function boot(rel, appExtra) {
  let definition;
  const requests = [];
  const app = Object.assign({
    globalData: { authorization: 'session', statusBarHeight: 20, navBarHeight: 44 },
    getUserID: () => '71', getAuthorization: () => 'session', getAvatar: () => '', tips() {},
    getRequestErrorMessage: (res, fallback) => (res && res.msg) || fallback,
    sendRequest: (row) => requests.push(row),
  }, appExtra || {});
  global.getApp = () => app;
  global.wx = { getStorageSync() { return false; }, setStorageSync() {}, removeStorageSync() {}, navigateBack() {}, redirectTo() {}, navigateTo() {}, stopPullDownRefresh() {},
    getSystemInfoSync: () => ({ statusBarHeight: 20, windowWidth: 375 }) };
  global.Page = (page) => { definition = page; };
  global.Component = (c) => { definition = c; };
  const file = require.resolve(path.join(ROOT, rel));
  delete require.cache[file];
  require(file);
  const page = Object.assign({}, definition, definition.methods || {});
  page.data = JSON.parse(JSON.stringify(definition.data));
  page.properties = {};
  page.setData = function (patch) { for (const [k, v] of Object.entries(patch)) this.data[k] = v; };
  return { page, requests, def: definition };
}

const info = (team, extra) => ({ code: 200, data: Object.assign({ team: Object.assign({ id: '12', status: 0, title: '夜行', joinedCount: 2, maxMembers: 4, inviteCode: 'ABC234' }, team), members: [{ memberId: '71', role: 1, memberName: '阿北' }], joined: true, leader: true }, extra) });

test('队伍详情:队员拿到封面就铺背景;同一张图刷新不重设;没有封面 / 非队员 / 封面加载失败保持黑底', () => {
  const d = boot('pages/team/detail/index.js');
  const writes = [];
  const raw = d.page.setData;
  d.page.setData = function (p) { writes.push(p); raw.call(this, p); };
  d.page.onLoad({ teamId: '12' });
  d.page.onShow();
  d.requests[0].success(info({}, { topic: { id: 51, name: '末日寒冬', cover: 'https://img/winter.jpg' } }));
  assert.equal(d.page.data.cover, 'https://img/winter.jpg');
  assert.equal(d.page.data.coverFailed, false);
  const before = writes.filter((w) => 'cover' in w).length;
  d.page.load();
  d.requests.at(-1).success(info({}, { topic: { id: 51, name: '末日寒冬', cover: 'https://img/winter.jpg' } }));
  assert.equal(writes.filter((w) => 'cover' in w).length, before, '背景静止:同一张图不重建');
  d.page.onCoverError();
  assert.equal(d.page.data.coverFailed, true);
  d.page.load();
  d.requests.at(-1).success(info({}, { topic: null }));
  assert.equal(d.page.data.cover, '', 'topic 为 null:黑底');
  d.page.load();
  d.requests.at(-1).success(info({}, { joined: false, leader: false, topic: { id: 51, cover: 'https://img/winter.jpg' } }));
  assert.equal(d.page.data.cover, '', '非队员不铺封面');
  const wxml = read('pages/team/detail/index.wxml');
  assert.match(wxml, /<view wx:if="\{\{cover && !coverFailed\}\}" class="tp-bg" aria-hidden="true">\s*<image class="tp-bg__img" src="\{\{cover\}\}" mode="aspectFill" binderror="onCoverError" \/>/);
  const css = read('pages/team/detail/index.wxss');
  assert.match(css, /\.tp-bg \{ position: fixed;[^}]*pointer-events: none;/);
  assert.match(css, /\.tp-bg__img \{[^}]*filter: blur\(6rpx\); transform: scale\(1\.03\);/);
  assert.match(css, /rgba\(4, 8, 14, \.40\) 0%, rgba\(4, 8, 14, \.42\) 13%, rgba\(4, 8, 14, \.60\) 24%, rgba\(4, 8, 14, \.68\) 39%, rgba\(4, 8, 14, \.76\) 100%/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /backdrop-filter/);
  assert.match(wxml, /<cy-nav-bar back overlay \/>/);
  assert.doesNotMatch(wxml, /cy-page-title|tm-seat|ivp|举报队伍|当前成员|场次开始/);
});

// 三种身份 × 五种状态:照 wxml 的条件逐格求值(和 BRIEF 3.2 的表对齐)
test('队伍详情:按钮 = 身份 × 状态表', () => {
  const wxml = read('pages/team/detail/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  const start = wxml.indexOf('<view class="team-actions cy-fade-in"');
  const block = wxml.slice(start, wxml.indexOf('</view>\n', wxml.lastIndexOf('退出队伍</view>', wxml.indexOf('</view>\n    </view>', start) + 20)) + 7);
  const cond = (src) => new Function('team', 'joined', 'leader', 'return (' + src + ')');
  const outer = cond(block.match(/^<view class="team-actions cy-fade-in" wx:if="\{\{(.+?)\}\}">/)[1]);
  const rows = [...block.matchAll(/<view (wx:if|wx:elif|wx:else)(?:="\{\{(.+?)\}\}")? class="team-action [^"]+"[^>]*>([^<]+)<\/view>/g)];
  const visible = (team, joined, leader) => {
    if (!outer(team, joined, leader)) return [];
    const out = []; let chain = false;
    for (const [, kind, c, label] of rows) {
      if (kind === 'wx:if') { chain = cond(c)(team, joined, leader); if (chain) out.push(label); }
      else if (kind === 'wx:elif') { if (!chain && cond(c)(team, joined, leader)) { chain = true; out.push(label); } }
      else if (!chain) out.push(label);
    }
    return out;
  };
  const expect = {
    0: { member: ['邀请队友', '退出队伍'], leader: ['邀请队友', '解散队伍'], visitor: ['邀请队友', '加入队伍'] },
    1: { member: ['退出队伍'], leader: ['解散队伍'], visitor: [] },
  };
  for (const status of [0, 1, 2, 3, 4]) {
    const t = { status };
    const row = expect[status] || { member: [], leader: [], visitor: [] };
    assert.deepEqual(visible(t, true, false), row.member, 'member@' + status);
    assert.deepEqual(visible(t, true, true), row.leader, 'leader@' + status);
    assert.deepEqual(visible(t, false, false), row.visitor, 'visitor@' + status);
  }
  // 队长退出走解散确认框里的「改为退出队伍」(onDisbandAlt),危险确认框不改
  assert.match(read('pages/team/detail/index.wxml'), /<cy-danger-confirm id="dcDisband" bind:confirm="onConfirmDisband" bind:alt="onDisbandAlt" \/>/);
});

test('二维码弹窗:下载先 downloadFile 再存相册,按 album-save-outcome 分类;只有码图时才有下载', () => {
  const d = boot('pages/team/detail/index.js');
  const calls = [];
  global.wx.downloadFile = (o) => { calls.push(['dl', o.url]); o.success({ statusCode: 200, tempFilePath: '/tmp/qr.png' }); };
  global.wx.saveImageToPhotosAlbum = (o) => { calls.push(['save', o.filePath]); o.fail({ errMsg: 'saveImageToPhotosAlbum:fail cancel' }); };
  d.page.data.qrSheet = { show: true, state: 'code', qr: '', code: 'ABC234' };
  d.page.saveInviteQr();
  assert.deepEqual(calls, [], '只有加入码:不下载');
  d.page.data.qrSheet = { show: true, state: 'ready', qr: 'https://img/qr.png', code: 'ABC234' };
  d.page.saveInviteQr();
  assert.deepEqual(calls, [['dl', 'https://img/qr.png'], ['save', '/tmp/qr.png']]);
  assert.equal(d.page._qrSaving, false, '取消后可再点');
});

test('队伍卡 model:只认本主题、先进行中再招募;收起态文案;展开回包只认同一支队伍', () => {
  const M = require(path.join(ROOT, 'pages/topic/components/team-card/model.js'));
  const rows = [
    { id: 1, topicId: 51, status: 0, title: '', leaderName: '阿北', joinedCount: 2, maxMembers: 4, expireTime: '2026-12-25 19:30:00' },
    { id: 2, topicId: 52, status: 2, title: '别的路线' },
    { id: 3, topicId: 51, status: 2, title: '夜行' },
    { id: 4, topicId: 51, status: 3, title: '已结束' },
  ];
  assert.equal(M.pickTeam(rows, '51').id, 3, '进行中优先');
  assert.equal(M.pickTeam(rows.filter((r) => r.id !== 3), '51').id, 1);
  assert.equal(M.pickTeam(rows, '53'), null, '没有队伍不出卡');
  assert.equal(M.pickTeam([{ id: 4, topicId: 51, status: 4 }], '51'), null);
  const card = M.cardView(rows[0]);
  assert.deepEqual(card, { teamId: '1', title: '阿北的队伍', statusText: '招募中 2/4', live: true, timeText: '12月25日 19:30' });
  assert.equal(M.cardView({ id: 3, status: 2, title: '夜行', joinedCount: 4, maxMembers: 4 }).statusText, '进行中');
  assert.equal(M.infoView({ code: 200, data: { team: { id: '9' }, members: [] } }, '1'), null, '别的队伍的回包丢弃');
  const v = M.infoView({ code: 200, data: { team: { id: '1', joinedCount: 2, maxMembers: 4 }, members: [{ memberId: '71', role: 1, memberName: '阿北' }, { memberId: '72', role: 0 }] } }, '1');
  assert.equal(v.countText, '已加入 2/4');
  assert.deepEqual(v.members.map((m) => [m.name, m.lead]), [['阿北', true], ['城瘾玩家', false]]);
});

test('队伍卡组件:未登录 / 非城市路线不请求;第一次展开才读 info,之后不再读;换主题后旧回包不覆盖', () => {
  const c = boot('pages/topic/components/team-card/index.js');
  const p = c.page;
  const set = (topicId, route) => { p.data.topicId = topicId; p.data.route = route; c.def.observers['topicId, route'].call(p); };
  set('51', false);
  assert.equal(c.requests.length, 0, '非城市路线不读 /my');
  set('51', true);
  assert.equal(c.requests.length, 1);
  assert.equal(c.requests[0].url, '/api/team/my');
  const stale = c.requests[0];
  set('52', true);
  stale.success({ code: 200, data: [{ id: 1, topicId: 51, status: 0 }] });
  assert.equal(p.data.card, null, '旧主题的回包不覆盖');
  c.requests[1].success({ code: 200, data: [{ id: 7, topicId: 52, status: 0, title: '雪夜', joinedCount: 1, maxMembers: 4 }] });
  assert.equal(p.data.card.title, '雪夜');
  p.onToggle();
  assert.equal(c.requests.length, 3);
  assert.equal(c.requests[2].url, '/api/team/info');
  assert.equal(JSON.parse(c.requests[2].data).teamId, 7);
  c.requests[2].success({ code: 200, data: { team: { id: '7', joinedCount: 1, maxMembers: 4 }, members: [{ memberId: '71', role: 1, memberName: '阿北' }] } });
  assert.equal(p.data.state, 'ready');
  p.onToggle(); p.onToggle();
  assert.equal(c.requests.length, 3, '再展开不重复请求');
  // 失败可重试
  set('52', true);
  c.requests[3].success({ code: 200, data: [{ id: 7, topicId: 52, status: 0 }] });
  p.onToggle();
  c.requests[4].fail();
  assert.equal(p.data.state, 'error');
  p.onRetry();
  assert.equal(c.requests[5].url, '/api/team/info');
  // 未登录不请求
  const anon = boot('pages/topic/components/team-card/index.js', { getUserID: () => '' });
  anon.page.data.topicId = '51'; anon.page.data.route = true; anon.def.observers['topicId, route'].call(anon.page);
  assert.equal(anon.requests.length, 0);
  assert.match(read('pages/topic/index/index.wxml'), /<team-card topic-id="\{\{info\.id \? info\.id \+ '' : ''\}\}" route="\{\{info\.productType == 1\}\}" \/>\n\n        <!-- 2026-10-22 业主:参与品牌下面写组队情况/);
});

// ---- 评审 1:举报队伍在队伍群聊里真能出现(行为测试,不只匹配源码) ----
function loadChat() {
  const requests = [];
  // 会话页 onShow 起 8 秒轮询:单测里不真起计时器(否则进程不退)
  global.setInterval = () => 0; global.clearInterval = () => {};
  global.setTimeout = (fn) => 0; global.clearTimeout = () => {};
  global.getApp = () => ({ globalData: { user_id: 9, statusBarHeight: 20, navBarHeight: 44, features: {} }, isDevEnv: () => false,
    getUserID: () => 9, getAvatar: () => '', tips() {}, chooseImage() {}, sendRequest: (o) => { requests.push(o); } });
  global.getCurrentPages = () => [{}, {}];
  global.wx = { getStorageSync: () => '', setStorageSync() {}, showLoading() {}, hideLoading() {}, showToast() {}, navigateTo() {}, navigateBack() {}, redirectTo() {},
    getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    getSystemInfoSync: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }) }) };
  let config = null;
  global.Page = (cfg) => { config = cfg; };
  const file = require.resolve(path.join(ROOT, 'subpackageB/pages/im/chat/index.js'));
  delete require.cache[file];
  require(file);
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) });
  page.setData = (patch, cb) => { Object.entries(patch).forEach(([k, v]) => { page.data[k] = v; }); if (cb) cb(); };
  const answer = (url, res) => { const r = requests.filter((o) => o.url === url).pop(); assert.ok(r, url + ' 应已请求'); r.success(res); };
  return { page, requests, answer };
}
const firstScreen = (c) => c.answer('/api/im/messages', { code: 200, data: { list: [], hasMore: false } });

test('评审 1:从会话列表进队伍群聊(带名字 + teamId)首屏就有「举报队伍」,点了打开同一支队伍的举报半屏', () => {
  const c = loadChat();
  c.page.onLoad({ type: '4', conversationId: '55', name: '夜行小队', teamId: '31' });
  c.page.onShow && c.page.onShow();
  assert.ok(c.page.data.moreSheetItems.includes('举报队伍'));
  firstScreen(c);
  assert.deepEqual(c.page.data.moreSheetItems.slice(-2), ['举报队伍', '隐藏会话'], '首屏回包重算菜单后仍在');
  assert.equal(c.requests.filter((o) => o.url === '/api/im/conversations').length, 0, '已有 teamId:不多读会话列表');
  c.page.onMoreSelect({ detail: { label: '举报队伍' } });
  assert.equal(c.page.data.teamReportShow, true);
  assert.equal(c.page.data.reportTeamId, '31');
  assert.match(read('subpackageB/pages/im/list/index.js'), /ds\.teamId \? '&teamId=' \+ encodeURIComponent\(ds\.teamId\) : ''/);
  assert.match(read('subpackageB/pages/im/list/index.wxml'), /data-team-id="\{\{item\.type == 4 && item\.counterparty && item\.counterparty\.teamId \? item\.counterparty\.teamId : ''\}\}"/);
});

test('评审 1:直达链接(有名字、没 teamId)首屏后补读会话列表拿到 teamId;私信与组局群聊没有「举报队伍」', () => {
  const c = loadChat();
  c.page.onLoad({ type: '4', conversationId: '55', name: '夜行小队' });
  c.page.onShow && c.page.onShow();
  assert.ok(!c.page.data.moreSheetItems.includes('举报队伍'));
  firstScreen(c);
  c.answer('/api/im/conversations', { code: 200, data: [{ conversationId: 55, type: 4, counterparty: { id: 0, nickname: '夜行小队', teamId: 31 } }] });
  assert.deepEqual(c.page.data.moreSheetItems.slice(-2), ['举报队伍', '隐藏会话']);
  c.page.onMoreSelect({ detail: { label: '举报队伍' } });
  assert.equal(c.page.data.reportTeamId, '31');

  const dm = loadChat();
  dm.page.onLoad({ type: '1', conversationId: '56', name: '阿北', teamId: '31' });
  firstScreen(dm);
  assert.ok(!dm.page.data.moreSheetItems.includes('举报队伍'), '私信不出(即使链接带了 teamId)');
  assert.equal(dm.requests.filter((o) => o.url === '/api/im/conversations').length, 0);

  const hangout = loadChat();
  hangout.page.onLoad({ type: '4', conversationId: '57', name: '周末组局' });
  firstScreen(hangout);
  hangout.answer('/api/im/conversations', { code: 200, data: [{ conversationId: 57, type: 4, counterparty: { id: 0, nickname: '周末组局', bizKey: 'hangout_9' } }] });
  assert.ok(!hangout.page.data.moreSheetItems.includes('举报队伍'), '组局群聊没有队伍,不出');
});

// ---- 评审 2:从队伍页回来,主题详情的队伍卡不留旧的 ----
test('评审 2:回到主题页重读 /my —— 退出后不出卡;同一支队伍人数变了显示新人数,展开的保持展开并重读名单', () => {
  const c = boot('pages/topic/components/team-card/index.js');
  const p = c.page;
  p.data.topicId = '52'; p.data.route = true; c.def.observers['topicId, route'].call(p);
  c.def.pageLifetimes.show.call(p);   // 第一次 show 跳过
  assert.equal(c.requests.length, 1);
  c.requests[0].success({ code: 200, data: [{ id: 7, topicId: 52, status: 0, title: '雪夜', joinedCount: 1, maxMembers: 4 }] });
  p.onToggle();
  c.requests[1].success({ code: 200, data: { team: { id: '7', joinedCount: 1, maxMembers: 4 }, members: [{ memberId: '71', role: 1 }] } });
  // 去队伍页,有人加入后回来
  c.def.pageLifetimes.show.call(p);
  assert.equal(c.requests[2].url, '/api/team/my');
  c.requests[2].success({ code: 200, data: [{ id: 7, topicId: 52, status: 0, title: '雪夜', joinedCount: 2, maxMembers: 4 }] });
  assert.equal(p.data.card.statusText, '招募中 2/4', '新人数');
  assert.equal(p.data.open, true, '同一支队伍:保持展开');
  assert.equal(c.requests[3].url, '/api/team/info', '名单重读');
  // 退出后回来
  c.def.pageLifetimes.show.call(p);
  c.requests[4].success({ code: 200, data: [] });
  assert.equal(p.data.card, null, '队伍没了不出卡');
  // 读失败保留上一次
  p.data.card = { teamId: '7', title: '雪夜' };
  c.def.pageLifetimes.show.call(p);
  c.requests[5].success({ code: 500, msg: 'x' });
  assert.equal(p.data.card.teamId, '7');
});

test('评审 2:名单还在读时离开又回来,而 /my 没读到 —— 旧卡重读一次名单,不停在「正在读取队伍…」', () => {
  for (const drop of [(r) => r.success({ code: 500, msg: 'x' }), (r) => r.fail()]) {
    const c = boot('pages/topic/components/team-card/index.js');
    const p = c.page;
    p.data.topicId = '52'; p.data.route = true; c.def.observers['topicId, route'].call(p);
    c.def.pageLifetimes.show.call(p);
    c.requests[0].success({ code: 200, data: [{ id: 7, topicId: 52, status: 0, title: '雪夜', joinedCount: 1, maxMembers: 4 }] });
    p.onToggle();
    assert.equal(p.data.state, 'loading');
    c.def.pageLifetimes.show.call(p);
    drop(c.requests[2]);
    assert.equal(c.requests[3].url, '/api/team/info', '名单重读');
    c.requests[3].success({ code: 200, data: { team: { id: '7', joinedCount: 1, maxMembers: 4 }, members: [{ memberId: '71', role: 1 }] } });
    assert.equal(p.data.state, 'ready');
  }
});
