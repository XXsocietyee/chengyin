'use strict';
// 1201 A-01:本人有商家行(审核中/未通过/停用/资料已通过但身份待生效 ACTIVATING)的账号,
// 所有商家页都按同一份 access/me 投影呈现:讲清状态 + 「查看申请状态」去申请页,不再叫人「申请入驻」,
// 申请页对已通过却未生效的行显示「待启用」而不是「已生效 · 进入经营台」;读不到角色快照也先显示已有申请。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const { decideMerchantGate } = require('../../utils/access-gate.js');
const { normalizeMerchantAccess } = require('../../utils/merchant-access-policy.js');
const { denyCtaForAccess, denyCtaText } = require('../../utils/merchant-no-permission.js');
const identity = require('../../pages/merchant/shared/utils/merchant-identity-policy.js');

const inactive = (state) => ({ active: false, applicationState: state, roleCode: 'MERCHANT_OWNER', merchant: { id: 11, name: '河畔咖啡' } });

test('ACTIVATING 是合法的未生效态,不再落「身份没能确认」的坏响应', () => {
  const access = normalizeMerchantAccess(inactive('ACTIVATING'));
  assert.equal(access.invalid, undefined);
  assert.equal(access.active, false);
  assert.equal(access.applicationState, 'ACTIVATING');
  assert.deepEqual(access.permissions, [], '待生效零权限,fail-closed 不变');
});

test('守卫:有本人商家行 → 讲状态 + 查看申请状态;没有行仍是申请入驻', () => {
  for (const state of ['PENDING', 'REJECTED', 'DISABLED', 'ACTIVATING']) {
    const d = decideMerchantGate({ code: 200, data: inactive(state) }, '');
    assert.equal(d.state, 'deny');
    assert.equal(d.applicant, true, state);
    assert.doesNotMatch(d.reason, /当前身份不能/, state);
    assert.equal(denyCtaText(d.member, d.applicant), '查看申请状态');
  }
  const none = decideMerchantGate({ code: 200, data: { active: false, applicationState: 'NONE' } }, '');
  assert.equal(denyCtaText(none.member, none.applicant), '申请入驻');
  assert.equal(denyCtaForAccess(normalizeMerchantAccess(inactive('ACTIVATING'))), '查看申请状态');
  assert.equal(denyCtaForAccess(normalizeMerchantAccess({ active: false, applicationState: 'NONE' })), '申请入驻');
});

test('自带守卫的商家页都用同一个 denyCtaForAccess,不再写死「申请入驻」', () => {
  for (const page of ['payout-account', 'bundle-reservations', 'verify-records', 'crm-campaigns', 'customer', 'ledger', 'team', 'marketing']) {
    assert.match(read(`pages/merchant/${page}/index.js`), /denyCtaForAccess\(access\)/, page);
    assert.match(read(`pages/merchant/${page}/index.wxml`), /cta="\{\{denyCta \|\|/, page);
  }
});

test('/info 附 ACTIVATING → 申请页投影「待启用」,不给进经营台', () => {
  const resolved = identity.resolveApplicationResponse({ code: 200, applicationState: 'ACTIVATING', data: { id: 11, status: 1, accountStatus: 1 } });
  const view = identity.decorateApplication(resolved.data);
  assert.equal(view.statusLabel, '待启用');
  assert.equal(view.canEnterWorkbench, false);
  const live = identity.decorateApplication(identity.resolveApplicationResponse({ code: 200, data: { id: 11, status: 1, accountStatus: 1 } }).data);
  assert.equal(live.canEnterWorkbench, true);
});

test('申请页:已登录但角色快照读不到时先查已有申请,不直接「出错了」', () => {
  const requests = [];
  let def;
  global.getApp = () => ({ globalData: {}, getUserID: () => '7', sendRequest: (o) => requests.push(o) });
  global.Page = (d) => { def = d; };
  global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, showToast() {}, reLaunch() {}, navigateTo() {} };
  global.getCurrentPages = () => [];
  const roleGuardPath = path.join(root, 'utils/roleGuard.js');
  require(roleGuardPath);
  const roleGuard = require.cache[roleGuardPath].exports;
  const origLoad = roleGuard.load; const origHas = roleGuard.hasSnapshot;
  roleGuard.load = (cb) => cb(null);
  roleGuard.hasSnapshot = () => false;
  try {
    delete require.cache[path.join(root, 'pages/merchant/apply/index.js')];
    require(path.join(root, 'pages/merchant/apply/index.js'));
    const page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p, cb) { Object.assign(this.data, p); if (typeof cb === 'function') cb.call(this); } });
    page.startBootstrap();
    const info = requests.find((r) => r.url === '/api/merchant/info');
    assert.ok(info, '应继续读 /api/merchant/info');
    info.success({ code: 200, data: { id: 11, status: 1, accountStatus: 1, name: '河畔咖啡' } });
    assert.equal(page.data.bootstrapState, 'ready');
    assert.equal(page.data.mode, 'status');
    assert.equal(page.data.apply.canEnterWorkbench, true);
  } finally {
    roleGuard.load = origLoad; roleGuard.hasSnapshot = origHas;
  }
});
