'use strict';
// z22 club-owner member-management findings:
//  (a) after ban / remove / role change the member list and count must refresh on return
//  (b) 移除成员 and 分配角色 confirm first
//  (c) keyboard must not cover the editable dialog's buttons (input cursor-spacing)
//  (d) the ban record shows its reason
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('../helpers/ui-sandbox-vm.js');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PAGE = 'pages/club/detail/index.js';

function loadDetail() {
  let definition;
  const navs = [];
  const requests = [];
  const base = { navigateTo: (o) => navs.push(o), getStorageSync: () => '' };
  const wx = new Proxy(base, { get(t, k) { return k in t ? t[k] : () => {}; } });
  const app = {
    globalData: {},
    sendRequest(o) { requests.push(o); return { abort() {} }; },
    getAvatar: () => '', getNickname: () => '', getUserID: () => '',
  };
  const real = {
    '../../../utils/scene-registry.js': { getScene: () => ({}) },
    '../../../utils/datetime': { toTimestamp: () => 0 },
    '../utils/mockData.js': { DEMO_NEARBY_CLUB_ID: -1 },
    '../utils/aiPlanToDraft.js': { aiPlanToDraft: () => ({}) },
    '../../../utils/group-code-session.js': { buildGroupCodeIssuePayload: () => ({}), listGroupCodeActivities: () => [] },
  };
  vm.runInNewContext(read(PAGE), {
    getApp: () => app,
    Page(page) { definition = page; },
    require(request) {
      if (Object.prototype.hasOwnProperty.call(real, request)) return real[request];
      if (request.startsWith('../../../utils/')) return require(path.join(ROOT, 'utils', request.slice('../../../utils/'.length)));
      if (request.startsWith('../utils/')) return require(path.join(ROOT, 'pages/club/utils', request.slice('../utils/'.length)));
      throw new Error('unexpected require: ' + request);
    },
    Set, Date, JSON, wx,
  }, { filename: path.join(ROOT, PAGE) });
  const page = Object.assign({}, definition, {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch); },
  });
  page.data.clubId = '9';
  page.data.club = { id: 9, name: '城瘾', isJoined: true, isOwner: true, memberId: 1 };
  page.data.myMemberId = 1;
  return { page, navs, requests };
}
const tap = (dataset) => ({ currentTarget: { dataset } });

for (const [name, args] of [
  ['goClubRoles', []], ['goMemberRoles', [tap({ memberId: 7 })]],
  ['goClubGovernance', []], ['goMemberGovernance', [tap({ memberId: 7 })]],
]) {
  test(`z22(a) returning from ${name} reloads detail, member count and member list`, () => {
    const { page, navs } = loadDetail();
    page.closeSettings = () => {};
    let reloads = 0;
    page.loadAll = () => { reloads += 1; };
    page._hasShown = true;
    page[name](...args);
    assert.equal(navs.length, 1);
    navs[0].complete();
    page.onShow();
    assert.equal(reloads, 1);
    page.onShow();
    assert.equal(reloads, 1, 'only the return from that page refreshes');
  });
}

test('z22(b) 移除成员 opens the standard danger confirm and only sends after confirm', () => {
  const { page, requests } = loadDetail();
  const calls = [];
  const dc = { open: (k, p) => calls.push(['open', k, p]), busyOn: () => calls.push(['busy']), done: () => calls.push(['done']), failed: (t) => calls.push(['failed', t]) };
  page.selectComponent = (id) => (id === '#dcMember' ? dc : null);
  let detailReloads = 0;
  page.loadDetail = () => { detailReloads += 1; };
  page.data.members = [{ id: 1, memberId: 7 }, { id: 2, memberId: 8 }];
  page.removeMember(tap({ memberId: 7, memberName: '小林' }));
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(['open', 'club.member.remove', { id: 7, name: '小林' }]));
  assert.equal(requests.filter((r) => r.url === '/api/club/remove-member').length, 0, 'nothing is sent before confirm');
  assert.equal(page.data.members.length, 2, 'the row stays until the server confirms');
  page.onConfirmRemoveMember({ detail: { key: 'club.member.remove', params: { id: 7 } } });
  const req = requests.find((r) => r.url === '/api/club/remove-member');
  assert.ok(req);
  assert.equal(JSON.parse(req.data).memberId, 7);
  req.success({ code: '200' });
  assert.equal(JSON.stringify(calls.slice(1)), JSON.stringify([['busy'], ['done']]));
  assert.equal(detailReloads, 1, 'count and list reload after removal');
  assert.match(read('pages/club/detail/index.wxml'), /<cy-danger-confirm id="dcMember" bind:confirm="onConfirmRemoveMember" \/>/);
});

test('z22(b) 分配角色 asks for confirmation before /api/club/roles/assign', () => {
  const js = read('pages/club/roles/index.js');
  const assign = js.slice(js.indexOf('  assignRole() {'), js.indexOf('  submitAssignment(payload) {'));
  assert.match(assign, /modal\.show\(\{[\s\S]*confirmText: '分配角色',[\s\S]*success\(r\) \{ if \(r\.confirm\) that\.submitAssignment\(payload\) \}/);
  assert.doesNotMatch(assign.replace(/success\(r\)[^\n]*/, ''), /submitAssignment\(/, 'no direct submit without confirm');
});

test('z22(c) editable dialog inputs keep the buttons above the keyboard (cursor-spacing)', () => {
  const host = read('components/cy/modal-host/index.wxml');
  assert.equal((host.match(/cursor-spacing="140"/g) || []).length, 2, 'both the textarea and the input');
});

test('z22(d) the ban record shows its reason', () => {
  const wxml = read('pages/club/governance/index.wxml');
  const list = wxml.slice(wxml.indexOf('治理记录'), wxml.indexOf('unbanMember'));
  assert.match(list, /<text class="row-desc">封禁原因：\{\{item\.banReason\}\}<\/text>/);
});

test('z22(e) owner member list shows the applicant message when the server sends joinMessage', () => {
  const wxml = read('pages/club/detail/index.wxml');
  const row = wxml.slice(wxml.indexOf('class="member member--managed'), wxml.indexOf('class="member-actions"'));
  assert.match(row, /<view wx:if="\{\{item\.joinMessage\}\}" class="member-meta">申请留言：\{\{item\.joinMessage\}\}<\/view>/);
});
