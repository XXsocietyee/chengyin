// CU-C-138 / CU-C-149:「不能举报自己」这道闸在俱乐部详情页缺的两格。
//
// 两条走查实证(隔离库,主理人身份 #9008 / 成员 #990006):
//  CU-C-138 俱乐部 #7002 帖子下看自己那条隔离评论,操作区同时给「删除」「举报」。
//         点完「举报 → 确认 → 已举报」,audit_task 真多出一张 CLUB_POST_COMMENT 单,
//         submitter_id=990006,而被举报评论的 member_id 也是 990006 —— 没有对手的工单。
//         同页动态行(:162)与成员行(:337)都有作者闸,只有评论这一行漏了。
//  CU-C-149 活动 Tab 点自己项目 #990030 的「举报活动」,一路进到活动 #32 举报页,
//         club_governance_case.id=2 落成 filer=9008 / target_type=ACTIVITY / PENDING。
//         后端 ACTIVITY 那一档只验「属于本俱乐部且未删」,MEMBER 才有「不能举报自己」。
//
// 两道的判据都是**同一条**:目标作者 == 当前登录成员 ⇒ 入口不出现、处理器不进、后端不成单。
// 删除入口必须留着 —— 收回的是「给自己开审核单」,不是「管不了自己的内容」。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const DETAIL_JS = 'pages/club/detail/index.js';
const DETAIL_WXML = 'pages/club/detail/index.wxml';

// ---------------------------------------------------------------- 静态判据
// 评论举报:必须看作者;删除:必须还留着(否则改过头,把正当的内容管理一起砍了)。
function assertCommentReportGate(wxml) {
  const report = wxml.match(/<text([^>]*)catchtap="onReportComment"[^>]*>\{\{L\.report\|\|'举报'\}\}<\/text>/);
  assert.ok(report, '评论举报入口必须存在(别人发的评论要能报)');
  assert.match(report[1], /wx:if="\{\{[^}]*memberId != myMemberId/,
    'CU-C-138:自己的评论不给举报入口');

  const del = wxml.match(/<text([^>]*)catchtap="onDeleteComment"/);
  assert.ok(del && /cm\.memberId == myMemberId/.test(del[1]),
    '删除入口的判据不能动 —— 本人要能删自己的评论');
}

// 活动卡:闸加在 template data 的 canReport 上,两处调用点(upcoming / ended)都得加,
// 漏一处就等于「进行中的项目报不了、已结束还能报」这种半拉子行为。
function assertActivityReportGate(wxml) {
  const sites = wxml.match(/is="clubEventCard"\s*\n?\s*data="\{\{[^"]*\}\}"/g) || [];
  // 2026-10-27 P-14 owner:已结束的活动不在俱乐部活动 tab 显示,「已结束」段撤掉,调用点只剩一处
  assert.equal(sites.length, 1, '活动卡只剩一个调用点(未结束的活动),断言必须覆盖它');
  // F2 P1:服务端按「场次创建者」判自举报(俱乐部转让后主题作者 ≠ 场次创建者),卡面不再按主题作者收入口,
  // 本人开的场次在选场次时按服务端回的 viewerCanReport 滤掉(见行为用例)。
  sites.forEach(function (site) {
    assert.match(site, /canReport:\s*topicReportExposed && canSeeMembers,/,
      'F2 P1:活动卡入口不按主题作者判:' + site);
    assert.doesNotMatch(site, /item\.memberId != myMemberId/, 'F2 P1:不得再用主题作者当自举报判据:' + site);
  });
  // P-14:「举报活动」收进卡片「更多」,入口仍按 canReport 渲染
  assert.match(wxml, /wx:if="\{\{canReport\}\}" class="ev-more ugc-report" catchtap="onEventMore"/,
    '模板内仍按 canReport 渲染(闸加在 data 上，不是加在模板里)');
}

