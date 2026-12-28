'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pickPlayKit, serverPayload, serverAction } = require('../../pages/play/utils/playkit-view');
const { buildPreviewKit, buildSampleKit } = require('../../pages/publish/utils/publish/advanced-game-preview');
const dir = type => path.resolve(__dirname, '../../pages/playkit/components/playkit-' + type);

function mount(t, type, extra) {
  let def;
  const events = [], buzz = [];
  const saved = { Component: global.Component, Behavior: global.Behavior, wx: global.wx };
  t.after(() => Object.assign(global, saved));
  global.Component = c => { def = c; };
  global.Behavior = b => b;
  global.wx = { vibrateShort: p => buzz.push(p.type) };
  const file = require.resolve(dir(type) + '/index.js');
  delete require.cache[file];
  require(file);
  const stage = { data: { verdict: '' }, setData(p) { Object.assign(this.data, p); } };
  const vm = Object.assign({
    data: { ...def.data, show: true, reducedMotion: false, gkInl: false, ...extra },
    selectOwnerComponent: () => ({ data: {} }),
    selectComponent: () => stage,
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); },
    triggerEvent(type, detail) { events.push({ type, detail }); },
  }, def.methods);
  def.lifetimes.attached.call(vm);
  const watch = keys => def.observers[keys].apply(vm, keys.split(', ').map(k => vm.data[k]));
  return { vm, def, events, watch, stage, buzz };
}

test('D07 三张卡不轮转，长标签、倍率和换选保留，确认只交一次', t => {
  const options = Array.from({ length: 3 }, (_, i) => ({
    key: String(i), label: String(i).repeat(35), meta: String(i + 1),
  }));
  const { vm, events } = mount(t, 'predict', { options });
  vm._paint();
  assert.equal(vm._spinTimer, undefined);
  for (const [i, opt] of options.entries()) {
    assert.equal(vm.data.cards[i].label, opt.label);
    assert.equal(vm.data.cards[i].meta, opt.meta);
    vm.onPick({ currentTarget: { dataset: { i } } });
    assert.equal(vm.data.picked, i);
  }
  assert.equal(events.length, 0);
  vm.onCommit();
  vm.onCommit();
  assert.deepEqual(events, [{ type: 'submit', detail: { index: 2, key: options[2].key } }]);
  vm.onClose();
  const css = fs.readFileSync(dir('predict') + '/index.wxss', 'utf8');
  assert.match(css, /\.pd__arc--three \.pd__card\s*\{[^}]*flex: 1;[^}]*height: auto;/);
  assert.match(css, /\.pd__arc--three \.pd__face\s*\{[^}]*height: auto;/);
});

test('D08 发布预览和故事页转发同一目标、时限和标题；默认试玩另算', t => {
  const { vm, watch } = mount(t, 'ballshake');
  for (const [goal, timed, seconds] of [[10, true, 20], [7, true, 16], [9, false, 0]]) {
    const kicker = '撞够 ' + goal + ' 次' + (timed ? '，' + seconds + ' 秒内撞满' : '');
    const ballShake = { enabled: true, goal, timed, seconds, kicker };
    const kit = pickPlayKit({ version: 1, playKit: { ballShake } }, Date.now());
    for (const k of [kit, buildPreviewKit({ ballShake })]) {
      assert.equal(k.type, 'ballshake');
      assert.equal(k.goal, goal);
      assert.equal(k.timed, timed);
      if (timed) assert.equal(k.seconds, seconds);
      assert.equal(k.kicker, kicker);
      vm.setData(k);
      watch('kicker');
      assert.equal(vm.data.caption, '');
    }
  }
  vm.setData({ kicker: '向左，撞够 7 次' });
  watch('kicker');
  assert.equal(vm.data.caption, '向左');
  const sample = buildSampleKit('ballShake');
  assert.equal(sample.goal, 30);
  assert.equal(sample.timed, false);
  const w = fs.readFileSync(dir('ballshake') + '/index.wxml', 'utf8');
  assert.match(w, /limit-seconds="{{timed \? seconds : 0}}"/);
  assert.match(w, /{{seconds}} 秒内撞满/);
});

