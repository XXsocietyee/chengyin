'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadComponent(rel) {
  const abs = path.join(ROOT, rel);
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp };
  let captured = null;
  global.Component = (o) => { captured = o; };
  global.Behavior = (c) => c;
  global.wx = {
    canIUse: () => true,
    getSystemInfoSync: () => ({ statusBarHeight: 44, windowWidth: 375, windowHeight: 700 }),
    getWindowInfo: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 700 }),
    getStorageSync: () => null,
    setStorageSync() {},
    removeStorageSync() {},
    vibrateShort() {},
    showToast() {},
    nextTick: (fn) => fn(),
  };
  global.getApp = () => ({ getUserID: () => 1, _loginEpoch: 1, globalData: {} });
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

function makeStage(initialVerdict) {
  const calls = [];
  const stage = {
    data: { verdict: initialVerdict || '', triesLeft: 0 },
    calls,
    win() {},
    fail() {},
    ring() {},
    nudge() {},
    miss() { return true; },
    _stopAll() {},
    setData(p) {
      calls.push(p);
      Object.assign(this.data, p);
    },
  };
  return stage;
}

function makeVm(comp, patch, stage) {
  const vm = Object.assign({
    data: Object.assign({}, JSON.parse(JSON.stringify(comp.data || {})), patch || {}),
    properties: {},
    setData(p, cb) { Object.assign(this.data, p); if (typeof cb === 'function') cb(); },
    triggerEvent() {},
    selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null),
    selectOwnerComponent: () => null,
    replayMotion() {},
  }, comp.methods || {});
  return vm;
}

test('reaction: verdict win/fail + dedupe + reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-reaction/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, rounds: 1, goalMs: 500, phase: 'go', attemptId: 0 }, stage);
  vm._roundEpoch = 1;
  vm._times = [];
  vm._goAt = Date.now() - 200;
  vm.onTap();
  assert.equal(stage.data.verdict, 'win');
  const winCount = stage.calls.length;
  vm._setVerdict('win');
  assert.equal(stage.calls.length, winCount, 'dedupe when verdict unchanged');

  stage.data.verdict = '';
  vm.data.phase = 'go';
  vm.data.goalMs = 10;
  vm._times = [];
  vm._goAt = Date.now() - 200;
  vm.onTap();
  assert.equal(stage.data.verdict, 'fail');

  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('stopwatch: verdict win on hit, fail on exhausted, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-stopwatch/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, phase: 'run', targetSeconds: 1, toleranceMs: 500, attemptId: 0 }, stage);
  vm._t0 = Date.now() - 1000;
  vm._settled = false;
  vm.onStop();
  assert.equal(stage.data.verdict, 'win');
  const n = stage.calls.length;
  vm._setVerdict('win');
  assert.equal(stage.calls.length, n, 'dedupe');

  vm._t0 = Date.now() - 5000;
  vm.data.phase = 'run';
  vm._settled = false;
  vm.onStop();
  assert.equal(stage.data.verdict, 'fail');

  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('ballshake: verdict win/fail on _finish and challenge success, reset on onClose/onContinue', () => {
  const comp = loadComponent('pages/playkit/components/playkit-ballshake/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, goal: 5, challenge: null, stageKeys: [0], attemptId: 0 }, stage);
  vm._attempt = { stage, key: 0, phase: 'running', attemptAtRun: 0 };
  vm._hits = 5;
  vm._finish(true);
  assert.equal(stage.data.verdict, 'win');

  vm._attempt = { stage, key: 0, phase: 'running', attemptAtRun: 0 };
  vm._submitted = false;
  vm._hits = 2;
  vm._finish(false);
  assert.equal(stage.data.verdict, 'fail');

  vm.onClose({ currentTarget: { dataset: { stageKey: 0 } } });
  assert.equal(stage.data.verdict, '');

  stage.setData({ verdict: 'win' });
  vm.onContinue();
  assert.equal(stage.data.verdict, '');
});

test('quiethold: verdict win/fail on _finish, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-quiethold/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, seconds: 2, stageKeys: [0], attemptId: 0 }, stage);
  const mkAttempt = () => ({ stage, key: 0, phase: 'running', lastFrame: Date.now(), runFrame: Date.now(), attemptAtRun: 0 });

  vm._attempt = mkAttempt();
  vm._held = 2.1;
  vm._finish(true);
  assert.equal(stage.data.verdict, 'win');

  vm._attempt = mkAttempt();
  vm._held = 0.5;
  vm._finish(false);
  assert.equal(stage.data.verdict, 'fail');

  vm.onClose({ currentTarget: { dataset: { stageKey: 0 } } });
  assert.equal(stage.data.verdict, '');
});

test('walk: verdict win on claim CTA, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-walk/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, done: true, steps: 6000, stepsText: '6,000', skipped: false, syncing: false }, stage);
  vm._goal = 6000;
  vm.onCta();
  assert.equal(stage.data.verdict, 'win');
  const n = stage.calls.length;
  vm._setVerdict('win');
  assert.equal(stage.calls.length, n, 'dedupe');

  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('compass: verdict win on _finish & done observer, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-compass/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, done: false, skipped: false, target: 90, tolerance: 20, holdSeconds: 1, stageKeys: [0], attemptId: 0 }, stage);
  vm._target = 90;
  vm._heading = 90;
  vm._held = 1.2;
  vm._attempt = { stage, key: 0, phase: 'run', lastFrame: Date.now(), frames: 3, attemptAtRun: 0 };
  vm._finish();
  assert.equal(stage.data.verdict, 'win');

  vm.onClose({ currentTarget: { dataset: { stageKey: 0 } } });
  assert.equal(stage.data.verdict, '');

  comp.observers['show, done, skipped'].call(vm, true, true, false);
  assert.equal(stage.data.verdict, 'win');
});

test('shout: verdict win on _finish, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-shout/index.js');
  const stage = makeStage();
  const vm = makeVm(comp, { show: true, seconds: 2, stageKeys: [0], attemptId: 0 }, stage);
  vm._attempt = { stage, key: 0, phase: 'running', runAt: Date.now(), runLoud: true, samples: 5, attemptAtRun: 0 };
  vm._held = 2.1;
  vm._finish();
  assert.equal(stage.data.verdict, 'win');

  vm.onClose({ currentTarget: { dataset: { stageKey: 0 } } });
  assert.equal(stage.data.verdict, '');
});