// ---------------------------------------------------------------- 页面沙箱
function makeWxStub(navigations) {
  const noop = () => {};
  return {
    showToast: noop, navigateTo(o) { navigations.push(o.url); }, navigateBack() { navigations.push('__back__'); },
    redirectTo(o) { navigations.push(o.url); }, switchTab(o) { navigations.push(o.url); },
    stopPullDownRefresh: noop, getStorageSync: () => '', setStorageSync: noop, removeStorageSync: noop,
    getSystemInfoSync: () => ({}), pageScrollTo: noop, showModal: noop, showShareMenu: noop,
    setNavigationBarColor: noop, setBackgroundColor: noop, showLoading: noop, hideLoading: noop,
    createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }), exec() {} }),
  };
}

// modal 是被 require 进来的,拦下它才能知道「确认框有没有弹」。
// src 可传入**改写过的源码字符串** —— 负控靠这条才能真跑到病灶形态那一版。
function loadClubDetail(src) {
  const modals = [];
  const requests = [];
  const navigations = [];
  const app = {
    globalData: { statusBarHeight: 20, navBarHeight: 44 },
    sendRequest(o) { requests.push(o); },
    tips() {}, getUserID: () => 9008, getUserRole: () => 'club', getUserType: () => 'club',
    getAvatar: () => '', getNickname: () => '测试',
    getRequestErrorMessage: (res, fallback) => (res && res.msg) || fallback,
  };
  global.getApp = () => app;
  global.wx = makeWxStub(navigations);
  const file = path.resolve(ROOT, DETAIL_JS);
  let definition;
  vm.runInNewContext(src || read(DETAIL_JS), {
    getApp: () => app,
    Page(p) { definition = p; },
    Component(p) { definition = p; },
    getCurrentPages: () => [{}, {}],
    setTimeout(fn) { if (fn) fn(); return 1; },
    clearTimeout() {}, console, Set, Date, JSON,
    require(id) {
      if (/utils\/modal\.js$/.test(id)) {
        return { show(o) { modals.push(o); }, hide() {} };
      }
      if (/utils\/(loading|toast)\.js$/.test(id)) {
        const noop = () => {};
        return Object.assign(noop, { success: noop, error: noop, info: noop, warning: noop, hide() {} });
      }
      if (/utils\/scene-registry\.js$/.test(id)) return { getScene: () => ({}) };
      if (/utils\/mockData\.js$/.test(id)) return { DEMO_NEARBY_CLUB_ID: -1 };
      if (/utils\/datetime$/.test(id)) return { toTimestamp: (v) => Date.parse(String(v).replace(' ', 'T')) || 0 };
      if (/utils\/group-code-session\.js$/.test(id)) {
        return require(path.resolve(ROOT, 'utils/group-code-session.js'));
      }
      if (/utils\/aiPlanToDraft\.js$/.test(id)) return { aiPlanToDraft: () => ({}) };
      return require(path.resolve(path.dirname(file), id));
    },
    wx: makeWxStub(navigations),
  }, { filename: DETAIL_JS });
  const page = Object.assign({}, definition, {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch, callback) { Object.assign(this.data, patch); if (callback) callback.call(this); },
  });
  return { page, requests, navigations, modals };
}

// ============================================================ 卡面(静态)
test('CU-C-138 静态:自己的评论没有举报入口,删除入口照旧', () => {
  assertCommentReportGate(read(DETAIL_WXML));
});

test('CU-C-149 静态:活动卡调用点按作者收回报举入口', () => {
  assertActivityReportGate(read(DETAIL_WXML));
});

// ============================================================ 处理器(行为)
test('CU-C-138 行为:自己的评论点举报不弹确认框,别人的照常弹', () => {
  const { page, modals } = loadClubDetail();
  page.setData({ myMemberId: 9008, comments: [{ id: 5, memberId: 9008, content: '我的' }, { id: 6, memberId: 7, content: '别人的' }] });

  page.onReportComment({ currentTarget: { dataset: { id: 5 } } });
  assert.equal(modals.length, 0, '本人的评论不该给自己开审核单');

  page.onReportComment({ currentTarget: { dataset: { id: 6 } } });
  assert.equal(modals.length, 1, '别人评论的举报是正当入口，不能顺手一起关');
  assert.equal(modals[0].confirmText, '举报');
});

function sessions(list) { return { code: 200, data: { activityList: list } }; }