function sign(t, extra) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const inst = mount(t, 'dailysign', { claimed: false, printed: true, torn: true, writing: true, ...extra });
  const { vm, watch } = inst;
  vm.createSelectorQuery = () => ({
    select() { return this; }, boundingClientRect() { return this; },
    exec(done) {
      done([{ left: 20, top: 100, width: 300, height: 300 },
        { left: 158, top: 396, width: 40, height: 8 }]);
    },
  });
  watch('show, full, torn, writing, claimed');
  return inst;
}

const touch = (clientX, clientY) => ({ touches: [{ clientX, clientY }] });

test('D11 拖进槽，半张以后才收窄，轻震一次，回执之前不完成', t => {
  const { vm, events, buzz, watch, stage } = sign(t);
  vm.onMailStart(touch(170, 180));
  vm.onMailMove(touch(178, 398));
  assert.equal(vm.data.armed, true);
  vm.onMailEnd({});
  vm.onAccept();
  assert.match(vm.data.letterStyle, /translate\(8px,198px\) scale\(0.68,0.68\)/);
  t.mock.timers.tick(180);
  assert.match(vm.data.letterStyle, /translate\(8px,310px\) scale\(0.12,0.68\)/);
  assert.equal(events.length, 0);
  t.mock.timers.tick(180);
  vm.onAccept();
  assert.deepEqual(buzz, ['light']);
  assert.deepEqual(events, [{ type: 'accept', detail: {} }]);
  assert.equal(serverAction('dailysign', 'accept'), 'CLAIM_DAILY_SIGN');
  assert.deepEqual(serverPayload('dailysign', 'accept', events[0].detail), {});
  assert.equal(stage.data.verdict, '');
  vm.setData({ claimed: true });
  watch('claimed');
  watch('show, full, torn, writing, claimed');
  watch('show, claimed');
  assert.equal(stage.data.verdict, 'win');
  vm.onAccept();
  assert.deepEqual(buzz, ['light']);
  assert.equal(events.length, 1);
});

test('D11 中断、拖偏、离开页面都不能提交', t => {
  const { vm, def, events } = sign(t);
  vm.onMailStart(touch(170, 160));
  vm.onMailMove(touch(170, 400));
  vm.onMailCancel();
  vm.onMailEnd({});
  vm.onMailStart(touch(170, 160));
  vm.onMailMove(touch(40, 398));
  vm.onMailEnd({});
  assert.equal(vm.data.posting, false);
  vm.onAccept();
  def.pageLifetimes.hide.call(vm);
  t.mock.timers.tick(1000);
  assert.equal(vm.data.posting, false);
  vm.onAccept();
  def.lifetimes.detached.call(vm);
  t.mock.timers.tick(1000);
  assert.equal(events.length, 0);
});

test('D11 按钮与拖动共用提交，失败恢复，超时不自动重发', t => {
  const { vm, watch, events } = sign(t);
  const press = () => {
    vm.onAccept();
    vm.onAccept();
    for (const ms of [190, 290, 290]) t.mock.timers.tick(ms);
  };
  press();
  assert.equal(events.length, 1);
  watch('claimed');
  assert.equal(vm.data.posting, false);
  press();
  t.mock.timers.tick(8001);
  assert.equal(vm.data.posting, false);
  assert.equal(events.length, 2);
});

test('D11 减动直接投递，回看不重投', t => {
  const { vm, watch, events, buzz } = sign(t, { reducedMotion: true });
  vm.onAccept();
  assert.equal(events.length, 1);
  assert.deepEqual(buzz, []);
  vm.setData({ claimed: true });
  watch('claimed');
  watch('show, full, torn, writing, claimed');
  assert.equal(vm.data.mail, false);
  vm.onAccept();
  assert.equal(events.length, 1);
});

test('D11 撕票取消不撕断，重复点按只撕一次，有签文须先揭示', t => {
  const { vm, watch, events } = sign(t, { torn: false, writing: false, noLine: false });
  vm.onPaperStart(touch(100, 80));
  vm.onPaperMove(touch(100, 200));
  vm.onPaperCancel();
  vm.onPaperEnd();
  t.mock.timers.tick(300);
  assert.equal(vm.data.torn, false);
  vm.onTearTap();
  vm.onTearTap();
  t.mock.timers.tick(280);
  assert.equal(vm.data.torn, true);
  watch('show, full, torn, writing, claimed');
  assert.equal(vm.data.mail, false);
  vm.onAccept();
  vm.onReveal();
  watch('show, full, torn, writing, claimed');
  assert.equal(vm.data.mail, true);
  assert.equal(events.length, 0);
});
