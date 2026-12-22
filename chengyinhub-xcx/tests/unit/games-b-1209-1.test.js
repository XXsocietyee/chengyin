'use strict';
// GAMES-B 1209 · 第 1 组:翻卡 / 建档 / 拍物成卡 / 每日一签。docs/handoff/proto-parity-1208/AUDIT-GAMES.md lane B。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function load(kit) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b;
  global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function mount(def, props) {
  const events = [];
  const inst = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: true }, props),
    setData(p) { Object.assign(this.data, p); }, triggerEvent(name, detail) { events.push({ name, detail }); },
    selectComponent: () => null }, def.methods);
  return { inst, events };
}

test('翻卡:抽卡请求失败 → 点中的那张收回,可以再点;页面把 DRAW 失败计入 failureSeq', () => {
  const def = load('random');
  const { inst, events } = mount(def, { show: true, cards: [], drawn: [], drawCount: 3 });
  def.observers['show, cards, drawn, drawCount'].call(inst, true);
  inst.onPick({ currentTarget: { dataset: { di: 1 } } });
  assert.equal(inst.data.picked, 1);
  def.properties.failureSeq.observer.call(inst, 1);
  assert.equal(inst.data.picked, -1);
  inst.onPick({ currentTarget: { dataset: { di: 2 } } });
  assert.equal(events.filter((e) => e.name === 'draw').length, 2);
  // master 已有组件侧的 failureSeq;页面要真的在 DRAW 失败时 +1,否则这条恢复永远不触发
  // z49 Q107d:放开表搬到 playkit-view.js retryableKitSubmit
  assert.equal(require('../../pages/play/utils/playkit-view.js').retryableKitSubmit('DRAW', { type: 'random' }), true);
  assert.match(read('pages/play/index.js'), /const retryableSubmit = retryableKitSubmit\(action, kit\);/);
});

test('建档:连点两下只交一次;头像被拒给「去设置」引导', () => {
  const def = load('profile');
  const { inst, events } = mount(def, { show: true, done: false, questions: [{ key: 'n', kind: 'text' }], form: { n: '阿城' }, avatar: {} });
  inst.onSubmit();
  inst.onSubmit();
  assert.equal(events.filter((e) => e.name === 'submit').length, 1);
  clearTimeout(inst._sendGuard);
  assert.match(read(KIT + 'playkit-profile/index.js'), /fail: \(err\) => \{ mediaDenied\.guideIfDenied\(err\); \}/);
});

test('拍物成卡:卡下要求读作者的 shotNote(原型 d.req ||);相册被拒给引导', () => {
  assert.ok(!/oc__req--top/.test(read(KIT + 'playkit-objectcard/index.wxml')), '业主 12-12:取景是弹窗,卡外不写要求');
  assert.match(read(KIT + 'playkit/index.wxml'), /preview="\{\{kit\.preview\}\}" shot-note="\{\{kit\.shotNote\}\}"/);
  assert.match(read(KIT + 'playkit-objectcard/index.js'), /mediaDenied\.guideIfDenied\(err\)/);
});

test('每日一签:收下之后主按钮是「继续」(原型 api.ok + 继续);存相册被拒走同一张引导', () => {
  const wxml = read(KIT + 'playkit-dailysign/index.wxml');
  assert.match(wxml, /\{\{claimed \? '继续' : '收下这张签'\}\}/);
  assert.ok(!/'出发'/.test(wxml));
  const js = read(KIT + 'playkit-dailysign/index.js');
  assert.match(js, /r === 'denied'\) \{ mediaDenied\.guideIfDenied/);
  assert.ok(!/wx\.openSetting\(\{\}\)/.test(js));
});