test('CU-C-149 / F2 P1 行为:本人开的场次不进举报流程,别人开的才会(按场次创建者,不按主题作者)', () => {
  const { page, requests, navigations } = loadClubDetail();
  page.setData({ myMemberId: 9008, canSeeMembers: true, clubId: 7002 });
  // 俱乐部转让后:主题作者是 A(7),场次 41 是新主理人本人(9008)开的,场次 42 是别人开的
  page._topics = [{ id: 990031, memberId: 7 }];

  page.reportTopicActivity({ currentTarget: { dataset: { id: 990031 } } });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/api/topic/info-to-user');
  requests[0].success(sessions([{ id: 41, name: '我的场', viewerCanReport: false }, { id: 42, name: '别人的场', viewerCanReport: true }]));
  assert.equal(navigations.length, 1, '只剩一场可举报时直接进举报页');
  assert.match(navigations[0], /targetType=ACTIVITY&targetId=42/);
});

test('F2 P1 行为:本人主题下全是本人开的场次时,不进举报页', () => {
  const { page, requests, navigations } = loadClubDetail();
  page.setData({ myMemberId: '9008', canSeeMembers: true, clubId: 7002 });
  page._topics = [{ id: '990030', memberId: 9008 }];

  page.reportTopicActivity({ currentTarget: { dataset: { id: '990030' } } });
  requests[0].success(sessions([{ id: '41', name: '我的场', viewerCanReport: false }]));
  assert.equal(navigations.length, 0, '本人开的场次不该一路带进举报页再被后端打回');
});

// ============================================================ 负控
test('negative control CU-C-138/149:撤掉任一道闸,对应检查器必须判红', () => {
  const wxml = read(DETAIL_WXML);

  const noCommentGate = wxml.replace(
    '<text wx:if="{{cm.memberId != myMemberId}}" catchtap="onReportComment"',
    '<text catchtap="onReportComment"',
  );
  assert.notEqual(noCommentGate, wxml, '变异锚点失效(源码已改动?)');
  assert.throws(() => assertCommentReportGate(noCommentGate), assert.AssertionError);

  const oneSiteOnly = wxml.replace(
    'canReport: topicReportExposed && canSeeMembers,',
    'canReport: topicReportExposed && canSeeMembers && item.memberId != myMemberId,',
  );
  assert.notEqual(oneSiteOnly, wxml, '变异锚点失效(源码已改动?)');
  assert.throws(() => assertActivityReportGate(oneSiteOnly), assert.AssertionError);

  // 行为侧:把处理器的闸摘掉 ⇒ 本人那条又能弹确认框,证明这条断言量的是源码不是运气
  const js = read(DETAIL_JS);
  const strippedCommentGate = js.replace(
    '    if (comment && String(comment.memberId) === String(this.data.myMemberId)) return;\n',
    '',
  );
  assert.notEqual(strippedCommentGate, js, '变异锚点失效(源码已改动?)');
  const mutated = loadClubDetail(strippedCommentGate);
  mutated.page.setData({ myMemberId: 9008, comments: [{ id: 5, memberId: 9008 }] });
  mutated.page.onReportComment({ currentTarget: { dataset: { id: 5 } } });
  assert.equal(mutated.modals.length, 1,
    '摘闸后没弹框 ⇒ 这条负控没量到东西，得改锚点(不能留一条恒红的断言)');
  assert.throws(
    () => assert.equal(mutated.modals.length, 0, '本人的评论不该给自己开审核单'),
    assert.AssertionError,
  );

  const strippedActivityGate = js.replace(
    "if (item && item.viewerCanReport !== false) reportable[String(item.id)] = true;",
    "if (item) reportable[String(item.id)] = true;",
  );
  assert.notEqual(strippedActivityGate, js, '变异锚点失效(源码已改动?)');
  const mutatedAct = loadClubDetail(strippedActivityGate);
  mutatedAct.page.setData({ myMemberId: 9008, canSeeMembers: true, clubId: 7002 });
  mutatedAct.page._topics = [{ id: 990030, memberId: 9008 }];
  mutatedAct.page.reportTopicActivity({ currentTarget: { dataset: { id: 990030 } } });
  mutatedAct.requests[0].success(sessions([{ id: 41, name: '我的场', viewerCanReport: false }]));
  assert.equal(mutatedAct.navigations.length, 1, '摘闸后没走流程 ⇒ 负控锚点失效');
});
