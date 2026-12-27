'use strict';

/* D (23 full-screen mini-games) · 2026-12-27
 * 1. play-stage shared outcomeCard: omit when empty; "已放进卡包" ONLY when couponIssued === true; medal top-3 only.
 * 2. publish/temp: coupon & medal moved from #sec-reward into #sec-fb (fb.key === 'pass'); field names unchanged;
 *    'reward' removed from ADVANCED_GROUP_ERRORS; scroll anchor points to 'sec-fb'.
 * 3. playkit-scan: .sc__cam half-screen bottom sheet + green-tick match state; wx.scanCode fallback on Skyline/onCamErr.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadComponent(rel, opts = {}) {
  const abs = path.join(ROOT, rel);
  let definition = null;
  const events = [];
  const prev = { Component: global.Component, Behavior: global.Behavior, getApp: global.getApp, wx: global.wx };
  global.getApp = () => ({ getUserID: () => 9, _loginEpoch: 1 });
  global.Behavior = (c) => c;
  global.Component = (cfg) => { definition = cfg; };
  global.wx = Object.assign({
    canIUse: () => opts.cameraSupported !== false,
    scanCode: (o) => { events.push('scanCode'); if (o && o.success && opts.scanResult) o.success({ result: opts.scanResult }); },
    openSetting: () => events.push('openSetting'),
    vibrateShort() {},
    showToast() {},
    getStorageSync: () => '',
    getSystemInfoSync: () => ({ statusBarHeight: 44, windowWidth: 375, pixelRatio: 2 }),
    getWindowInfo: () => ({ windowWidth: 375, pixelRatio: 2 }),
  }, opts.wx || {});
  try {
    delete require.cache[require.resolve(abs)];
    const m = new Module(abs, null);
    m.filename = abs;
    m.paths = Module._nodeModulePaths(path.dirname(abs));
    m._compile(read(rel), abs);
  } finally {
    global.Component = prev.Component;
    global.Behavior = prev.Behavior;
    global.getApp = prev.getApp;
    global.wx = prev.wx;
  }
  assert.ok(definition, rel + ' 必须注册 Component');
  const vm = Object.assign({}, definition.methods, {
    data: JSON.parse(JSON.stringify(definition.data || {})),
    properties: {},
    renderer: opts.renderer || 'webview',
    events,
    definition,
    setData(patch) { Object.assign(this.data, patch); },
    triggerEvent(name, detail) { events.push({ name, detail }); },
  });
  return vm;
}

test('play-stage outcomeCard: 全空返回 null 且模板按 wx:if="{{outcomeCard}}" 省略', () => {
  const vm = loadComponent('pages/playkit/components/play-stage/index.js');
  const build = vm._buildOutcomeCard;
  assert.equal(build({}), null);
  assert.equal(build({ verdict: 'win', outcomeRules: { pass: { reply: '   ', images: [''] } }, couponIssued: false, medal: null }), null);
  assert.equal(build({ verdict: 'fail', outcomeRules: { fail: { reply: '', images: [] } }, couponIssued: false }), null);

  const wxml = read('pages/playkit/components/play-stage/index.wxml');
  assert.match(wxml, /<view wx:if="\{\{outcomeCard\}\}" class="st__outcome/);
});

test('play-stage outcomeCard: 仅当 couponIssued === true 且通过时才显示「已放进卡包」', () => {
  const vm = loadComponent('pages/playkit/components/play-stage/index.js');
  const build = vm._buildOutcomeCard;

  const ok = build({ verdict: 'win', couponIssued: true });
  assert.ok(ok);
  assert.equal(ok.couponIssued, true);
  assert.equal(ok.couponText, '已放进卡包');

  for (const val of [false, undefined, null, 1, 'true']) {
    assert.equal(build({ verdict: 'win', couponIssued: val }), null);
  }
  assert.equal(build({ verdict: 'fail', couponIssued: true }), null);

  const passWithText = build({
    verdict: 'win',
    outcomeRules: { pass: { reply: '过关', images: ['https://a.png', '', 'https://b.png', 'https://c.png', 'https://d.png'] } },
    couponIssued: false,
  });
  assert.equal(passWithText.reply, '过关');
  assert.deepEqual(passWithText.images, ['https://a.png', 'https://b.png', 'https://c.png']);
  assert.equal(passWithText.couponIssued, false);
  assert.equal(passWithText.couponText, '');
  assert.match(read('pages/playkit/components/play-stage/index.wxml'), /wx:if="\{\{outcomeCard\.couponIssued === true\}\}"/);
});

test('play-stage outcomeCard: medal 仅前三名在通过时展示', () => {
  const vm = loadComponent('pages/playkit/components/play-stage/index.js');
  const build = vm._buildOutcomeCard;

  assert.equal(build({ verdict: 'win', medal: { rank: 4, name: '第四名', img: '/4.png' } }), null);
  assert.equal(build({ verdict: 'win', medal: { rank: 0, name: '零', img: '/0.png' } }), null);
  assert.equal(build({ verdict: 'win', medal: { name: '无名次', img: '/x.png' } }), null);
  assert.equal(build({ verdict: 'fail', medal: { rank: 1, name: '冠军', img: '/1.png' } }), null);

  const top3 = build({
    verdict: 'win',
    medal: [
      { rank: 1, name: '金', img: '/1.png' },
      { rank: 2, name: '银', img: '/2.png' },
      { rank: 3, name: '铜', img: '/3.png' },
      { rank: 4, name: '铁', img: '/4.png' },
    ],
  });
  assert.equal(top3.medals.length, 3);
  assert.deepEqual(top3.medals.map((m) => m.rank), [1, 2, 3]);
});

test('publish/temp: 优惠券与勋章已移入 #sec-fb 的 pass 分支且字段名不变', () => {
  const raw = read('pages/publish/temp/index.wxml');
  const wxml = raw.replace(/<!--[\s\S]*?-->/g, '');
  const fbStart = wxml.indexOf('id="sec-fb"');
  const advStart = wxml.indexOf('id="sec-advanced"');
  assert.ok(fbStart >= 0 && advStart > fbStart);

  const fbBlock = wxml.slice(fbStart, wxml.indexOf('id="sec-rule"', fbStart));
  assert.match(fbBlock, /fb\.key === 'pass' && opt\.has\(moduleList, 'reward'\) && gameKey !== 'album'/);
  for (const field of ['formData.couponId', 'formData.medalImg', 'formData.medalName', 'formData.medalStyle']) {
    assert.ok(fbBlock.includes(field), '#sec-fb pass 分支缺少 ' + field);
  }

  const rewardBlock = wxml.slice(wxml.indexOf('id="sec-reward"'), wxml.indexOf('id="sec-template-tools"'));
  assert.ok(!rewardBlock.includes('formData.couponId'), '#sec-reward 不应再包含 couponId');
  assert.ok(!rewardBlock.includes('formData.medalImg'), '#sec-reward 不应再包含 medalImg');

  const layout = require('../../pages/publish/temp/editor-layout.js');
  assert.ok(!layout.ADVANCED_GROUP_ERRORS.includes('reward'), 'ADVANCED_GROUP_ERRORS 不应再含 reward');

  const js = read('pages/publish/temp/index.js');
  assert.match(js, /reward: this\.hasModule\('reward'\) && this\.data\.gameKey !== 'album' \? 'sec-fb' : 'sec-module'/);
  assert.match(js, /key === 'reward' && this\.data\.gameKey !== 'album' \? 'sec-fb' : ''/);
});

test('playkit-scan: .sc__cam 为半屏底板取景框且含绿勾命中态，Skyline/拒绝权限回落 wx.scanCode', () => {
  const wxss = read('pages/playkit/components/playkit-scan/index.wxss');
  const camRule = (wxss.match(/\.sc__cam \{[^}]*\}/) || [''])[0];
  assert.match(camRule, /position: fixed/);
  assert.match(camRule, /bottom: 0/);
  assert.match(camRule, /height: 52vh/);
  assert.match(camRule, /border-radius: 40rpx 40rpx 0 0/);
  assert.match(wxss, /\.sc__cam--matched\s*\{/);
  assert.match(wxss, /\.sc__cam-match\s*\{/);

  const wxml = read('pages/playkit/components/playkit-scan/index.wxml');
  assert.match(wxml, /sc__cam-match[^>]*wx:if="\{\{overlayUrl \|\| scanMatched\}\}"/);

  // Skyline 下不开页内 camera, 走 wx.scanCode
  const prevApp = global.getApp;
  const prevWx = global.wx;
  const events = [];
  global.getApp = () => ({ getUserID: () => 9, _loginEpoch: 1 });
  global.wx = {
    canIUse: () => true,
    scanCode: () => events.push('scanCode'),
    openSetting: () => events.push('openSetting'),
    vibrateShort() {},
    showToast() {},
    getStorageSync: () => '',
  };
  try {
    const skyVm = loadComponent('pages/playkit/components/playkit-scan/index.js', { renderer: 'skyline', wx: global.wx });
    skyVm.definition.observers['show, kind, title'].call(skyVm, true, '显形');
    assert.equal(skyVm.data.camLive, false);
    global.getApp = () => ({ getUserID: () => 9, _loginEpoch: 1 });
    global.wx = { canIUse: () => true, scanCode: () => events.push('scanCode'), openSetting() {}, vibrateShort() {}, showToast() {} };
    skyVm.onScan();
    assert.ok(events.includes('scanCode'));

    // 相机拒绝/失败时 camLive=false 并保留 wx.scanCode 旁路
    events.length = 0;
    const vm = loadComponent('pages/playkit/components/playkit-scan/index.js');
    global.getApp = () => ({ getUserID: () => 9, _loginEpoch: 1 });
    global.wx = { canIUse: () => true, scanCode: () => events.push('scanCode'), openSetting() {}, vibrateShort() {}, showToast() {} };
    vm.definition.observers['show, kind, title'].call(vm, true, '显形');
    assert.equal(vm.data.camLive, true);
    vm.onCamErr();
    assert.equal(vm.data.camLive, false);
    vm.onScan();
    assert.ok(events.includes('scanCode'));
  } finally {
    global.getApp = prevApp;
    global.wx = prevWx;
  }
});

test('playkit: 将 outcomeRules(after.reply 优先)、couponIssued、medal(前三) 同步到 play-stage', () => {
  const vm = loadComponent('pages/playkit/components/playkit/index.js');
  const stageData = {};
  vm._pkStage = { setData(patch) { Object.assign(stageData, patch); } };

  // after.reply 优先于 outcomeRules.pass.reply, 且不改原对象
  const origRules = { pass: { reply: '旧话', images: ['https://a.png'] }, fail: { reply: '没过' } };
  const kit = {
    type: 'estimate',
    outcomeRules: origRules,
    after: { reply: '新回复' },
    couponIssued: true,
    medal: [
      { rank: 1, name: '冠军', img: '/1.png' },
      { rank: 2, name: '亚军', img: '/2.png' },
      { rank: 3, name: '季军', img: '/3.png' },
      { rank: 4, name: '第四', img: '/4.png' },
    ],
  };
  vm._syncOutcome(true, kit);
  assert.equal(origRules.pass.reply, '旧话');
  assert.equal(stageData.outcomeRules.pass.reply, '新回复');
  assert.deepEqual(stageData.outcomeRules.pass.images, ['https://a.png']);
  assert.equal(stageData.outcomeRules.fail.reply, '没过');
  assert.equal(stageData.couponIssued, true);
  assert.deepEqual(stageData.medal.map((m) => m.rank), [1, 2, 3]);

  // 非严格布尔 true 的 couponIssued 与超前三名 medal 必须被过滤
  vm._syncOutcome(true, { type: 'estimate', couponIssued: 'true', medal: { rank: 4, name: '铁' } });
  assert.equal(stageData.couponIssued, false);
  assert.equal(stageData.medal, null);
  assert.equal(stageData.outcomeRules, null);

  // 关闭时清空
  vm._syncOutcome(false, kit);
  assert.deepEqual(stageData, { outcomeRules: null, couponIssued: false, medal: null });

  const wxml = read('pages/playkit/components/playkit/index.wxml');
  assert.match(wxml, /<cy-playkit-journey-check[\s\S]*outcome-rules="\{\{kit\.outcomeRules \|\| null\}\}"/);
  assert.match(wxml, /<cy-playkit-journey-check[\s\S]*coupon-issued="\{\{kit\.couponIssued === true\}\}"/);
  assert.match(wxml, /<cy-playkit-journey-check[\s\S]*medal="\{\{kit\.medal \|\| null\}\}"/);
});

test('playkit-journey-check: 失败仍可「继续」推进并同步结果卡契约到 play-stage', () => {
  const wxml = read('pages/playkit/components/playkit-journey-check/index.wxml');
  assert.match(wxml, /<cy-play-stage[^>]*self-result="\{\{true\}\}"/);
  assert.match(wxml, /<cy-play-stage[^>]*outcome-rules="\{\{outcomeRules\}\}"/);
  assert.match(wxml, /<cy-play-stage[^>]*coupon-issued="\{\{couponIssued === true\}\}"/);
  assert.match(wxml, /<cy-play-stage[^>]*medal="\{\{medal\}\}"/);
  assert.match(wxml, /wx:else bindtap="onClose"[^>]*>继续<\/view>/);

  const vm = loadComponent('pages/playkit/components/playkit-journey-check/index.js');
  const stageData = {};
  vm.selectComponent = (sel) => (sel === '#cy-play-stage' ? { setData(p) { Object.assign(stageData, p); } } : null);
  vm.data.outcomeRules = { pass: { reply: '过了' }, fail: { reply: '差一点也继续' } };
  vm.data.couponIssued = true;
  vm.data.medal = { rank: 1, name: '金' };

  vm._syncOutcome(true, { settled: true, success: false, nat: 'FUMBLE' });
  assert.equal(stageData.verdict, 'fail');
  assert.deepEqual(stageData.outcomeRules, vm.data.outcomeRules);
  assert.equal(vm._doneLine({ settled: true, success: false, nat: 'FUMBLE' }), '天然 1。失败了，但故事继续');

  vm.onClose();
  assert.ok(vm.events.some((e) => e.name === 'close'));

  const stageVm = loadComponent('pages/playkit/components/play-stage/index.js');
  const failCard = stageVm._buildOutcomeCard(stageData);
  assert.equal(failCard.kind, 'fail');
  assert.equal(failCard.reply, '差一点也继续');
  assert.equal(failCard.couponIssued, false);
  assert.equal(failCard.couponText, '');
  assert.deepEqual(failCard.medals, []);
});
