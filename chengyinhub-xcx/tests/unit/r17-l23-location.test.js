// r17 L23 / c7-P2-3..P2-6:定位中途失效、精度阈值、开局闸出路、说明弹窗切后台。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const src = fs.readFileSync(path.join(root, 'pages/play/index.js'), 'utf8');
const wxml = fs.readFileSync(path.join(root, 'pages/play/index.wxml'), 'utf8');

function withWx(fake, fn) {
  const prev = global.wx; global.wx = fake;
  try { return fn(); } finally { global.wx = prev; }
}

test('P2-3 失效补丁:gpsOk 关、清 nearNodeId,开局后照实说不需要定位', () => {
  const { lostPatch, isStale, STALE_MS } = require('../../pages/playkit/utils/play-location-health.js');
  assert.deepEqual(lostPatch({ startNeeded: true, hasCodes: true }), { gpsOk: false, gpsLowAcc: false, nearNodeId: null, gpsHint: '定位已断开 · 可扫码到达' });
  assert.equal(lostPatch({ startNeeded: true, hasCodes: false }).gpsHint, '定位已断开 · 到开阔处或重新开启定位');
  assert.equal(lostPatch({ startNeeded: false, hasCodes: true }).gpsHint, '定位已断开 · 后续各站无需定位');
  assert.equal(isStale({ capturedAt: 1000 }, 1000 + STALE_MS + 1), true);
  assert.equal(isStale({ capturedAt: 1000 }, 1000 + STALE_MS), false);
  assert.equal(isStale(null, 1e12), false);
});

test('P2-3 onLocationChangeError 失效 → 页面关定位并在拒绝时给设置引导;新读数回来自动恢复', () => {
  const health = require('../../pages/playkit/utils/play-location-health.js');
  const registered = [];
  withWx({ onLocationChangeError: (fn) => registered.push(fn), offLocationChangeError: () => {} }, () => {
    const guides = [];
    const page = Object.assign({ data: { gpsOk: true, nearNodeId: 7, mode: 1 }, _watching: true, _loc: { capturedAt: Date.now() },
      setData(p) { Object.assign(this.data, p); }, _startLocationNeeded: () => false, _hasStationCodes: () => true,
      _locationGuide: (err) => guides.push(err) }, health.methods());
    page._startLocationHealth();
    assert.equal(registered.length, 1);
    registered[0]({ errMsg: 'onLocationChange:fail auth deny' });
    assert.equal(page.data.gpsOk, false);
    assert.equal(page.data.nearNodeId, null);
    assert.equal(page._loc, null);
    assert.equal(guides.length, 1);
    page._onLocationAlive();
    assert.equal(page.data.gpsOk, true);
    page._stopLocationHealth();
    assert.equal(page._locDog, null);
  });
});

test('P2-3 play 页接线:注册失效回调,收尾时一并注销,读数回来调恢复', () => {
  assert.ok(src.includes("wx.onLocationChange(that._playLocationHandler); if (typeof that._startLocationHealth === 'function') that._startLocationHealth();"));
  assert.ok((src.match(/this\._stopLocationHealth\(\)|that\._stopLocationHealth\(\)/g) || []).length >= 2);
  assert.ok(src.includes("if (typeof that._onLocationAlive === 'function') that._onLocationAlive();"));
  assert.ok(src.includes('...locHealth.methods()'));
});

test('P2-3 开局后不再把主按钮换成「扫码到达」', () => {
  // integ/r17:与 r17-L17 c1-P2-3 合并 —— 扫码到达还要求路线有站点码(merchantCount > 0),否则是「开启定位」;两颗都只在开局前
  assert.match(wxml, /<cy-btn wx:elif="\{\{mode!=2 && doneCount==0 && sheet\.node\.lat && !gpsOk && !isPreview && locAsked && merchantCount > 0\}\}" variant="primary" style="margin-top:var\(--cy-space-3-5\)"[^>]* bindtap="onScanArrive">扫码到达<\/cy-btn>/);
});

test('P2-4 精度提示只在开局前出,没有站点码不写「可扫码」', () => {
  const A = require('../../pages/play/utils/play-accuracy.js');
  assert.equal(A.accuracyHint(true, { startNeeded: true, hasCodes: true }), '定位精度不足 · 可扫码完成');
  assert.equal(A.accuracyHint(true, { startNeeded: true, hasCodes: false }), '定位精度不足 · 走到开阔处再试');   // integ/r17:与 c1-P2-3(r17-L17)同一句
  assert.equal(A.accuracyHint(true, { startNeeded: false, hasCodes: true, mode: 1 }), '定位已开启 · 仅开局核验，后续各站无需定位');
  assert.equal(A.isLowAccuracy(150), false);
});

test('P2-5 开局「定位不准」给精确位置的出路;授权被拒走设置引导而不是同一弹窗', () => {
  const A = require('../../pages/play/utils/play-accuracy.js');
  assert.match(A.ACCURACY_LOW_ADVICE, /精确位置/);
  const body = src.slice(src.indexOf('  _startRefusal(message, retry) {'), src.indexOf('  _startTooFar(node) {'));
  assert.ok(body.includes('playAccuracy.ACCURACY_LOW_ADVICE'));
  assert.ok(body.includes("['denied', 'off'].includes(locOnce.failKind(err))"));
  assert.ok(body.includes('this._locationGuide(err)'));
  const once = require('../../pages/play/utils/play-location-once.js');
  assert.equal(once.failKind({ errMsg: 'getLocation:fail auth deny' }), 'denied');
});

test('P2-6 说明弹窗开着时被切走:提示不停在「正在请求定位…」;弹窗的回答回前台后照样算(行为见 location-consent-z53)', () => {
  const stop = src.slice(src.indexOf('  _stopTracking() {'), src.indexOf('  _suspendForeground() {'));
  assert.ok(!stop.includes('this._locAsked = false;'), '放开的话回前台不走 _recheckLocationSetting,迟到的回答会丢');
  assert.ok(stop.includes("gpsHint: '开始后可开启定位，也可扫码到达'"));
  const req = src.slice(src.indexOf('  requestPlayLocation() {'), src.indexOf('  _noteLocAccuracy(accuracy) {'));
  assert.ok(req.includes('this._locPrimerEpoch = epoch;'));
  assert.ok(req.includes('that._lateLocAnswer(result, epoch, sessionKey)'));
  assert.ok(!req.includes('_relocateSilently'), '迟到的说明弹窗回调不得自行取位(play-location-lifecycle-fence)');
});
