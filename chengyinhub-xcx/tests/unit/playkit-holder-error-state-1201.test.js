'use strict';
// A-07(12-01 验收):无参直开 pages/playkit/index/index 是全黑页、无路可回。
// 占位页必须原地画标准错误态(cy-error)并给「返回」:有上一页回上一页,栈底 reLaunch 首页;onLoad 不再自动跳走。
const test = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const DIR = 'pages/playkit/index/';
const read = (f) => zhSource(path.join(ROOT, DIR + f));

function load(stackDepth) {
  const calls = [];
  let def;
  const saved = { Page: global.Page, wx: global.wx, getCurrentPages: global.getCurrentPages };
  global.Page = (c) => { def = c; };
  global.getCurrentPages = () => new Array(stackDepth).fill({});
  global.wx = {
    reLaunch: (o) => calls.push(['reLaunch', o.url]),
    navigateBack: (o) => calls.push(['navigateBack', o.delta]),
  };
  try {
    const file = require.resolve(path.join(ROOT, DIR + 'index.js'));
    delete require.cache[file];
    require(file);
    def.setData = (patch) => { def.data = Object.assign({}, def.data, patch); }; // 真页面有 setData(i18n.attach 写 L)
    if (def.onLoad) def.onLoad({});
    const afterLoad = calls.length;
    def.onBack();
    return { calls, afterLoad };
  } finally {
    global.Page = saved.Page;
    global.wx = saved.wx;
    global.getCurrentPages = saved.getCurrentPages;
  }
}

test('playkit 占位页:标准错误态 + 返回', () => {
  const wxml = read('index.wxml');
  assert.match(wxml, /<cy-error\b[^>]*\bfill\b[^>]*retry="返回"[^>]*bind:retry="onBack"/);
  assert.equal(JSON.parse(read('index.json')).usingComponents['cy-error'], '/components/cy/error/index');
});

test('onLoad 不自动跳走;返回:栈底回首页,有上一页就回上一页', () => {
  const bottom = load(1);
  assert.equal(bottom.afterLoad, 0);
  assert.deepEqual(bottom.calls, [['reLaunch', '/pages/index/index']]);
  const stacked = load(2);
  assert.deepEqual(stacked.calls, [['navigateBack', 1]]);
});
