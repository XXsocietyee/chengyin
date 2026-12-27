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
    getSystemInfoSync: () => ({ statusBarHeight: 44 }),
    getWindowInfo: () => ({ pixelRatio: 2, windowWidth: 375 }),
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
  assert.ok(captured, rel + ' 必须导出 Component');
  return captured;
}

function makeStageSpy(initialVerdict) {
  const calls = [];
  const stage = {
    data: { verdict: initialVerdict || '' },
    calls,
    ring() {},
    nudge() {},
    setData(p) {
      calls.push(p);
      Object.assign(this.data, p);
    },
  };
  return stage;
}

function makeVm(comp, patch, stage) {
  const vm = Object.assign({
    data: Object.assign({}, JSON.parse(JSON.stringify(comp.data)), patch || {}),
    setData(p) { Object.assign(this.data, p); },
    triggerEvent() {},
    selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null),
    selectOwnerComponent: () => null,
  }, comp.methods);
  return vm;
}

function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout, si: global.setInterval, ci: global.clearInterval };
  let seq = 0;
  const q = new Map();
  global.setTimeout = (fn, ms) => { const id = ++seq; q.set(id, { fn, ms: ms || 0 }); return id; };
  global.clearTimeout = (id) => { q.delete(id); };
  global.setInterval = () => ++seq;
  global.clearInterval = () => {};
  return {
    list() { return [...q.values()]; },
    flushAll() {
      const items = [...q.entries()];
      q.clear();
      items.forEach(([, t]) => t.fn());
    },
    restore() {
      global.setTimeout = real.s;
      global.clearTimeout = real.c;
      global.setInterval = real.si;
      global.clearInterval = real.ci;
    },
  };
}

