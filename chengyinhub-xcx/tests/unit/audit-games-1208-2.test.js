'use strict';
// AUDIT-GAMES 1208 · 第 2 组(互动):相册 / 指认 / 留言 / 作品命名 / 九宫格。docs/handoff/proto-parity-1208/AUDIT-GAMES.md 摘要 #1。
const { test } = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => zhSource(path.join(ROOT, p));
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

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

test('相册 / 指认 / 留言 / 作品命名的 WXML 不读 .length', () => {
  for (const f of ['playkit-album/index.wxml', 'playkit-accusation/index.wxml', 'playkit-note/index.wxml', 'playkit-diyname/body.wxml']) {
    assert.ok(!/\.length/.test(strip(read(KIT + f))), f + ' 里还有 .length');
  }
});

test('相册:{0:…} 形状的照片也能数出张数、翻页', () => {
  const def = load('album');
  const { inst } = mount(def, { images: { 0: 'a.jpg', 1: 'b.jpg', 2: 'c.jpg' }, cur: 0 });
  def.properties.images.observer.call(inst, inst.data.images);
  assert.equal(inst.data.count, 3);
  inst.onPrev();
  assert.equal(inst.data.cur, 2);
});

test('指认:嫌疑人 / 线索数在 JS 里算好;点遮罩收起两种弹层(原型 popup 背板可关)', () => {
  const def = load('accusation');
  const { inst } = mount(def, { cur: 0 });
  def.observers['show, suspectList'].call(inst, true, { 0: { id: 'a', name: '甲' }, 1: { id: 'b', name: '乙' } });
  assert.equal(inst.data.susCount, 2);
  def.observers.clues.call(inst, [{ id: 'c1', name: '线索' }]);
  assert.equal(inst.data.pinCount, 1);
  const wxml = read(KIT + 'playkit-accusation/index.wxml');
  assert.match(wxml, /class="ac-cf__mask ac-scrim" bindtap="onConfirmCancel" hover-class="none" aria-role="button" aria-label="再想想"/);
  assert.match(wxml, /class="ac-cf__mask ac-scrim" bindtap="onCloseClue" hover-class="none" aria-role="button" aria-label="收起线索"/);
});

test('留言:交上去的是去掉首尾空格的那句(原型 ta.value.trim())', () => {
  const def = load('note');
  const { inst, events } = mount(def, { show: true, text: '  慢一点走  ', done: false });
  inst.onSubmit();
  assert.deepEqual(events.filter((e) => e.name === 'submit').map((e) => e.detail), [{ text: '慢一点走' }]);
});

test('作品命名:只有空格不算起了名,按钮不亮也不交;交的是去空格后的名字', () => {
  const def = load('diyname');
  const blank = mount(def, { value: '   ' });
  def.properties.value.observer.call(blank.inst, '   ');
  assert.equal(blank.inst.data.hasName, false);
  blank.inst.onSubmit();
  assert.equal(blank.events.length, 0);
  const ok = mount(def, { value: ' 夜行者 ' });
  ok.inst.onSubmit();
  assert.deepEqual(ok.events.filter((e) => e.name === 'submit').map((e) => e.detail), [{ value: '夜行者' }]);
  assert.match(read(KIT + 'playkit-diyname/body.wxml'), /hasName && !submitting/);
});

test('九宫格:已点亮的格子以 {0:…} 进来也认', () => {
  assert.match(read(KIT + 'playkit-bingo/index.js'), /toList\(filledPositions\)\.indexOf\(i\) >= 0/);
});
