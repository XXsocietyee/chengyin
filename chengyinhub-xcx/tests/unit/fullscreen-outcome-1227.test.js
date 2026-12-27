'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadComponent(rel, wxMock) {
  const abs = path.join(ROOT, rel);
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp };
  let captured = null;
  global.Component = (o) => { captured = o; };
  global.Behavior = (c) => c;
  global.wx = wxMock || { canIUse: () => true, getSystemInfoSync: () => ({ statusBarHeight: 44 }) };
  global.getApp = () => ({ getUserID: () => 1, _loginEpoch: 1 });
  try {
    delete require.cache[require.resolve(abs)];
    require(abs);
  } finally {
    global.Component = prev.Component;
    global.Behavior = prev.Behavior;
    global.wx = prev.wx;
    global.getApp = prev.getApp;
  }
  assert.ok(captured, rel + ' 必须导出 Component');
  return captured;
}

function makeVm(comp, patch, extra) {
  const vm = Object.assign({
    data: Object.assign({}, JSON.parse(JSON.stringify(comp.data)), patch || {}),
    properties: { overlayScale: 60, title: '' },
    setData(p) { Object.assign(this.data, p); },
    triggerEvent() {},
    selectOwnerComponent: () => null,
  }, comp.methods, extra || {});
  return vm;
}

test('play-stage: verdict 后先停 1000ms 再滑入结果卡, detached 清理定时器', () => {
  const comp = loadComponent('pages/playkit/components/play-stage/index.js');
  const obs = comp.observers['show, verdict, outcomeRules, couponIssued, medal'];
  const timers = [];
  const cleared = [];
  const prevSet = global.setTimeout;
  const prevClear = global.clearTimeout;
  global.setTimeout = (fn, ms) => {
    const id = timers.length + 1;
    timers.push({ id, fn, ms });
    return id;
  };
  global.clearTimeout = (id) => { if (id) cleared.push(id); };
  try {
    const vm = makeVm(comp, { show: true, verdict: 'win', reducedMotion: false });
    const rules = { pass: { reply: '通关了' } };
    obs.call(vm, true, 'win', rules, false, null);
    assert.ok(vm.data.outcomeCard, 'outcomeCard 已生成');
    assert.equal(vm.data.outcomeShown, false, '判定当刻先保留分数, 不立刻滑入');
    // 2026-12-27 对齐网页 full/pal.js 数值: wait=1100ms, 另起 16ms 宠物入场定时器
    const outcomeTimer = timers.find((t) => t.ms === 1100);
    assert.ok(outcomeTimer, '停留时长必须为 1100ms (full/pal.js)');

    outcomeTimer.fn();
    assert.equal(vm.data.outcomeShown, true, '1100ms 后切到 outcomeShown');

    // detached 必须清理未到点的定时器
    const vm2 = makeVm(comp, { show: true, verdict: 'fail', reducedMotion: false });
    obs.call(vm2, true, 'fail', { fail: { reply: '再试试' } }, false, null);
    assert.ok(vm2._outcomeT, '已排定结果卡定时器');
    const pendingId = vm2._outcomeT;
    comp.lifetimes.detached.call(vm2);
    assert.ok(cleared.includes(pendingId), 'detached 必须 clearTimeout(_outcomeT)');
    assert.equal(vm2._outcomeT, null);
  } finally {
    global.setTimeout = prevSet;
    global.clearTimeout = prevClear;
  }
});

test('play-stage: reducedMotion 跳过 1000ms 等待直接展示, 样式仅用 transform/opacity 且不裁切', () => {
  const comp = loadComponent('pages/playkit/components/play-stage/index.js');
  const obs = comp.observers['show, verdict, outcomeRules, couponIssued, medal'];
  let scheduled = 0;
  const prevSet = global.setTimeout;
  global.setTimeout = () => { scheduled += 1; return 1; };
  try {
    const vm = makeVm(comp, { show: true, verdict: 'win', reducedMotion: true });
    obs.call(vm, true, 'win', { pass: { reply: '完成' } }, false, null);
    assert.equal(vm.data.outcomeShown, true, 'reducedMotion 直接置为 shown');
    assert.equal(scheduled, 0, 'reducedMotion 不排等待定时器');
  } finally {
    global.setTimeout = prevSet;
  }

  const wxml = read('pages/playkit/components/play-stage/index.wxml');
  assert.match(wxml, /st__outcome--shown/);
  assert.match(wxml, /st__outcome--reduced/);

  const wxss = read('pages/playkit/components/play-stage/index.wxss');
  const rule = (wxss.match(/\.st__outcome \{[^}]*\}/) || [''])[0];
  assert.match(rule, /transition:\s*transform \.5s cubic-bezier\(\.2,\s*\.9,\s*\.3,\s*1\),\s*opacity \.25s/);
  assert.match(rule, /overflow:\s*visible/);
  assert.match(wxss, /\.st__outcome--reduced[\s\S]*?transition:\s*none/);
});

test('playkit-scan: 普通模式在支持且非 Skyline 时也开 camLive; Skyline/不支持/相机报错回落 wx.scanCode', () => {
  const prevWx = global.wx;
  try {
    global.wx = { canIUse: () => true };
    const comp = loadComponent('pages/playkit/components/playkit-scan/index.js', global.wx);
    global.wx = { canIUse: () => true };
    const obs = comp.observers['show, kind, title'];

    for (const kind of ['文字', '语音', '图片', '显形']) {
      const vm = makeVm(comp, { show: true });
      vm.renderer = 'webview';
      obs.call(vm, true, kind, '扫码');
      assert.equal(vm.data.camLive, true, kind + ' 模式在支持且非 Skyline 时应开启 camLive');
    }

    // Skyline 回落
    const skyVm = makeVm(comp, { show: true });
    skyVm.renderer = 'skyline';
    obs.call(skyVm, true, '文字', '扫码');
    assert.equal(skyVm.data.camLive, false, 'Skyline 下必须回落 wx.scanCode');

    // 相机报错/拒权回落
    const errVm = makeVm(comp, { show: true });
    errVm.renderer = 'webview';
    obs.call(errVm, true, '文字', '扫码');
    assert.equal(errVm.data.camLive, true);
    errVm.onCamErr();
    assert.equal(errVm.data.camLive, false);
    obs.call(errVm, true, '文字', '扫码');
    assert.equal(errVm.data.camLive, false, '报错后重开保持回落');

    // 不支持基础库回落
    global.wx = { canIUse: () => false };
    const oldComp = loadComponent('pages/playkit/components/playkit-scan/index.js', global.wx);
    global.wx = { canIUse: () => false };
    const oldVm = makeVm(oldComp, { show: true });
    oldVm.renderer = 'webview';
    oldComp.observers['show, kind, title'].call(oldVm, true, '文字', '扫码');
    assert.equal(oldVm.data.camLive, false, '不支持 camera.mode.scanCode 时必须回落');
  } finally {
    global.wx = prevWx;
  }
});

test('playkit-walk: 完成后渲染显式「继续」按钮并触发 onClose', () => {
  const wxml = read('pages/playkit/components/playkit-walk/index.wxml');
  assert.match(wxml, /wx:if="\{\{!skipped && done\}\}"[\s\S]*?aria-label="继续"[\s\S]*?>\s*继续\s*<\/view>/);
  assert.match(wxml, /catchtap="onClose"/);
});
