'use strict';
// r17-L01(c2-P0-1「答案永远是 A」):选项顺序由服务端 qaDisplayOrder 决定,客户端原样渲染。
// 两层映射(playkit-questo.qaOptions → playkit-qa buildOptions)都不许排序 / 洗牌;A–D 字母按下发位置给,判定只认 id。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const QA = 'pages/playkit/components/playkit-qa/index.js';
const OBS = 'show, options, mode, multi, passed, finished, judge, lastOptionId, lastOptionIds, feedbackText, feedbackImages, sessionId, nodeId';

function loadComponent() {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, QA);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

// 服务端洗过的一份:正确项(opt_1)在第三格
const SERVER = [
  { id: 'opt_3', label: '清道光年间' },
  { id: 'opt_4', label: '南宋末年' },
  { id: 'opt_1', label: '明洪武二十七年' },
  { id: 'opt_2', label: '清乾隆年间' },
];

for (const rel of ['pages/play/utils/playkit-questo.js']) { // 减包 size-h:选项映射只在 pages/play 算好传进来,playkit 那份副本不带 qaOptions
  test(`${rel} qaOptions 保持服务端顺序`, () => {
    const { qaOptions } = require(path.join(ROOT, rel));
    assert.deepEqual(qaOptions(SERVER, () => '').map((o) => o.id), ['opt_3', 'opt_4', 'opt_1', 'opt_2']);
  });
}

test('playkit-qa 按下发顺序排行,字母按位置,id 原样带着', () => {
  const def = loadComponent();
  const { qaOptions } = require(path.join(ROOT, 'pages/play/utils/playkit-questo.js'));
  const options = qaOptions(SERVER, () => '');
  const c = Object.assign({
    data: Object.assign({}, def.data, { show: true, options, mode: 'pick', judge: true, multi: false, inline: true, attempts: 0, maxTries: 0 }),
    setData(p) { Object.assign(this.data, p); },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
  def.observers[OBS].call(c, true, options, 'pick', false, false, false);
  assert.deepEqual(c.data.optionList.map((o) => o.id), ['opt_3', 'opt_4', 'opt_1', 'opt_2']);
  assert.deepEqual(c.data.optionList.map((o) => o.key), ['A', 'B', 'C', 'D']);
});

test('选项映射源码里没有排序 / 洗牌(洗牌只允许字符池 poolShuffle)', () => {
  for (const rel of [QA, 'pages/playkit/utils/playkit-questo.js', 'pages/play/utils/playkit-questo.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/options[^\n]*\.(sort|reverse)\(/.test(src), rel);
  }
});