test('play-stage: OUTCOME_HOLD_MS = 1100, .st__outcome 与 .st__pal 动画参数符合 pal.js, reducedMotion 跳过', () => {
  const comp = loadComponent('pages/playkit/components/play-stage/index.js');
  const obs = comp.observers['show, verdict, outcomeRules, couponIssued, medal'];
  const t = fakeTimers();
  try {
    const vm = makeVm(comp, { show: true, verdict: 'win', reducedMotion: false });
    obs.call(vm, true, 'win', { pass: { reply: '通关' } }, false, null);
    assert.ok(t.list().some((x) => x.ms === 1100), 'outcome 等待必须为 1100ms');
    assert.equal(vm.data.palKind, 'win');
    assert.equal(vm.data.palShown, false);
    t.flushAll();
    assert.equal(vm.data.outcomeShown, true);
    assert.equal(vm.data.palShown, true);

    const vmFail = makeVm(comp, { show: true, verdict: 'fail', reducedMotion: false });
    obs.call(vmFail, true, 'fail', null, false, null);
    assert.equal(vmFail.data.palKind, 'fail');
    assert.equal(vmFail.data.palShown, false);
    t.flushAll();
    assert.equal(vmFail.data.palShown, true);

    const vmRm = makeVm(comp, { show: true, verdict: 'win', reducedMotion: true });
    obs.call(vmRm, true, 'win', { pass: { reply: '完成' } }, false, null);
    assert.equal(vmRm.data.outcomeShown, true);
    assert.equal(vmRm.data.palKind, 'win');
    assert.equal(vmRm.data.palShown, true);
    assert.equal(t.list().length, 0, 'reducedMotion 不排定时器');
  } finally { t.restore(); }

  const wxml = read('pages/playkit/components/play-stage/index.wxml');
  assert.doesNotMatch(wxml, /\.length/);
  assert.match(wxml, /st__pal--\{\{palKind\}\}/);
  assert.match(wxml, /hasImages/);
  assert.match(wxml, /hasMedals/);

  const wxss = read('pages/playkit/components/play-stage/index.wxss');
  assert.match(wxss, /transform:\s*translateY\(60px\) scale\(\.96\)/);
  assert.match(wxss, /transition:\s*transform \.5s cubic-bezier\(\.2,\.9,\.3,1\),\s*opacity \.25s/);
  assert.match(wxss, /\.st__outcome--shown\s*\{[\s\S]*?transform:\s*none/);
  assert.match(wxss, /\.st__pal--win\s*\{[\s\S]*?translateX\(280px\)[\s\S]*?620ms cubic-bezier\(\.3,\.7,\.3,1\)/);
  assert.match(wxss, /\.st__pal--fail\s*\{[\s\S]*?translateY\(172px\)[\s\S]*?460ms cubic-bezier\(\.2,\.9,\.3,1\)/);
  assert.match(wxss, /\.st__pal--fail\.st__pal--shown\s*\{[\s\S]*?translateY\(34px\)/);
});

test('countdown: 完成时设 verdict=win, 重置与 onClose 清空', () => {
  const comp = loadComponent('pages/playkit/components/playkit-countdown/index.js');
  const stage = makeStageSpy();
  const vm = makeVm(comp, { show: true, seconds: 1, running: true, left: 1 }, stage);
  vm._t0 = Date.now() - 2000;
  vm._tick();
  assert.equal(stage.data.verdict, 'win');
  assert.equal(stage.calls.length, 1);
  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('random: _settle 设 verdict=win, onCloseDetail/onClose 清空', () => {
  const comp = loadComponent('pages/playkit/components/playkit-random/index.js');
  const stage = makeStageSpy();
  const vm = makeVm(comp, { show: true, picked: 0 }, stage);
  vm._deck = [{ id: '1', opened: true }];
  vm._settle(false);
  assert.equal(stage.data.verdict, 'win');
  vm._settle(true);
  assert.equal(stage.calls.length, 1, '同值不重复 setData');
  vm.onCloseDetail();
  assert.equal(stage.data.verdict, '');
  vm._settle(true);
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('coinflip: _settle 设 verdict=win, onClose 清空', () => {
  const comp = loadComponent('pages/playkit/components/playkit-coinflip/index.js');
  const t = fakeTimers();
  try {
    const stage = makeStageSpy();
    const vm = makeVm(comp, { show: true, headsLabel: '正面', headsAction: '喝酒' }, stage);
    vm._settle('HEADS', true);
    assert.equal(stage.data.verdict, 'win');
    vm.onClose();
    assert.equal(stage.data.verdict, '');

    vm._settle('HEADS', false);
    assert.equal(stage.data.verdict, '', '动画结束前不提前触发');
    t.flushAll();
    assert.equal(stage.data.verdict, 'win');
    vm.onClose();
    assert.equal(stage.data.verdict, '');
  } finally { t.restore(); }
});

test('diceroll: D6 _result 设 win, D20 _d20Finish 按 ok 设 win/fail, onClose 清空', () => {
  const comp = loadComponent('pages/playkit/components/playkit-diceroll/index.js');
  const stage = makeStageSpy();
  const vm = makeVm(comp, { show: true, mode: 'd6' }, stage);
  vm._result('掷到 4', 4);
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');

  const vm2 = makeVm(comp, { show: true, mode: 'd20' }, stage);
  vm2._d20Finish({ ok: false });
  assert.equal(stage.data.verdict, 'fail');
  vm2._d20Finish(null);
  assert.equal(stage.data.verdict, '');
  vm2._d20Finish({ ok: true });
  assert.equal(stage.data.verdict, 'win');
  vm2.onClose();
  assert.equal(stage.data.verdict, '');
});

test('predict: settleStatus=1 按 won 设 win/fail, 其他状态/onClose 清空', () => {
  const comp = loadComponent('pages/playkit/components/playkit-predict/index.js');
  const obs = comp.observers['show, settleStatus, settledOption, won, shopAnswers'];
  const stage = makeStageSpy();
  const vm = makeVm(comp, { show: true, settleStatus: 1, won: true, options: [{ key: 'a', label: 'A' }], settledOption: 'a', myOptionKey: 'a' }, stage);
  obs.call(vm, true);
  assert.equal(stage.data.verdict, 'win');
  vm.data.won = false;
  obs.call(vm, true);
  assert.equal(stage.data.verdict, 'fail');
  vm.data.settleStatus = 0;
  obs.call(vm, true);
  assert.equal(stage.data.verdict, '');
  vm.data.settleStatus = 1;
  vm.data.won = true;
  obs.call(vm, true);
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');
});

test('bingo: 连成一线设 win, 清空与 onClose 复位', () => {
  const comp = loadComponent('pages/playkit/components/playkit-bingo/index.js');
  const obs = comp.observers['show, labels, cellSpecs, filledPositions'];
  const stage = makeStageSpy();
  const vm = makeVm(comp, { show: true, labels: [], cellSpecs: [], filledPositions: [0, 1, 2], lineReward: '券' }, stage);
  obs.call(vm, true, []);
  assert.equal(stage.data.verdict, 'win');
  vm.data.filledPositions = [0];
  obs.call(vm, true, []);
  assert.equal(stage.data.verdict, '');
  vm.data.filledPositions = [0, 1, 2];
  obs.call(vm, true, []);
  assert.equal(stage.data.verdict, 'win');
  vm.onClose();
  assert.equal(stage.data.verdict, '');
});
