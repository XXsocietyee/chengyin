'use strict';
// r17-L33 街面条件:地下通道 / 地铁断网、高楼间 GPS 漂移、15% 电量。断网与超时用假 wx.request 失败回调模拟。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const toasts = [];
const motion = { started: 0, stopped: 0 };
let battery = { level: 15, isCharging: false };
global.wx = {
  showToast: (o) => toasts.push(o && o.title),
  hideToast() {},
  getBatteryInfo: (o) => o.success(battery),
  onDeviceMotionChange() {}, offDeviceMotionChange() {},
  startDeviceMotionListening() { motion.started += 1; },
  stopDeviceMotionListening() { motion.stopped += 1; },
};
const streetSync = require('../../pages/play/utils/street-conditions.js');
// r17 包体:联网补读 / 低电量两件在 playkit street-conditions-lazy.js(游玩页经 play-lazy.js 按需载入),这里直接挂真模块
const streetLazy = require('../../pages/playkit/utils/street-conditions-lazy.js');
const street = { keepsShownRoute: streetSync.keepsShownRoute, lowBattery: streetLazy.lowBattery, methods: Object.assign({}, streetSync.methods, streetLazy.methods()) };
const { connectionFailure } = require('../../pages/play/utils/play-net-fail.js');
const acc = require('../../pages/play/utils/play-accuracy.js');
const tilt = require('../../pages/play/utils/tilt.js');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

function page(data) {
  const p = Object.assign({ data: Object.assign({ nodes: [{ nodeId: 1 }], emptyTip: '', loading: false }, data) }, street.methods, tilt.methods);
  p.loads = 0;
  p.setData = (patch) => Object.assign(p.data, patch);
  p.loadData = (first) => { assert.equal(first, false); p.loads += 1; };
  return p;
}

test('断网 / 超时的重读:屏上已有路线就保留,不落「加载失败」', () => {
  for (const errMsg of ['request:fail timeout', 'request:fail net::ERR_INTERNET_DISCONNECTED', 'request:fail net::ERR_CONNECTION_RESET']) {
    const res = connectionFailure({ errMsg });
    assert.equal(street.keepsShownRoute(res, { nodes: [{}], emptyTip: '' }), true, errMsg);
  }
  // 首屏(还没有路线)、已在错误态、服务端回过话(非连接层失败)都不保留
  assert.equal(street.keepsShownRoute(connectionFailure({ errMsg: 'request:fail timeout' }), { nodes: [], emptyTip: '' }), false);
  assert.equal(street.keepsShownRoute(connectionFailure({ errMsg: 'request:fail timeout' }), { nodes: [{}], emptyTip: '加载失败，请重试' }), false);
  assert.equal(street.keepsShownRoute({ code: 500, msg: '服务异常' }, { nodes: [{}], emptyTip: '' }), false);
  assert.equal(street.keepsShownRoute({ httpFail: true, code: 'fail' }, { nodes: [{}], emptyTip: '' }), false);
});

test('保留后联网自动补读一次;仍断网 / 切后台时不读;只调读接口,不重发写', () => {
  toasts.length = 0;
  const p = page({ loading: true });
  assert.equal(p._keepShownOnNetFail(connectionFailure({ errMsg: 'request:fail timeout' })), true);
  assert.equal(p.data.loading, false);
  assert.equal(p.data.emptyTip, '');
  assert.deepEqual(toasts, ['当前离线，内容可能不是最新的']);
  p._netBack(true); assert.equal(p.loads, 0);           // 还是断网
  p._themeHidden = true; p._netBack(false); assert.equal(p.loads, 0);   // 在后台:回前台由 onShow 重读
  p._themeHidden = false;
  p._netBack(false); assert.equal(p.loads, 1);
  p._netBack(false); assert.equal(p.loads, 1);          // 只补一次
  const fresh = page({ nodes: [] });
  assert.equal(fresh._keepShownOnNetFail(connectionFailure({ errMsg: 'request:fail timeout' })), false);
  fresh._netBack(false); assert.equal(fresh.loads, 0);
});

test('play 页接线:只在 /api/play/nodes 的连接层失败分支保留;联网回调补读;不加行', () => {
  const src = read('pages/play/index.js');
  assert.match(src, /if \(res\.netFail && that\._applyFeOfflineCache\(\)\) return; if \(that\._keepShownOnNetFail\(res\)\) return;/);
  assert.match(src, /this\.setData\(\{ netOff: !!off \}\);[^\n]*?this\._netBack\(off\); \}\);/);
  assert.match(src, /\.\.\.streetKit\.methods/);
  // catch 分支是代码异常,不当成断网
  assert.doesNotMatch(src, /catch[\s\S]{0,400}_keepShownOnNetFail\(\)/);
});

test('低电量(≤20% 未充电)不开陀螺仪倾斜;充电或电量够时照旧', () => {
  assert.equal(street.lowBattery({ level: 15, isCharging: false }), true);
  assert.equal(street.lowBattery({ level: 20, isCharging: false }), true);
  assert.equal(street.lowBattery({ level: 15, isCharging: true }), false);
  assert.equal(street.lowBattery({ level: 21, isCharging: false }), false);
  assert.equal(street.lowBattery({}), false);
  const p = page({ reducedMotion: false, lookOn: true, chapterFull: true, carol: false, tilt: '' });
  battery = { level: 15, isCharging: false };
  p._readBattery(); p._tiltStart();
  assert.equal(motion.started, 0);
  battery = { level: 80, isCharging: false };
  p._readBattery(); p._tiltStart();
  assert.equal(motion.started, 1);
  battery = { level: 12, isCharging: false };
  p._readBattery();                                     // 走着走着掉到低电量:正在听的陀螺仪也关掉
  assert.equal(motion.stopped, 1);
  assert.equal(p._tiltCb, null);
  assert.match(read('pages/play/index.js'), /if \(this\.data\.chapterFull\) this\._tiltStart\(\); if \(this\._imgSleep\) this\._imgSleep\(false\); this\._readBattery\(\);/);
});

test('高楼间精度在不足线上下跳:提示有滞回,不每秒翻', () => {
  // integ/r17:L23 把不足线对齐服务端开局 200 米,回落线按原 60/80 比例 = 150 米;样本同比例放大 2.5 倍
  const samples = [175, 212.5, 187.5, 197.5, 155, 202.5, 147.5, 197.5, 212.5, 150, 152.5, 145];
  let low = false, flips = 0, naive = 0, prevNaive = false;
  for (const a of samples) {
    const next = acc.lowWithHysteresis(low, a);
    if (next !== low) flips += 1;
    low = next;
    const n = acc.isLowAccuracy(a);
    if (n !== prevNaive) naive += 1;
    prevNaive = n;
  }
  assert.equal(flips, 4);       // 212.5 进、147.5 出、212.5 进、145 出
  assert.ok(naive > flips, `原逻辑翻 ${naive} 次`);
  assert.equal(acc.lowWithHysteresis(true, undefined), false);   // 精度缺失照旧不报不足
  assert.equal(acc.lowWithHysteresis(false, 200), false);
  assert.equal(acc.lowWithHysteresis(false, 200.5), true);
  assert.equal(acc.lowWithHysteresis(true, 150), false);
  assert.equal(acc.canAutoArrive(75), true);
  assert.match(read('pages/play/index.js'), /const low = playAccuracy\.lowWithHysteresis\(!!this\.data\.gpsLowAcc, accuracy\)( && ctx\.startNeeded)?;/);
});
