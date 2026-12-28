'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { KITS, run } = require('./kits');
const base = '../../../pages/playrun/components/';
const C = require(base + 'q-shell/contract');

test('连线可改，确认后只问一对，首错停', () => {
  const sent = [], noop = () => {};
  const m = require(base + 'q-match/engine/model').createModel({
    step: 'draft', mat: 'paper', N: 2, SN: 2, H: 80, xs: 170, sw: 140, reduced: true,
    feel: noop, busy: noop, count: noop, moved: noop, settle: noop, kick: noop,
    bite: (...pair) => sent.push(pair), all: assert.fail,
  });
  let t = 0;
  const tick = () => { for (let i = 0; i < 80; i++) m.step(.016, t += .016); };
  const pair = (a, b) => { m.tap(b); m.tapLeft(a); tick(); };
  tick();
  pair(0, 0);
  m.submit(true);
  pair(0, 1);
  pair(1, 0);
  assert.deepEqual(sent, []);
  m.submit(true);
  m.submit(true);
  assert.deepEqual(sent, [[0, 1]]);
  m.receive({ ok: false, rows: [0] });
  tick();
  m.submit(true);
  assert.equal(sent.length, 1);
});

for (const step of [false, true]) test('分类点按改选后按原顺序提交，逐项=' + step, () => {
  const data = C.question(KITS.sorting.kit, 'paper', step ? { run: run(), stop: 3 } : {});
  const out = [];
  const m = require(base + 'q-sorting/model').createModel({
    data: { ...data, modern: true }, area: { w: 390, h: 844, top: 200, bottom: 735 },
    face: 'x', look: 'paper', reduced: true, measure: (_, s) => s.length * 15,
    emit: (name, a) => { if (name === 'answer') out.push(C.submit(data, a)); },
  });
  let t = 0;
  const tick = () => { for (let i = 0; i < 100; i++) m.step(.016, t += .016); };
  // 12-27 业主 B06：点左入左，点右入右，重复点同侧不反转。
  const left = 150, right = 240;
  const tap = (i, x) => {
    const r = m.G.L.rows[i];
    assert.ok(m.down([x, (r.y0 + r.y1) / 2]));
    m.up();
    assert.equal(m.G.L.rows[i].side, x === left ? 1 : -1);
  };
  tap(2, left);
  tap(0, left);
  tap(0, left);
  tap(1, left);
  tap(1, right);
  tap(1, right);
  tap(3, right);
  tick();
  assert.deepEqual(out, []);
  m.tap(-1);
  m.tap(-1);
  tick();
  if (!step) {
    // 整份判定：第一轮只分出第一类，余下两类再分一次。
    assert.deepEqual(out, []);
    assert.deepEqual(m.G.L.rows.map(r => r.id), ['i2', 'i4']);
    tap(0, left);
    tap(1, right);
    tick();
    assert.deepEqual(out, []);
    m.tap(-1);
    m.tap(-1);
    tick();
  }
  assert.equal(out.length, 1);
  if (step) {
    assert.deepEqual(out[0].payload.rows, ['i1', 'i2', 'i3', 'i4']);
    assert.deepEqual(out[0].payload.in, ['i1', 'i3']);
    m.receive({ seq: 1, ok: false, wrong: ['i2'] });
    tick();
    assert.equal(out.length, 1);
  } else assert.deepEqual(out[0].detail.placement, KITS.sorting.answer.placement);
});
