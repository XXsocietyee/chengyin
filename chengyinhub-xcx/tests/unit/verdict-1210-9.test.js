'use strict';
// 车道 VERDICT 1210 · 9(verdict: dot wave draws):lead 第 14 批实机,判对时卡上只有一块灰的「Canvas」占位、一个点都没画。
// 画布节点在组件自己的作用域里查;没好就隔一拍再查;按 dpr 出像素、下一帧开画;不成就摘掉画布,不留占位。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DW = require('../../pages/playkit/utils/dither-wave.js');

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function fakeCanvas() {
  const ops = { fill: 0, clear: 0, transform: null };
  const frames = [];
  const ctx = { fillStyle: '', fillRect() { ops.fill++; }, clearRect() { ops.clear++; }, setTransform(a, b, c, d) { ops.transform = [a, d]; } };
  return { ops, frames, width: 0, height: 0, getContext: () => ctx, requestAnimationFrame(fn) { frames.push(fn); return frames.length; }, cancelAnimationFrame() {} };
}

test('dither-wave.run:按 dpr 出像素并把坐标缩回 CSS 像素;挂上那一拍不画,下一帧才开画;最后一帧清掉再报完', () => {
  const realNow = Date.now; let now = 1000; Date.now = () => now;
  try {
    const c = fakeCanvas(); let done = 0;
    DW.run(c, { width: 342, height: 300, left: 0, top: 0, dpr: 3 }, { x: 100, y: 200 }, false, () => { done++; });
    assert.equal(c.width, 1026); assert.equal(c.height, 900);
    assert.deepEqual(c.ops.transform, [3, 3]);
    assert.equal(c.ops.fill, 0, '同步阶段不画');
    assert.equal(c.frames.length, 1);
    c.frames.shift()();                // 第一帧:t = 0,起点
    now += 300; c.frames.shift()();    // 约 29%:彩色点阵在扫
    assert.ok(c.ops.fill > 200, '有点画出来');
    now += 2000; c.frames.shift()();   // 走完
    assert.equal(done, 1);
    assert.equal(c.frames.length, 0);
  } finally { Date.now = realNow; }
});

test('dither-wave.run:拿不到 2D 上下文 / 尺寸 0 都直接报完(台面据此摘画布)', () => {
  let done = 0;
  DW.run({ getContext: () => null }, { width: 10, height: 10 }, null, true, () => done++);
  DW.run(fakeCanvas(), { width: 0, height: 10 }, null, true, () => done++);
  assert.equal(done, 2);
});

function stageWith(def, results) {
  const calls = [];
  const st = Object.assign({
    data: Object.assign({}, def.data, { show: true, reducedMotion: false }),
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); },
    selectOwnerComponent() { return null; },
    triggerEvent() {},
    createSelectorQuery() {
      const sels = [];
      const q = { select(s) { sels.push(s); return q; }, fields() { return q; }, boundingClientRect() { return q; }, exec(cb) { calls.push(sels.slice()); cb(results.shift() || []); } };
      return q;
    },
  }, def.methods);
  st.calls = calls;
  return st;
}
function timers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  const q = new Map(); let seq = 0;
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return { q, run(ms) { [...q.entries()].filter(([, t]) => t.ms === ms).forEach(([id, t]) => { q.delete(id); t.fn(); }); }, restore() { global.setTimeout = real.s; global.clearTimeout = real.c; } };
}

test('台面:在自己的作用域里查画布;节点没好隔 50ms 再查一次,还没有就摘掉画布(不留「Canvas」占位)', () => {
  const def = load('pages/playkit/components/play-stage/index.js');
  const prevWx = global.wx; global.wx = { createSelectorQuery() { throw new Error('不该走全局查询'); }, getWindowInfo: () => ({ pixelRatio: 2 }) };
  const t = timers();
  try {
    const st = stageWith(def, [[null, {}], [{ node: null, width: 0, height: 0 }, {}]]);
    st.wave(false);
    assert.equal(st.data.waveOn, true);
    assert.deepEqual(st.calls[0], ['#st-wave', '#st-wave']);
    t.run(50);
    assert.equal(st.calls.length, 2);
    assert.equal(st.data.waveOn, false);
  } finally { t.restore(); global.wx = prevWx; }
});

test('台面:节点好了就按 dpr 开画,画完摘画布;画的时候抛错也摘;兜底定时器到点也摘', () => {
  const def = load('pages/playkit/components/play-stage/index.js');
  const prevWx = global.wx; global.wx = { createSelectorQuery() { throw new Error('x'); }, getWindowInfo: () => ({ pixelRatio: 2 }) };
  const t = timers();
  try {
    const c = fakeCanvas();
    let st = stageWith(def, [[{ node: c, width: 300, height: 200 }, { left: 10, top: 20 }]]);
    st.wave(true);
    assert.equal(c.width, 600); assert.equal(c.height, 400);
    const realNow = Date.now; let now = 5; Date.now = () => now;
    try { c.frames.shift()(); now += 5000; c.frames.shift()(); } finally { Date.now = realNow; }
    assert.equal(st.data.waveOn, false, '画完摘');
    const bad = { getContext() { throw new Error('boom'); } };
    st = stageWith(def, [[{ node: bad, width: 300, height: 200 }, {}]]);
    st.wave(false);
    assert.equal(st.data.waveOn, false, '抛错摘');
    st = stageWith(def, [[{ node: fakeCanvas(), width: 300, height: 200 }, {}]]);
    st.wave(false);
    assert.equal(st.data.waveOn, true);
    t.run(DW.DUR_OK + 600);
    assert.equal(st.data.waveOn, false, '兜底摘');
  } finally { t.restore(); global.wx = prevWx; }
});
