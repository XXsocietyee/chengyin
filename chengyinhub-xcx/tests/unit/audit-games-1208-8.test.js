'use strict';
// AUDIT-GAMES 1208 · verdict 2(业主 / 主控 2026-12-09 DevTools 截图 verdict-b4-1209.png):
//   选项问答答对收成空条、以物换物对错与开局一样、指认答对一片空白。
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
  // VERDICT 1210-3:判错那一句(v.wrongLine || lastFeedback)经 gk-result.bad 放进 gres,2.2s 淡、2.7s 收
  assert.match(wxml, /class="gres gres--bad \{\{gres\.fade \? 'gres--fade' : ''\}\}" wx:elif="\{\{gres && !gres\.ok\}\}"[\s\S]*?\{\{gres\.t\}\}/);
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
  // harness-fixtures2-1210:线上 OUTCOME_LABEL.SOLVED = 正常结案(playkit-questo),terminal / screen 一起给
  assert.match(read('scripts/_shot_states.js'), /ok \? \{ outcome: 'SOLVED', outcomeLabel: '正常结案', terminal: true, screen: \[\] \}/);
});
// 玩法卡落位归主控 #234(pages/play/utils/kit-aim.js),这里只管判定
