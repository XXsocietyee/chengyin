'use strict';
// z23 device findings:
//  - badge wall: cover-view ignores pointer-events (WeChat cover-view doc: 只支持基本的定位、布局、文本样式),
//    so the closed detail veil (fixed, z-index 40, opacity 0) sat above the album list (z-index 1)
//    and swallowed every tap / swipe on the 收集册 intro deck and the grid.
//  - square detail: a definite 403 comment refusal (当前账号暂不可回复) offered a useless 重试.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('z23: closed badge detail veil is display:none, kept only while it fades out', () => {
  const wxml = read('subpackageP3/pages/badge-wall/index/index.wxml');
  assert.match(wxml, /<cover-view class="bw-veil \{\{sheetOn \? 'on' : ''\}\}" hidden="\{\{!sheetOn && !veilOut\}\}" bindtap="closeSheet"/);
  const js = read('subpackageP3/pages/badge-wall/index/index.js');
  const close = js.slice(js.indexOf('  closeSheet() {'), js.indexOf('  onIconError('));
  assert.match(close, /this\.setData\(\{ sheetOn: false, veilOut: true \}\);/);
  assert.match(close, /setTimeout\(\(\) => this\.setData\(\{ veilOut: false \}\), 250\)/);
  assert.match(js, /onUnload\(\) \{[\s\S]*clearTimeout\(this\._veilT\);/);
});

test('z23: 403 comment / reply refusal shows the message without 重试', () => {
  const js = read('pages/square/detail/index.js');
  assert.equal((js.match(/SubmitErrorKind: res\.code == 403 \? 'refused' : 'data'/g) || []).length, 2);
  const wxml = read('pages/square/detail/index.wxml');
  for (const k of ['comment', 'reply']) {
    assert.ok(wxml.includes(`action="{{${k}SubmitErrorKind == 'refused' ? '' : '重试'}}"`), k);
  }
});

test('z23: back guard waits one settle tick after removing the old page-container before mounting the next', () => {
  const src = read('utils/native-back-guard.js');
  assert.match(src, /setGuard\(vm, false, \(\) => \{ left -= 1; if \(!left\) setTimeout\(arm, LEAVE_SETTLE_MS\) \}\)/);
});

test('z23: topic page rechecks an unknown payment when the user comes back', () => {
  const src = read('pages/topic/index/index.js');
  const show = src.slice(src.indexOf('  onShow() {'), src.indexOf('  onHide()'));
  assert.match(show, /if \(!this\._unknownPolling\) this\._recheckPayment\(\);/);
  assert.match(src, /_recheckPayment\(\) \{\s*const wf = this\._workflow;\s*if \(!wf \|\| wf\.getState\(\) !== 'unknown'\) return;/);
});
