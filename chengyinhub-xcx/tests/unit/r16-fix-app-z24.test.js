'use strict';
// z24 device P1s: back-guard re-arm after closing a top layer, roam live-map Back confirm,
// roam 拍照 privacy/camera gate, 保存海报 saves to album.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const GUARD = path.join(ROOT, 'utils/native-back-guard.js');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

function vmOf(guard) {
  const def = guard.withNativeBackGuard({ properties: { show: { type: Boolean, value: false } } }, () => {});
  const vm = Object.assign({}, def.methods, { data: Object.assign({ show: false, backGuard: true }, def.data) });
  vm.setData = (p, cb) => { Object.assign(vm.data, p); if (cb) cb(); };
  vm.set = (show) => { vm.data.show = show; def.observers['show, backGuard'].call(vm, show, true); };
  return vm;
}

test('z24: closing the guarded top layer re-arms the layer below only after it has left', async () => {
  global.getCurrentPages = () => [{}];
  delete require.cache[GUARD];
  const guard = require(GUARD); guard._reset();
  const sheet = vmOf(guard), confirm = vmOf(guard);
  sheet.set(true); confirm.set(true);
  await tick(guard.LEAVE_SETTLE_MS + 20);
  assert.equal(confirm.data._backGuard, true);
  assert.equal(sheet.data._backGuard, false);
  confirm.set(false);
  assert.equal(confirm.data._backGuard, false);
  assert.equal(sheet.data._backGuard, false, 'not in the same tick as the top page-container leaving');
  await tick(guard.LEAVE_SETTLE_MS + 20);
  assert.equal(sheet.data._backGuard, true);
});

test('z24 BUG-31: live roam map mounts a back guard that confirms before exiting', () => {
  const wxml = read('pages/roam/index.wxml');
  assert.match(wxml, /<cy-back-guard show="\{\{screen=='map'\}\}" bind:back="onRoamNativeBack" \/>/);
  const js = read('pages/roam/index.js');
  const fn = js.slice(js.indexOf('  onRoamNativeBack() {'), js.indexOf('  onProtoSheetClose() {'));
  assert.match(fn, /cyModal\.show\(/);
  assert.match(fn, /r\.confirm && wx\.exitMiniProgram\) releaseNativeBackGuards\(\(\) => wx\.exitMiniProgram/);
});

test('z24: roam 拍照 goes through requirePrivacyAuthorize and scope.camera before opening the camera', () => {
  const js = read('pages/roam/index.js');
  const fn = js.slice(js.indexOf('  onTakePhoto() {'), js.indexOf('  closeProtoCam()'));
  assert.match(fn, /wx\.requirePrivacyAuthorize\(\{ success: \(\) => wx\.authorize\(\{ scope: 'scope\.camera', complete: open \}\)/);
});

test('z24: 保存海报 saves to the album instead of opening the share menu', () => {
  const js = read('subpackageJourney/pages/promo/index.js');
  assert.doesNotMatch(js, /showShareImageMenu/);
  assert.match(js, /wx\.saveImageToPhotosAlbum\(\{ filePath: result\.tempFilePath/);
});
