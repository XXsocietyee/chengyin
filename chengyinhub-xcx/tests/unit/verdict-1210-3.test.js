'use strict';
// 车道 VERDICT 1210 · 3:以物换物判错那一行照原型 api.bad —— ✗ + 一句,2.2s 淡、2.7s 收;判对的 ✓ 一行不动、一直在。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BARTER = 'pages/playkit/components/playkit-barter/';

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout, i: global.setInterval, ci: global.clearInterval };
  let seq = 0, now = 0; const q = new Map();
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, at: now + (ms || 0) }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  global.setInterval = () => ++seq; global.clearInterval = () => {};
  return {
    advance(ms) { now += ms; [...q.entries()].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at).forEach(([id, t]) => { if (q.delete(id)) t.fn(); }); },
    restore() { Object.assign(global, { setTimeout: real.s, clearTimeout: real.c, setInterval: real.i, clearInterval: real.ci }); },
  };
}
function inst(def, data) {
  const comp = Object.assign({
    data: Object.assign({}, def.data, { show: true, attempts: 0, passed: false, finished: false, lastFeedback: '', items: [], start: [], goals: [], offers: [] }, data),
    setData(p) { Object.keys(p).forEach((k) => { if (k.indexOf('.') < 0) this.data[k] = p[k]; else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); } }); },
    selectComponent() { return null; },
  }, def.methods);
  return comp;
}
const RECEIPT = 'attempts, passed, lastFeedback, failedGoals';

test('判错回执:✗ + 那一句出现,2.2s 加 gres--fade,2.7s 整行收掉', () => {
  const t = fakeTimers();
  try {
    const def = load(BARTER + 'index.js');
    const c = inst(def);
    c._seenAttempts = 0;
    c.data.attempts = 1; c.data.lastFeedback = '钥匙还没换到';
    def.observers[RECEIPT].call(c, 1, false);
    assert.deepEqual(c.data.gres, { ok: false, t: '钥匙还没换到', quiet: false, fade: false });
    t.advance(2199); assert.equal(c.data.gres.fade, false);
    t.advance(1); assert.equal(c.data.gres.fade, true);
    t.advance(500); assert.equal(c.data.gres, null);
  } finally { t.restore(); }
});

test('判对回执不走结果行定时器:✓ 一行由 passed 画、不淡不收', () => {
  const t = fakeTimers();
  try {
    const def = load(BARTER + 'index.js');
    const c = inst(def);
    c._seenAttempts = 0;
    c.data.attempts = 1; c.data.passed = true;
    def.observers[RECEIPT].call(c, 1, true);
    t.advance(10000);
    assert.equal(c.data.gres, null);
  } finally { t.restore(); }
});

test('WXML:✗ 一行只认 gres(会淡会收),不再直接挂 lastFeedback;✓ 一行仍随 passed', () => {
  const w = fs.readFileSync(path.join(ROOT, BARTER + 'index.wxml'), 'utf8');
  assert.match(w, /class="gres gres--ok" wx:if="\{\{passed\}\}"/);
  assert.match(w, /gres--bad \{\{gres\.fade \? 'gres--fade' : ''\}\}" wx:elif="\{\{gres && !gres\.ok\}\}"/);
  assert.doesNotMatch(w, /wx:elif="\{\{attempts > 0 && \(v\.wrongLine \|\| lastFeedback\)\}\}"/);
  assert.doesNotMatch(w, /\.length/);
});
