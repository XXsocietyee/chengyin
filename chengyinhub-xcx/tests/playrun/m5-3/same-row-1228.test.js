'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createModel } = require('../../../pages/playrun/components/q-match/engine/model');

let component;
global.Behavior = b => b;
global.Component = c => { component = c; };
require('../../../pages/playrun/components/q-match/index');
delete global.Component;
delete global.Behavior;

function open(mat, step, kept = {}) {
  const sent = [], ready = [];
  const rows = n => Array.from({ length: n }, (_, i) => ({ label: String(i) }));
  const c = Object.assign({
    on: true, top: 0, data: { data: { modern: true, step, left: rows(2), right: rows(3) } },
    setData(d) { Object.assign(this.data, d); },
    triggerEvent(name, d) { if (name === 'step') ready.push(d.ready); }
  }, component.methods);
  const m = createModel({
    mat, step: 'draft', N: 2, SN: 3, H: 80, xs: 180, sw: 326, dice: step, reduced: step,
    kick() {}, busy() {}, feel() {}, count() {}, settle() {}, moved: () => c.names(),
    bite: (k, i) => sent.push([[k, i]]), all: pairs => sent.push(pairs)
  });
  c.r = { m, y: 0, boxes: () => ({ left: [], right: [] }) };
  m.restore(kept);
  for (let i = 1; i <= 100; i++) m.step(.016, i * .016);
  function touch(method, row, left = false) {
    const t = { identifier: 1, clientX: left ? 90 : 255, clientY: row * 80 + 40 };
    c[method]({ changedTouches: [t], touches: method === 'onUp' ? [] : [t] });
  }
  function tap(row, left) { touch('onDown', row, left); touch('onUp', row, left); }
  return { c, m, sent, touch, tap, ready: () => ready.at(-1) };
}

for (const mat of ['paper', 'survival', 'stardust', 'cyber']) {
  for (const step of [false, true]) test('连线 · ' + mat + (step ? ' · 逐对' : ' · 整份'), () => {
    const { c, tap, ready, sent, touch } = open(mat, step);
    tap(0);
    assert.equal(ready(), false);
    assert.deepEqual(c.save().wait, [[0, 0, false]]);
    c.submit();
    tap(1, true);
    assert.equal(ready(), true);
    tap(1);
    assert.equal(ready(), false);
    tap(1);
    assert.equal(ready(), true);
    touch('onDown', 2);
    touch('onMove', 0);
    touch('onUp', 0);
    c.onKey({ currentTarget: { dataset: { left: false, i: 2 } } });
    assert.deepEqual(c.save().wait, [[0, 2, false], [1, 1, false]]);
    assert.equal(ready(), true);
    assert.deepEqual(sent, []);
    const resumed = open(mat, step, c.save());
    assert.equal(resumed.ready(), true);
    assert.deepEqual(resumed.c.save(), c.save());
    resumed.c.submit();
    resumed.c.submit();
    assert.deepEqual(resumed.sent, [step ? [[0, 2]] : [[0, 2], [1, 1]]]);
  });
}

test('多出的纸没有同排，最后一段移动只在抬手到达，打断时还原', () => {
  const { c, tap, touch, ready, sent } = open('paper', false);
  tap(2);
  assert.deepEqual(c.save().wait, []);
  tap(0, true);
  const saved = c.save();
  assert.deepEqual(saved.wait, [[0, 2, false]]);
  touch('onDown', 0);
  touch('onMove', 1);
  c.onCancel();
  assert.deepEqual(c.save(), saved);
  touch('onDown', 2);
  touch('onUp', 1);
  assert.equal(ready(), true);
  assert.deepEqual(c.save().wait, [[0, 2, false], [1, 0, false]]);
  assert.deepEqual(sent, []);
});

test('读屏可改连，已判对的不能挪走', () => {
  const { c, ready, sent } = open('paper', true, { pairs: [[0, 0]] });
  c.data.reader = true;
  const key = (left, i) => c.onKey({ currentTarget: { dataset: { left, i } } });
  key(false, 2);
  key(true, 0);
  assert.equal(ready(), false);
  key(true, 1);
  assert.equal(ready(), true);
  assert.deepEqual(sent, []);
  c.submit();
  assert.deepEqual(sent, [[[1, 2]]]);
});
