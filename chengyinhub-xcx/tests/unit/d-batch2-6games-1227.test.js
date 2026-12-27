'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function loadComponent(rel, wxMock) {
  const abs = path.join(ROOT, rel);
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp };
  let captured = null;
  global.Component = (o) => { captured = o; };
  global.Behavior = (c) => c;
  global.wx = wxMock || {
    canIUse: () => true,
    getSystemInfoSync: () => ({ statusBarHeight: 44 }),
    getStorageSync: () => null,
    setStorageSync() {},
    removeStorageSync() {},
    vibrateShort() {},
    showToast() {},
    scanCode() {},
  };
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
  assert.ok(captured, rel + ' must export Component');
  return captured;
}

function makeStage() {
  const calls = [];
  const stage = {
    data: { verdict: '' },
    setData(p) {
      calls.push(p);
      Object.assign(this.data, p);
    },
    ring() {},
    nudge() {},
  };
  return { stage, calls };
}

function makeVm(comp, patch, stage) {
  const vm = Object.assign({
    data: Object.assign({}, JSON.parse(JSON.stringify(comp.data || {})), patch || {}),
    properties: {},
    setData(p) { Object.assign(this.data, p); },
    triggerEvent() {},
    selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null),
    selectOwnerComponent: () => null,
    replayMotion() {},
  }, comp.methods || {});
  return vm;
}

test('blindtaste: win on selectedKey, fail on attempts increment, reset on !show / onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-blindtaste/index.js');
  const { stage, calls } = makeStage();
  const vm = makeVm(comp, { show: true, options: [], answering: true, attempts: 0, locked: false, selectedKey: '' }, stage);
  const showObs = comp.observers['show, selectedKey, locked'];
  const attObs = comp.observers.attempts;

  showObs.call(vm, true, 'A', false);
  assert.equal(stage.data.verdict, 'win');
  showObs.call(vm, true, 'A', false);
  assert.equal(calls.length, 1, 'should not re-call setData when verdict unchanged');

  vm.data.selectedKey = '';
  vm.data.locked = false;
  vm._seenAttempts = 0;
  attObs.call(vm, 1);
  assert.equal(stage.data.verdict, 'fail');

  vm.onClose();
  assert.equal(stage.data.verdict, '');

  stage.setData({ verdict: 'win' });
  showObs.call(vm, false, '', false);
  assert.equal(stage.data.verdict, '');
});

test('scan: win on reply/overlayUrl, fail on empty code/sweep timeout, reset on !show/sessionId/onClose', () => {
  const prevWx = global.wx;
  const prevSet = global.setTimeout;
  const prevClear = global.clearTimeout;
  const timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  global.clearTimeout = () => {};
  try {
    let scanCb = null;
    global.wx = {
      canIUse: () => true,
      getSystemInfoSync: () => ({ statusBarHeight: 44 }),
      vibrateShort() {},
      showToast() {},
      scanCode: (opt) => { scanCb = opt; },
    };
    const comp = loadComponent('pages/playkit/components/playkit-scan/index.js', global.wx);
    const { stage, calls } = makeStage();
    const vm = makeVm(comp, { show: true, sessionId: 's1', kind: '文字', reply: '', imageUrl: '', audioUrl: '', overlayUrl: '' }, stage);

    // Reply arrives -> win
    const replyObs = comp.observers['show, kind, reply, imageUrl, audioUrl'];
    replyObs.call(vm, true, '文字', '收到了', '', '');
    assert.equal(stage.data.verdict, 'win');
    replyObs.call(vm, true, '文字', '收到了', '', '');
    assert.equal(calls.length, 1, 'dedupe guard');

    // sessionId change -> reset
    comp.observers['show, sessionId'].call(vm);
    assert.equal(stage.data.verdict, '');

    // overlayUrl arrives -> win
    comp.observers.overlayUrl.call(vm, 'https://example.com/ov.png');
    assert.equal(stage.data.verdict, 'win');

    // onClose -> reset
    vm.onClose();
    assert.equal(stage.data.verdict, '');

    // Empty scan result -> fail
    vm.data.overlayUrl = '';
    vm.data.show = true;
    global.getApp = () => ({ getUserID: () => 1, _loginEpoch: 1 });
    vm.onScan();
    assert.ok(scanCb);
    scanCb.success({ result: '   ' });
    assert.equal(stage.data.verdict, 'fail');

    // Sweep timeout without receipt -> fail
    stage.setData({ verdict: '' });
    vm._scanEpoch = 1;
    vm._sweep(1);
    const last = timers[timers.length - 1];
    last.fn();
    assert.equal(stage.data.verdict, 'fail');

    // !show -> reset
    replyObs.call(vm, false, '文字', '', '', '');
    assert.equal(stage.data.verdict, '');
  } finally {
    global.wx = prevWx;
    global.setTimeout = prevSet;
    global.clearTimeout = prevClear;
  }
});

