'use strict';
// z25 app-side device findings (theme-pass-1219 device REPORT):
//  (d) 设置: 成为主理人/成为商家 rows wait for the role snapshot instead of flashing
//  (e) 附近正在走的人 with sharing off says why before opening roam settings
//  (f) ACC-08: privacy sheet shows the current roam-location consent state
//  (g) order detail shows the 优惠 line (discount_amount)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('z25(d) settings apply rows render only once the role snapshot is known, and settings loads it', () => {
  const wxml = read('pages/shezhi/shezhi.wxml');
  assert.match(wxml, /id="settings-club-apply" wx:if="\{\{roleReady && !isMerchantView && !isClubView\}\}"/);
  assert.match(wxml, /id="settings-merchant-apply" wx:if="\{\{roleReady && !isMerchantView && !isClubView\}\}"/);
  const js = read('pages/shezhi/shezhi.js');
  assert.match(js, /roleGuard\.load\(\(\) => \{ this\._roleLoaded = true; if \(!this\._unloaded\) this\.updateViewState\(\); \}\)/);
  assert.match(js, /const roleReady = !\(Number\(app\.getUserID && app\.getUserID\(\)\) > 0\) \|\| roleGuard\.hasSnapshot\(\) \|\| this\._roleLoaded === true;/);
});

test('z25(e) 附近正在走的人 with sharing off explains in one line, then opens roam settings', () => {
  const js = read('pages/roam/index.js');
  const fn = js.slice(js.indexOf('  openNearestRunner() {'), js.indexOf('  clearRoamLocal()'));
  assert.match(fn, /if \(!this\.data\.presenceVisible\) \{ cyToast\('开启位置分享后可看到附近的人'\); this\.openRoamSettings\(\); return; \}/);
});

test('z25(f) privacy sheet reads roam_location consent like the roam page and shows its state', () => {
  const js = read('pages/shezhi/components/privacy-sheet/index.js');
  assert.match(js, /show\(v\) \{ if \(v\) this\.readRoamConsent\(\); \}/);
  assert.match(js, /url: '\/api\/compliance\/consents\/latest'[\s\S]*scene: 'roam_location'[\s\S]*currentLocationConsent\(res, VERSIONS\.privacy_policy\) \? 'on' : 'off'/);
  assert.match(js, /toast\('已撤回漫游定位同意'\); this\.setData\(\{ roamConsent: 'off' \}\);/);
  const wxml = read('pages/shezhi/components/privacy-sheet/index.wxml');
  assert.match(wxml, /roamConsent === 'off' \? '未同意，开始漫游时再询问'/);
  assert.match(wxml, /'已同意 · '/);
  assert.match(wxml, /wx:if="\{\{roamConsent !== 'off'\}\}" bindtap="withdrawRoamLocationConsent"/);
});

test('z25(g) order detail shows 优惠 from discount_amount between 票价 and 积分/微信', () => {
  const wxml = read('subpackageMember/components/cy/scene-member-order-detail/index.wxml');
  const card = wxml.slice(wxml.indexOf('<text class="orow-k">票价</text>'), wxml.indexOf('<text class="orow-k">合计</text>'));
  assert.match(card, /<view class="orow" wx:if="\{\{showDiscount\}\}">\s*<text class="orow-k">优惠<\/text>\s*<text class="orow-v">-\{\{money\.amount2\(info\.discountAmount\)\}\}<\/text>/);
  assert.ok(card.indexOf('showDiscount') < card.indexOf('showPointPay'));
  assert.match(read('subpackageMember/components/cy/scene-member-order-detail/index.js'), /showDiscount: Number\(info\.discountAmount\) > 0,/);
});

test('z25(b) real-name section follows the ticket being edited, not the unsaved unpriced default ticket', () => {
  const js = read('pages/publish/fabu/index.js');
  const fn = js.slice(js.indexOf('  syncIdentityReady() {'), js.indexOf('  _identityReady() {'));
  assert.match(fn, /const fd = this\.data\.formData, et = this\.data\.showTicketEditor && this\.data\.editingTicket;/);
  assert.match(fn, /if \(et\) \{ if \(et\.editIndex >= 0\) tickets\[et\.editIndex\] = et; else tickets\.push\(et\); \}/);
  assert.match(fn, /publisherIdentity\.topicRequiresIdentity\(et \? Object\.assign\(\{\}, fd, \{ tickets \}\) : fd\)/);
  assert.match(js, /'editingTicket\.price': value, ticketPriceError: '' \}, \(\) => \{ this\.refreshTicketSaveState\(\); this\.syncIdentityReady\(\); \}\)/);
  assert.match(js, /showTicketEditor: false, canSaveTicket: false \}, \(\) => this\.syncIdentityReady\(\)\)/);
  // publish gate still uses the saved form (same fail-closed rule as the server)
  const ready = js.slice(js.indexOf('  _identityReady() {'), js.indexOf('  onIdentityFieldInput('));
  assert.match(ready, /topicRequiresIdentity\(this\.data\.formData\)/);
});
