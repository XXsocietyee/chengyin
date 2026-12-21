'use strict';
// z25 自由探索(mode 2)卡包首屏性能:发牌每拍只传一个计数,不再整表重建 seatTiles
// (官方 setData 指引:只传发生变化的数据;连续 setData 尽量合并)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const js = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8');
const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8');

function markTile() {
  const src = js.slice(js.indexOf('  _markTile(i, flag) {'), js.indexOf('  /** 已核销环:'));
  return new Function('return {' + src + '}')()._markTile;
}

test('z25: each deal beat sends one number, never the whole seatTiles list', () => {
  const fn = markTile();
  const sent = [];
  const page = { data: { dealFly: 0, dealLand: 0, seatTiles: [{}, {}, {}] }, setData(p) { sent.push(p); Object.assign(this.data, p); } };
  [[0, 'fly'], [1, 'fly'], [0, 'land'], [2, 'fly'], [1, 'land'], [2, 'land']].forEach(([i, f]) => fn.call(page, i, f));
  assert.deepEqual(sent, [{ dealFly: 1 }, { dealFly: 2 }, { dealLand: 1 }, { dealFly: 3 }, { dealLand: 2 }, { dealLand: 3 }]);
  assert.ok(sent.every((p) => !('seatTiles' in p)));
  fn.call(page, 0, 'fly');
  assert.equal(sent.length, 6, 'a stale beat does not move the counter back or send again');
});

test('z25: tiles read the counters; reset clears them; head-in and sink go out in one setData', () => {
  assert.match(wxml, /\{\{index < dealFly \? 'is-flying' : ''\}\} \{\{index < dealLand \|\| packOpen \? 'is-dealt' : ''\}\}/);
  assert.doesNotMatch(wxml, /item\.fly|item\.land/);
  const reset = js.slice(js.indexOf('  _resetPackFx() {'), js.indexOf('  openPack() {'));
  assert.match(reset, /dealFly: 0, dealLand: 0/);
  assert.doesNotMatch(reset, /seatTiles/);
  assert.match(js, /this\.setData\(\{ headIn: true, packSink: true \}\);/);
  assert.match(js, /if \(tile && idx < this\.data\.dealFly && !\(idx < this\.data\.dealLand\) && !this\.data\.packOpen\) return;/);
});