test('profile: win when done, reset when !done / !show / onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-profile/index.js');
  const { stage, calls } = makeStage();
  const vm = makeVm(comp, { show: true, questions: [{ key: 'name', label: '名字' }], answers: { name: '甲' }, done: true }, stage);
  const obs = comp.observers['show, questions, answers, done'];

  obs.call(vm, true, vm.data.questions, { name: '甲' }, true);
  assert.equal(stage.data.verdict, 'win');
  obs.call(vm, true, vm.data.questions, { name: '甲' }, true);
  assert.equal(calls.length, 1, 'dedupe guard');

  obs.call(vm, true, vm.data.questions, {}, false);
  assert.equal(stage.data.verdict, '');

  obs.call(vm, true, vm.data.questions, { name: '乙' }, true);
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');

  obs.call(vm, false, vm.data.questions, { name: '乙' }, true);
  obs.call(vm, true, vm.data.questions, { name: '乙' }, true);
  assert.equal(stage.data.verdict, 'win');
  obs.call(vm, false, vm.data.questions, { name: '乙' }, true);
  assert.equal(stage.data.verdict, '');
});

test('note: win when done, reset when !done / !show / onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-note/index.js');
  const { stage, calls } = makeStage();
  const vm = makeVm(comp, { show: true, done: true, mine: 'hi', maxLength: 60 }, stage);
  const obs = comp.observers['show, done, mine, maxLength'];

  obs.call(vm, true, true, 'hi', 60);
  assert.equal(stage.data.verdict, 'win');
  obs.call(vm, true, true, 'hi', 60);
  assert.equal(calls.length, 1, 'dedupe guard');

  obs.call(vm, true, false, '', 60);
  assert.equal(stage.data.verdict, '');

  obs.call(vm, true, true, 'hi', 60);
  vm.onClose();
  assert.equal(stage.data.verdict, '');

  obs.call(vm, true, true, 'hi', 60);
  obs.call(vm, false, true, 'hi', 60);
  assert.equal(stage.data.verdict, '');
});

test('photocheck: win on pass, fail on rejected try, clear on degraded / !show / onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-photocheck/index.js');
  const { stage, calls } = makeStage();
  const vm = makeVm(comp, { show: true, recordOnly: false, textConfirmed: false, reducedMotion: true }, stage);
  const obs = comp.observers['show, tries, maxTries, passed, flagged, degraded, fallback, lastReason'];

  obs.call(vm, true, 1, 3, true, false, false, 'retake', '');
  assert.equal(stage.data.verdict, 'win');
  obs.call(vm, true, 1, 3, true, false, false, 'retake', '');
  assert.equal(calls.length, 1, 'dedupe guard');

  obs.call(vm, true, 2, 3, false, false, false, 'retake', '太糊了');
  assert.equal(stage.data.verdict, 'fail');

  obs.call(vm, true, 2, 3, false, false, true, 'retake', '超时');
  assert.equal(stage.data.verdict, '');

  obs.call(vm, true, 2, 3, true, false, false, 'retake', '');
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');

  obs.call(vm, true, 2, 3, true, false, false, 'retake', '');
  obs.call(vm, false, 2, 3, true, false, false, 'retake', '');
  assert.equal(stage.data.verdict, '');
});

test('album: win on done or last image browse timer, reset on !show / close', () => {
  const prevSet = global.setTimeout;
  const prevClear = global.clearTimeout;
  const timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  global.clearTimeout = () => {};
  try {
    const comp = loadComponent('pages/playkit/components/playkit-album/index.js');
    const { stage, calls } = makeStage();
    const vm = makeVm(comp, {
      show: true,
      done: false,
      completionEnabled: false,
      images: ['a.jpg', 'b.jpg'],
      cur: 0,
      gres: null,
      reducedMotion: true,
    }, stage);

    vm.onNext();
    assert.equal(vm.data.cur, 1);
    const last = timers[timers.length - 1];
    last.fn();
    assert.equal(stage.data.verdict, 'win');

    // close resets
    vm.close();
    assert.equal(stage.data.verdict, '');

    // done observer sets win when completionEnabled
    vm.data.done = true;
    comp.properties.done.observer.call(vm, true, false);
    assert.equal(stage.data.verdict, 'win');
    comp.properties.done.observer.call(vm, true, false);
    const winCalls = calls.filter((c) => c.verdict === 'win');
    assert.equal(winCalls.length, 2, 'dedupe guard inside done observer');

    // show=false resets
    comp.properties.show.observer.call(vm, false);
    assert.equal(stage.data.verdict, '');
  } finally {
    global.setTimeout = prevSet;
    global.clearTimeout = prevClear;
  }
});

test('all 6 games guard missing stage / missing setData and avoid .length in WXML', () => {
  const keys = ['blindtaste', 'scan', 'profile', 'note', 'photocheck', 'album'];
  for (const key of keys) {
    const jsRel = `pages/playkit/components/playkit-${key}/index.js`;
    const comp = loadComponent(jsRel);
    assert.equal(typeof comp.methods._setVerdict, 'function', `${key} has _setVerdict`);

    // null stage
    const vmNull = makeVm(comp, {}, null);
    assert.doesNotThrow(() => vmNull._setVerdict('win'));
    // stage without setData
    const vmNoFn = makeVm(comp, {}, { data: {} });
    assert.doesNotThrow(() => vmNoFn._setVerdict('fail'));

    const wxml = fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${key}/index.wxml`), 'utf8');
    assert.doesNotMatch(wxml, /\.length\b/, `${key} WXML must not contain .length`);
  }
});
