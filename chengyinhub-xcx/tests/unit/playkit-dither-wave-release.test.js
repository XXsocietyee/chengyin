'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const wave = require('../../pages/playkit/utils/dither-wave');

const box = { width: 390, height: 844, dpr: 3 };
const fail = () => { throw Error('canvas'); };

function setup(t) {
  const frames = new Map(), timers = new Map(), hides = new Set();
  let now = 0, serial = 0, done = 0, fills = 0;
  const wx = global.wx;
  global.wx = { onAppHide: fn => hides.add(fn), offAppHide: fn => hides.delete(fn) };
  t.after(() => { if (wx === undefined) delete global.wx; else global.wx = wx; });
  t.mock.method(Date, 'now', () => now);
  t.mock.method(global, 'setTimeout', (fn, ms) => { timers.set(++serial, { fn, ms }); return serial; });
  t.mock.method(global, 'clearTimeout', id => timers.delete(id));
  const ctx = { setTransform() {}, clearRect() {}, fillRect() { fills++; } };
  const canvas = {
    getContext: () => ctx,
    requestAnimationFrame(fn) { frames.set(serial, fn); return serial++; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  function run(bad = false, size = box) {
    return wave.run(canvas, size, null, bad, () => {
      assert.deepEqual([canvas.width, canvas.height], [1, 1]);
      done++;
    });
  }
  function step(ms) {
    now += ms;
    const [[id, fn]] = frames;
    frames.delete(id);
    fn();
  }
  function released(expected) {
    assert.deepEqual([canvas.width, canvas.height, frames.size, timers.size, hides.size, done], [1, 1, 0, 0, 0, expected]);
  }
  return { canvas, ctx, frames, timers, hides, run, step, released, fills: () => fills };
}

test('点阵波：按实际尺寸乘像素比，首帧从零计时，完成后只通知一次', t => {
  const w = setup(t);
  const stop = w.run(false, { width: 101.5, height: 99.25, dpr: 2 });
  assert.deepEqual([w.canvas.width, w.canvas.height], [203, 199]);
  w.step(0);
  w.step(300);
  assert.ok(w.fills() > 0);
  w.step(wave.DUR_OK - 300);
  stop();
  w.released(1);
});

test('点阵波：同节点替换、重复取消、迟来的回调都不清掉新帧', t => {
  const w = setup(t), stop = w.run();
  const [stale] = w.frames.values(), [hide] = w.hides;
  w.run(true);
  stop(); stale(); hide();
  assert.deepEqual([w.canvas.width, w.canvas.height, w.frames.size, w.hides.size], [1170, 2532, 1, 1]);
  w.step(0);
  w.step(wave.DUR_BAD);
  w.released(1);
});

test('点阵波：后台、重进、帧停摆、手动取消都归还画布', t => {
  const w = setup(t);
  w.run();
  const [hide] = w.hides;
  hide();
  w.released(1);
  w.run();
  const [timer] = w.timers.values();
  assert.equal(timer.ms, wave.DUR_OK + 600);
  timer.fn();
  w.released(2);
  const stop = w.run();
  stop(); stop();
  w.released(2);
});

test('点阵波：节点无效、上下文、变换、画帧或调度失败也收尾', t => {
  const w = setup(t);
  w.run(false, { width: 0, height: 1 });
  w.released(1);
  w.canvas.getContext = () => null;
  w.run();
  w.released(2);
  w.canvas.getContext = fail;
  w.run();
  w.released(3);
  w.canvas.getContext = () => w.ctx;
  w.ctx.setTransform = fail;
  w.run();
  w.released(4);
  delete w.ctx.setTransform;
  w.ctx.clearRect = fail;
  w.run(); w.step(0);
  w.released(5);
  w.canvas.requestAnimationFrame = fail;
  w.run();
  w.released(6);
});

test('点阵波：节点取消帧抛错后迟帧失效，定时器回退也能取消', t => {
  const w = setup(t);
  w.canvas.cancelAnimationFrame = fail;
  w.run()();
  assert.deepEqual([w.canvas.width, w.canvas.height], [1, 1]);
  w.step(100);
  w.released(0);
  delete w.canvas.cancelAnimationFrame;
  const stop = w.run();
  assert.ok([...w.timers.values()].some(x => x.ms === 16));
  stop();
  w.released(0);
});
