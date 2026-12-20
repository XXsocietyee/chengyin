'use strict';
// z25 真机(theme-pass-1219 REPORT z25 / Q45 / Q47)由 kits 车道转来的几条 P2。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('z25 (a) 分支只有一条(纠正段):不画可勾的选项,直接一颗主按钮写选项原文,点它即确认', () => {
  const wxml = read('pages/playkit/components/playkit-branch/index.wxml');
  assert.match(wxml, /class="br__opts gk-opts \{\{gkAns\}\}" wx:elif="\{\{!isEnd && optCount > 1\}\}"/, '一条时不再出选项行');
  assert.match(wxml, /wx:if="\{\{!isEnd && !ghosts && optCount === 1\}\}" data-i="\{\{0\}\}" bindtap="onPick"[\s\S]*?>\{\{opts\[0\]\.t\}\}<\/view>/);
  assert.match(wxml, /wx:if="\{\{!isEnd && optCount > 1\}\}" bindtap="onConfirm"/, '多条仍是先选后确认');
  // 行为:点这一颗 = onPick(0) → 一条时直接 onConfirm,报 choose
  let def;
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812 }) };
  const file = path.join(ROOT, 'pages/playkit/components/playkit-branch/index.js');
  delete require.cache[file];
  require(file);
  const vm = Object.assign({}, def.methods, { data: Object.assign({ options: [{ id: 'o1', t: '就按齐大爷说的记' }], writable: true }, def.data) });
  vm.setData = (p) => Object.assign(vm.data, p);
  const events = [];
  vm.triggerEvent = (n, d) => events.push([n, d]);
  vm.onPick({ currentTarget: { dataset: { i: 0 } } });
  assert.deepEqual(events, [['choose', { index: 0, optionId: 'o1' }]]);
});
