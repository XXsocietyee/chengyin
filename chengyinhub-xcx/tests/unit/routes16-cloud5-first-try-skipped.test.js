'use strict';
// routes16 cloud-3 审查 P2-3:纪念卡「一次答对」不得把跳过的站(帮助面板跳过 / 传感器站跳过)算进去。
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const resumePath = require.resolve('../../pages/play/utils/story-resume.js');
const store = {};
require.cache[resumePath] = { id: resumePath, filename: resumePath, loaded: true,
  exports: { read: () => Object.assign({}, store), patch: (scope, p) => Object.assign(store, p) } };
global.wx = global.wx || { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) };
const fly = require(path.join(__dirname, '../../pages/play/utils/play-fly.js'));

function page(kit, nodes) {
  const m = fly.methods();
  const p = Object.assign({ data: { playKit: { kit }, nodes: nodes || [] }, _runSessionScope: () => ({}) }, m);
  p._kit = function () { return (this.data.playKit && this.data.playKit.kit) || {}; };
  return p;
}

test('一次过关的站记进 firsts', () => {
  for (const k of Object.keys(store)) delete store[k];
  page({ attempts: 1 })._noteFirstTry({ nodeId: 1 });
  assert.deepStrictEqual(store.firsts, ['1']);
});

test('跳过的站即使被 ready 记进 firsts,纪念卡也不算一次答对(completionMode SKIPPED / skipped)', () => {
  for (const k of Object.keys(store)) delete store[k];
  page({ attempts: 0 })._noteFirstTry({ nodeId: 2 });   // 帮助面板 / 传感器站跳过:attempts 0、无提示,照样触发 ready
  store.firsts = ['1'].concat(store.firsts);
  const nodes = [{ nodeId: 1 }, { nodeId: 2, completionMode: 'SKIPPED' }, { nodeId: 3, puzzleScore: 100 }, { nodeId: 4, puzzleScore: 100, completionMode: 'skipped' }, { nodeId: 5, skipped: true, puzzleScore: 100 }];
  assert.strictEqual(page({}, nodes)._firstTryCount(), 2);
});

test('负控:没跳过的满分站与一次过关站照算', () => {
  for (const k of Object.keys(store)) delete store[k];
  store.firsts = ['1'];
  assert.strictEqual(page({}, [{ nodeId: 1, completionMode: 'SOLVED' }, { nodeId: 3, puzzleScore: 100 }])._firstTryCount(), 2);
});
