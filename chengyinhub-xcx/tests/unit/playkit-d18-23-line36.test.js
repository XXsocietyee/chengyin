'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../pages/playkit/components');
const kits = ['scan', 'profile', 'note', 'photocheck', 'objectcard', 'album'];
global.Behavior = value => value;
global.wx = { getDeviceInfo: () => ({ platform: 'devtools' }), getStorageSync: () => '', vibrateShort() {} };
global.getApp = () => ({ getUserID: () => null });
const components = {};
for (const name of [...kits, 'stage']) {
  global.Component = def => { components[name] = def; };
  require(path.join(root, name === 'stage' ? 'play-stage' : 'playkit-' + name, 'index.js'));
}
function instance(name, data, host) {
  const def = components[name];
  const props = Object.fromEntries(Object.entries(def.properties).map(([k, p]) => [k, p.value]));
  const events = [];
  return Object.assign({}, def.methods, {
    data: { ...props, ...structuredClone(def.data), show: true, reducedMotion: true, ...data },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
    selectOwnerComponent: () => host,
    events,
    triggerEvent(event) { events.push(event); },
  });
}
function mount(name, data = {}, flags = {}) {
  const kit = name === 'objectcard' ? { type: 'photocheck', mode: 'CARD' } : { type: name };
  const host = { data: { kit, show: true, ...flags } };
  const vm = instance(name, data, host);
  const stage = instance('stage', { selfResult: true }, vm);
  const set = stage.setData.bind(stage);
  stage.setData = (patch, cb) => {
    set(patch, cb);
    if ('verdict' in patch) {
      components.stage.observers['show, verdict, outcomeRules, couponIssued, medal']
        .call(stage, true, patch.verdict, null, false, null);
    }
  };
  vm.selectComponent = id => id === '#cy-play-stage' ? stage : null;
  const life = components[name].lifetimes;
  life.attached?.call(vm);
  life.ready.call(vm);
  return { vm, stage, detach: () => life.detached.call(vm) };
}
for (const name of kits) {
  test(name + ' 回看只交给同一个台面，继续仅一次', () => {
    const markup = fs.readFileSync(path.join(root, 'playkit-' + name, 'index.wxml'), 'utf8');
    assert.equal((markup.match(/<cy-play-stage\b/g) || []).length, 1);
    assert.match(markup, /<cy-play-stage[^>]*bind:back="(?:onClose|close)"/);
    const { stage, vm, detach } = mount(name, { done: true, passed: true, scanned: true, verdictKind: 'ok' });
    assert.equal(stage.data.resultAction, '继续');
    assert.equal(stage.data.palKind, 'win');
    assert.equal(stage.data.outcomeCard, null);
    stage.onResultTap();
    stage.onResultTap();
    assert.deepEqual(stage.events, ['back']);
    assert.deepEqual(vm.events, []);
    detach();
  });
}
test('D18 半屏等回执，收起后亮结果，过期帧不重复提交', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { vm, stage, detach } = mount('scan', { camLive: true, reducedMotion: false });
  vm.onScan();
  vm.onScan();
  const frame = { currentTarget: { dataset: { sheet: vm.data.sheet } }, detail: { result: String(vm.data.sheet) } };
  vm.onSheetCode(frame);
  vm.onSheetCode(frame);
  assert.deepEqual(vm.events, ['scanned']);
  assert.notEqual(stage.data.verdict, 'win');
  vm.data.scanned = true;
  components.scan.observers['show, scanned'].call(vm, true, true);
  assert.equal(vm.data.scanMatched, true);
  t.mock.timers.tick(600);
  assert.equal(vm.data.sheetIn, false);
  assert.notEqual(stage.data.verdict, 'win');
  t.mock.timers.tick(420);
  assert.equal(stage.data.verdict, 'win');
  assert.equal(vm.data.sheet, 0);
  detach();
});
for (const name of ['profile', 'note']) {
  test(name + ' 空白不提交，连按只提交一次，回执之前不判', () => {
    const { vm, stage, detach } = mount(name, { questions: [{ key: 'field' }] });
    vm.onSubmit();
    assert.deepEqual(vm.events, []);
    assert.equal(vm.data.gres.ok, false);
    if (name === 'profile') vm.data.form.field = name;
    else vm.onPickPreset({ currentTarget: { dataset: { text: name } } });
    vm.onSubmit();
    vm.onSubmit();
    assert.deepEqual(vm.events, ['submit']);
    assert.notEqual(stage.data.verdict, 'win');
    detach();
    for (const flags of [{ inline: true }, { carol: true }]) {
      const embedded = mount(name, {}, flags);
      assert.ok(!embedded.vm.data.fullPlay);
      embedded.detach();
    }
  });
}
for (const name of ['photocheck', 'objectcard']) {
  test(name + ' 降级不冒充通过，跳过须获授权且防连按', () => {
    const { vm, stage, detach } = mount(name, { degraded: true });
    const skip = () => name === 'photocheck' ? vm.onTextConfirm() : vm.onSkip();
    assert.equal(vm.data.fullPlay, true);
    skip();
    assert.deepEqual(vm.events, []);
    vm.data.allowSkip = true;
    skip();
    skip();
    assert.equal(vm.events.length, 1);
    assert.notEqual(stage.data.verdict, 'win');
    detach();
  });
}
test('D22 退回后重试只撤反馈，不触发拍照或上报', () => {
  const { vm, stage, detach } = mount('objectcard');
  vm.setData({ phase: 'retry' });
  vm._syncVerdict();
  assert.equal(stage.data.resultAction, '再试一次');
  assert.equal(stage.data.palKind, 'fail');
  stage.onResultTap();
  stage.onResultTap();
  assert.equal(stage.data.verdict, '');
  assert.deepEqual(vm.events, []);
  assert.deepEqual(stage.events, []);
  detach();
});
test('D23 单张也能完成，最后一张等 600ms，凭证相册必须等回执', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const count of [1, 2]) {
    const { vm, stage, detach } = mount('album', { images: Array.from({ length: count }, () => ({})) });
    vm.onNext();
    vm.onNext();
    assert.equal(vm.data.cur, count - 1);
    t.mock.timers.tick(599);
    assert.notEqual(stage.data.verdict, 'win');
    t.mock.timers.tick(1);
    assert.equal(stage.data.verdict, 'win');
    detach();
  }
  const { vm, stage, detach } = mount('album', { completionEnabled: true, uploaded: true, images: [{}] });
  vm.onNext();
  t.mock.timers.tick(600);
  assert.notEqual(stage.data.verdict, 'win');
  vm.onCta();
  vm.onCta();
  assert.deepEqual(vm.events, ['submit']);
  detach();
});

test('D18–23 原台面先留成绩，成功跑入欢呼，失败只探头', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const name of kits) {
    const { vm, stage, detach } = mount(name);
    const actions = [];
    const pet = { put() {}, act: action => actions.push(action), hop: n => actions.push(n) };
    stage.selectComponent = id => id === '#resultPet' ? pet : null;
    stage.data.reducedMotion = false;
    const outcomes = ['scan', 'photocheck', 'objectcard'].includes(name) ? ['fail', 'win'] : ['win'];
    for (const verdict of outcomes) {
      actions.length = 0;
      if (name === 'objectcard') {
        vm.setData({ phase: verdict === 'win' ? 'info' : 'retry', passed: verdict === 'win' });
        vm._syncVerdict();
      } else vm._setVerdict(verdict);
      t.mock.timers.tick(1099);
      assert.equal(stage.data.palShown, false);
      t.mock.timers.tick(1);
      assert.equal(stage.data.palShown, true);
      t.mock.timers.tick(640);
      t.mock.timers.tick(600);
      assert.deepEqual(actions, verdict === 'win' ? ['walk', 'cheer', 3, 1] : ['sad']);
      stage.onResultTap();
    }
    stage._clearPalTimer();
    detach();
  }
});
