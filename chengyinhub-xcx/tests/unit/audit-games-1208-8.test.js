'use strict';
// AUDIT-GAMES 1208 · verdict 2(业主 / 主控 2026-12-09 DevTools 截图 verdict-b4-1209.png):
//   选项问答答对收成空条、以物换物对错与开局一样、指认答对一片空白、玩法卡压在雷达行底下。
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
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

test('选项问答内嵌:判定就地标在选项上(台面 self-result,不盖判定屏);没有一行标对就不收起', () => {
  const wxml = read(KIT + 'playkit-qa/index.wxml');
  assert.match(wxml, /self-result="\{\{inline && mode === 'pick'\}\}"/);
  assert.match(wxml, /\{\{won && \(mode !== 'pick' \|\| hasRight\) \? 'qa--won' : ''\}\}/);
  const def = load('qa');
  const inst = { data: { hasRight: false }, setData(p) { Object.assign(this.data, p); } };
  def.observers.optionList.call(inst, [{ state: '' }, { state: 'is-right' }]);
  assert.equal(inst.data.hasRight, true);
  def.observers.optionList.call(inst, [{ state: 'is-on' }]);
  assert.equal(inst.data.hasRight, false);
});

test('以物换物:答对「换到了 目标」+ ✓,答错服务端那句 + ✗(原型 barter api.ok / api.bad)', () => {
  const wxml = read(KIT + 'playkit-barter/index.wxml');
  assert.match(wxml, /class="gres gres--ok" wx:if="\{\{passed\}\}"[\s\S]*?换到了\{\{goalText\}\}/);
  assert.match(wxml, /class="gres gres--bad" wx:elif="\{\{attempts > 0 && \(v\.wrongLine \|\| lastFeedback\)\}\}"[\s\S]*?\{\{v\.wrongLine \|\| lastFeedback\}\}/);
  assert.equal(JSON.parse(read(KIT + 'playkit-barter/index.json')).usingComponents['cy-gk-mark'], '/pages/playkit/components/gk-mark/index');
});

test('指认:有结果(不是 WRONG)就淡入结局整屏,不再只认已知结果种类', () => {
  const def = load('accusation');
  const key = Object.keys(def.observers).find((k) => k.startsWith('outcome, pending, show'));
  const realSet = global.setTimeout; global.setTimeout = (fn) => { fn(); return 0; };
  try {
    const inst = Object.assign({ data: { reducedMotion: true, endOn: false }, setData(p) { Object.assign(this.data, p); }, selectComponent: () => null, _clearEnd() {} }, def.methods);
    def.observers[key].call(inst, 'SOLVED', false, true);
    assert.equal(inst.data.endOn, true);
    inst.data.endOn = false;
    def.observers[key].call(inst, 'SOMETHING_NEW', false, true);
    assert.equal(inst.data.endOn, true, '未知结果也得看得见');
    def.observers[key].call(inst, 'WRONG', false, true);
    assert.equal(inst.data.endOn, false);
  } finally { global.setTimeout = realSet; }
  assert.match(read('scripts/_shot_states.js'), /ok \? \{ outcome: 'SOLVED', outcomeLabel: '指认成立' \}/);
});

test('玩法块落位:量出位置直接滚到卡框顶 ~170px(原型 rd.scrollTo(卡顶 - 偏移)),截图脚本走同一步', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /const KIT_BLOCK_TOP_PX = 138;/);
  assert.match(js, /_settleKitTop\(nodeId\) \{/);
  assert.match(js, /node\.scrollTo\(\{ top, animated: !this\.data\.reducedMotion \}\)/);
  assert.match(js, /this\.setData\(\{ chapterGameAnchor: anchor \}, \(\) => \{ if \(current\(\)\) this\._settleKitTop\(nodeId\); \}\)/);
  assert.match(read('scripts/_shot_states.js'), /p\._settleKitTop\('harness'\)/);
});
