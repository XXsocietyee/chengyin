'use strict';
// lead 2026-12-10 P0:故事流里的选项题(爷爷的画 / 抢稿 / 替身 …)真机上一条选项都没有 —— 页面 playKit.kit.options 是 4 条 { id, t }。
// 组件把 options 放宽成任意类型并统一规整(真机按 Array 校验不过会重置成 []),挂上后发现「打开着、属性里有、列表空」再排一遍。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const QA = 'pages/playkit/components/playkit-qa/index.js';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function load() {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, QA);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
const OBS = 'show, options, mode, multi, passed, finished, judge, lastOptionId, lastOptionIds, feedbackText, feedbackImages, sessionId, nodeId';
const FOUR = [{ id: 'opt_1', t: '皇帝仪仗专用，百姓日常走两侧廊道' }, { id: 'opt_2', t: '专门用来赛马和踢蹴鞠的球场' }, { id: 'opt_3', t: '下雨天用来停放西湖画舫的干船坞' }, { id: 'opt_4', t: '谁早上起得最早谁先走中间' }];

function inst(def, data) {
  const c = Object.assign({
    data: Object.assign({}, def.data, { mode: 'pick', judge: true, multi: false, inline: true, sessionId: '9914', nodeId: '99140111', lead: '想想“御街”里这个“御”字的讲究', attempts: 0, maxTries: 0 }, data),
    setData(p) {
      Object.assign(this.data, p);
      // 真机:写属性会触发监听它的观察器
      if ('options' in p) def.observers[OBS].call(this, this.data.show, this.data.options, this.data.mode, this.data.multi, this.data.passed, this.data.finished);
    },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
  return c;
}

test('故事流选项题(爷爷的画 第一题的形状):打开就排出 4 行,确认钮在', () => {
  const def = load();
  const c = inst(def, { show: true, options: FOUR });
  def.observers[OBS].call(c, true, FOUR, 'pick', false, false, false);
  assert.equal(c.data.optionList.length, 4);
  assert.deepEqual(c.data.optionList.map((o) => o.id), ['opt_1', 'opt_2', 'opt_3', 'opt_4']);
  assert.equal(c.data.optionList[0].t, FOUR[0].t);
  assert.equal(c.data.ctaLabel, '确认');
});

test('选项以类数组对象 { 0: …, 1: … } 进来也排出 4 行(按下标顺序)', () => {
  const def = load();
  const like = { 2: FOUR[2], 0: FOUR[0], 3: FOUR[3], 1: FOUR[1] };
  const c = inst(def, { show: true, options: like });
  def.observers[OBS].call(c, true, like, 'pick', false, false, false);
  assert.deepEqual(c.data.optionList.map((o) => o.id), ['opt_1', 'opt_2', 'opt_3', 'opt_4']);
});

test('挂上后自检:打开着、属性里有 4 条、列表却是空的 → 再排一遍;已经排好 / 没打开 / 不是选项题都不动', () => {
  const def = load();
  const c = inst(def, { show: true, options: FOUR, optionList: [] });
  def.lifetimes.ready.call(c);
  assert.equal(c.data.optionList.length, 4);
  const calls = [];
  const quiet = (data) => Object.assign(inst(def, data), { setData(p) { calls.push(p); } });
  def.lifetimes.ready.call(quiet({ show: true, options: FOUR, optionList: [{ id: 'x' }] }));
  def.lifetimes.ready.call(quiet({ show: false, options: FOUR, optionList: [] }));
  def.lifetimes.ready.call(quiet({ show: true, mode: 'type', options: FOUR, optionList: [] }));
  assert.deepEqual(calls, []);
});

test('绑定链:故事流内嵌那份 cy-playkit 带 kit + inline,分发器把 kit.options 交给选项题;属性不再按 Array 校验', () => {
  const page = read('pages/play/index.wxml');
  assert.match(page, /<cy-playkit wx:else id="inlineKit-\{\{item\.nodeId\}\}" modern="\{\{modern\}\}" dice="\{\{dice\.on && !carol && !isPreview && !isMock\}\}" reduced="\{\{reducedMotion\}\}" kit="\{\{playKit\.kit\}\}" show="\{\{!\(playKit\.show && !playKit\.pop\)\}\}" inline="\{\{true\}\}"/);
  const disp = read('pages/playkit/components/playkit/index.wxml');
  assert.match(disp, /<cy-playkit-qa class="kit-piece" art="\{\{art\}\}" wx:elif="\{\{kit\.type === 'qa' && kit\.mode !== 'shot'\}\}"[\s\S]*?options="\{\{kit\.options\}\}"/);
  assert.match(read(QA), /options: \{ type: null, value: \[\] \},/);
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml');
  assert.match(wxml, /<view class="qa__opt gk-opt [^"]*"\s+wx:for="\{\{optionList\}\}" wx:key="k"/);
});