test('typein: verdict win/fail via observer, reset on onClose', () => {
  const comp = loadComponent('pages/playkit/components/playkit-typein/index.js');
  const stage = makeStage();
  const obs = comp.observers['show, attempts, passed, target'];
  const vm = makeVm(comp, { show: true, attempts: 1, passed: true, target: 'hi', tries: 3, terminalSkin: false, reducedMotion: true }, stage);
  obs.call(vm, true, 1, true, 'hi');
  assert.equal(stage.data.verdict, 'win');

  vm.onClose();
  assert.equal(stage.data.verdict, '');

  vm._roundSignature = '';
  vm.data.passed = false;
  vm.data.tries = 2;
  vm.data.attempts = 2;
  obs.call(vm, true, 2, false, 'hi');
  assert.equal(stage.data.verdict, 'fail');
});

test('dailysign: outcomeCard from outcomeRules.pass when claimed, no .length in WXML', () => {
  const comp = loadComponent('pages/playkit/components/playkit-dailysign/index.js');
  const obs = comp.observers['claimed, outcomeRules'];
  const vm = makeVm(comp, { claimed: false, outcomeRules: null }, null);
  obs.call(vm, false, { pass: { reply: '签收完成', images: ['https://a.test/1.png'] } });
  assert.equal(vm.data.outcomeCard, null);

  obs.call(vm, true, { pass: { reply: '签收完成', images: ['https://a.test/1.png'] } });
  assert.deepEqual(vm.data.outcomeCard, { reply: '签收完成', images: ['https://a.test/1.png'], hasImages: true, imageRows: [{ i: 0, src: 'https://a.test/1.png' }] });

  obs.call(vm, false, { pass: { reply: '签收完成' } });
  assert.equal(vm.data.outcomeCard, null);

  const wxml = read('pages/playkit/components/playkit-dailysign/index.wxml');
  assert.match(wxml, /ds__outcome/);
  assert.doesNotMatch(wxml, /\.length/);
});

test('objectcard: outcomeCard from outcomeRules.pass when passed, no .length in WXML', () => {
  const comp = loadComponent('pages/playkit/components/playkit-objectcard/index.js');
  const obs = comp.observers['passed, outcomeRules'];
  const vm = makeVm(comp, { passed: false, outcomeRules: null }, null);
  obs.call(vm, false, { pass: { reply: '藏品已收录', images: ['https://a.test/2.png'] } });
  assert.equal(vm.data.outcomeCard, null);

  obs.call(vm, true, { pass: { reply: '藏品已收录', images: ['https://a.test/2.png'] } });
  assert.deepEqual(vm.data.outcomeCard, { reply: '藏品已收录', images: ['https://a.test/2.png'], hasImages: true, imageRows: [{ i: 0, src: 'https://a.test/2.png' }] });

  obs.call(vm, false, { pass: { reply: '藏品已收录' } });
  assert.equal(vm.data.outcomeCard, null);

  const wxml = read('pages/playkit/components/playkit-objectcard/index.wxml');
  assert.match(wxml, /oc__outcome/);
  assert.doesNotMatch(wxml, /\.length/);
});
