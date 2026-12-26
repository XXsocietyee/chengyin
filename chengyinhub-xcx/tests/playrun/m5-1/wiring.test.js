'use strict';
// index.js 的接线自测：假的 Component 宿主。node tests/playrun/m5-1/wiring.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { fakeCanvas } = require('./fake-canvas.js');

const DIR = path.resolve(__dirname, '../../../pages/playrun/components/q-spell');
const contract = require('../../../pages/playrun/components/q-shell/contract.js');
const KIT = { type: 'qa', mode: 'type', prompt: 't', letterPool: { chars: ['渡', '口', '山', '头'], answerLength: 2 } };
const EX = { run: { enabled: true, judge: null }, stop: 1 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZED = /width:[1-9]\d*(\.\d+)?px;height:[1-9]/;   // 手机上没有大小的画布取不到节点，网页取得到
const calm = { seq: 0, ok: false, all: false, wrong: null, fail: 0 };

let def = null;
let live = [];
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://x.png' }) };
global.Component = (d) => { def = d; };
require(path.join(DIR, 'index.js'));

function mount(props) {
  const data = JSON.parse(JSON.stringify(def.data));
  Object.keys(def.properties).forEach((k) => { data[k] = def.properties[k].value; });
  const me = Object.assign({ data, events: [], canvas0: fakeCanvas(1, 1) }, def.methods);
  me.triggerEvent = (n, d) => me.events.push([n, d]);
  me.setData = (p, cb) => {
    Object.assign(me.data, p);
    Object.keys(def.observers).forEach((k) => { const f = k.split(',').map((x) => x.trim()); if (f.some((x) => x in p)) def.observers[k].apply(me, f.map((x) => me.data[x])); });
    if (cb) cb();
  };
  me.createSelectorQuery = () => { let node = false; const q = { select: () => q, fields: () => { node = true; return q; }, boundingClientRect: (fn) => { fn({ left: 0, top: 0 }); return q; }, exec: (fn) => fn && setTimeout(() => fn([node ? { node: SIZED.test(me.data.canvas) ? me.canvas0 : null, width: 1, height: 1 } : null]), 0) }; return q; };
  Object.assign(me.data, props);
  live.push(me);
  def.lifetimes.ready.call(me);
  return me;
}

test.afterEach(() => { live.forEach((m) => def.lifetimes.detached.call(m)); live = []; });
const names = (me, n) => me.events.filter((e) => e[0] === n).map((e) => e[1]);
const base = (o) => Object.assign({ show: true, look: 'survival', data: contract.question(KIT, 'survival', EX), area: { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 }, phase: 'play', receipt: calm }, o);
const drive = (me) => { me.play.tiles.tap(0); me.play.tiles.tap(3); };

test('找画布以前就给了大小：手机上不会空着，也不报 dead', async () => {
  const me = mount(base());
  await sleep(300);
  assert.equal(names(me, 'dead').length, 0);
  assert.ok(me.play && me.play.ok);
  assert.ok(me.data.tiles.length);
});

test('拿不到 webgl 换二维画布，点按就能交出去', async () => {
  const me = mount(base());
  await sleep(300);
  assert.equal(me.data.webgl, false);
  assert.ok(me.play && me.play.ok);
  assert.equal(me.data.tiles.length, 4);
  assert.match(me.data.canvas, /width:390px/);
  drive(me);
  me.onGap({ currentTarget: { dataset: { k: 0 } } });
  await sleep(1300);
  assert.deepEqual(names(me, 'answer'), [{ answer: { picks: { 0: '渡', 1: '头' } } }]);
  def.lifetimes.detached.call(me);
  assert.equal(me.play, null);
});

test('错的回执和版面变化同一次到：照样演错、发 settle，字回到下面，不自己再交', async () => {
  const me = mount(base());
  await sleep(300);
  drive(me);
  me.onGap({ currentTarget: { dataset: { k: 0 } } });
  await sleep(1300);
  me.setData({ phase: 'judging' });
  me.setData({ phase: 'wrong', receipt: Object.assign({}, calm, { seq: 1, wrong: ['1'] }), area: { w: 390, h: 844, top: 260, bottom: 804, dpr: 2 } });
  await sleep(2600);
  assert.deepEqual(names(me, 'settle'), [{ seq: 1 }]);
  assert.deepEqual(me.play.model.picks(), {}, '业主 12-26：判错以后字自己回到下面');
  assert.equal(names(me, 'answer').length, 1, '同一份错的不能自己再交一次');
  def.lifetimes.detached.call(me);
});

test('放好没摸就转屏：字还在，不替玩家交', async () => {
  const me = mount(base());
  await sleep(300);
  drive(me);
  me.setData({ area: { w: 430, h: 932, top: 230, bottom: 892, dpr: 2 } });
  await sleep(2000);
  assert.deepEqual(me.play.model.picks(), { 0: '渡', 1: '头' });
  assert.equal(names(me, 'answer').length, 0);
  me.setData({ data: { 0: 1 } }); // 页面按路径更新时数组会变样，坏数据收场不报错
  assert.equal(me.play, null);
});
