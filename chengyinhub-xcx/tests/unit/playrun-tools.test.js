'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CORE = path.resolve(__dirname, '../../pages/playrun/core');
const { canvasClock, fakeClock } = require(path.join(CORE, 'clock.js'));
const { pickCanvas, sizeCanvas, freeCanvas } = require(path.join(CORE, 'canvas.js'));
const { createTouch, hitRect, swipeOf } = require(path.join(CORE, 'touch.js'));
const { createNudge } = require(path.join(CORE, 'nudge.js'));
const { createAssets, loadFont } = require(path.join(CORE, 'assets.js'));
const config = require('../../utils/config.js');

const BOX = { left: 0, top: 0, width: 100, height: 100 };
const ev = (x, y, t, n = 1) => {
  const one = { identifier: 0, clientX: x, clientY: y };
  return { touches: Array.from({ length: n }, () => one), changedTouches: [one], timeStamp: t };
};
function touch(opts) {
  const log = [];
  const g = createTouch({
    tap: () => log.push('tap'), start: () => log.push('start'), move: () => log.push('move'),
    end: () => log.push('end'), cancel: () => log.push('cancel'), ...opts,
  });
  return { g, log };
}

test('时钟：同一帧里刚取消的不跑；真机时钟走画布的帧', () => {
  const clock = fakeClock();
  const ran = [];
  let b = 0;
  clock.raf(() => { ran.push('a'); clock.caf(b); });
  b = clock.raf(() => ran.push('b'));
  clock.adv(16);
  assert.deepEqual(ran, ['a']);
  const calls = [];
  const c = canvasClock({ requestAnimationFrame: () => calls.push('raf'), cancelAnimationFrame: () => calls.push('caf') });
  c.raf(() => {});
  c.free();
  assert.deepEqual(calls, ['raf', 'caf']);
});

test('画布：找不到给 null，大小不过界，离开缩到 1', async () => {
  const comp = (res) => {
    const q = { select: () => q, fields: () => q, exec: (fn) => fn(res) };
    return { createSelectorQuery: () => q };
  };
  assert.equal(await pickCanvas(comp([null]), '#c'), null);
  const node = {};
  assert.deepEqual(await pickCanvas(comp([{ node, width: 3, height: 4 }]), '#c'), { canvas: node, w: 3, h: 4 });
  const k = sizeCanvas(node, 390, 844, 3);
  assert.ok(k < 3 && node.height === Math.floor(844 * k));   // 在动的画布几倍，由 utils/canvas-scale.js 定
  assert.ok(sizeCanvas(node, 390, 3000, 3) * 3000 <= 4096);
  freeCanvas(node);
  freeCanvas(null);
  assert.deepEqual([node.width, node.height], [1, 1]);
});

test('手势：松手丢了又按下，先把上一次收掉', () => {
  const { g, log } = touch();
  g.down(ev(0, 0, 0), BOX);
  g.move(ev(30, 0, 10));
  g.down(ev(50, 0, 20), BOX);
  g.up(ev(50, 0, 30));
  assert.deepEqual(log, ['start', 'move', 'cancel', 'tap']);
});

test('手势：按下时没通知到第二根手指，移动时也认得', () => {
  const { g, log } = touch();
  g.down(ev(0, 0, 0), BOX);
  g.move(ev(30, 0, 10));
  g.move(ev(40, 0, 20, 2));
  g.up(ev(40, 0, 30));
  assert.deepEqual(log, ['start', 'move', 'cancel']);
});

test('手势：拖出边界，给了 out 就收场，没给就跟到松手', () => {
  const a = touch({ out: 20 });
  a.g.down(ev(50, 50, 0), BOX);
  a.g.move(ev(110, 50, 10));
  a.g.move(ev(130, 50, 20));
  a.g.up(ev(130, 50, 30));
  assert.deepEqual(a.log, ['start', 'move', 'cancel']);
  const b = touch();
  b.g.down(ev(50, 50, 0), BOX);
  b.g.move(ev(900, 50, 10));
  b.g.up(ev(900, 50, 20));
  assert.deepEqual(b.log, ['start', 'move', 'end']);
});

test('手势：只认横滑时，竖着划让给页面', () => {
  const { g, log } = touch({ axis: 'x' });
  g.down(ev(0, 0, 0), BOX);
  g.move(ev(2, 30, 10));
  g.move(ev(60, 30, 20));
  g.up(ev(60, 30, 30));
  assert.deepEqual(log, []);
  g.down(ev(0, 0, 0), BOX);
  g.move(ev(30, 2, 10));
  g.up(ev(30, 2, 20));
  assert.deepEqual(log, ['start', 'move', 'end']);
});

test('手势：画布事件只有 x、y 时直接用', () => {
  let got;
  const g = createTouch({ tap: (p) => { got = p; } });
  const e = { touches: [{}], changedTouches: [{ identifier: 0, x: 7, y: 8 }], timeStamp: 0 };
  g.down(e, { left: 100, top: 100 });
  g.up(e);
  assert.deepEqual(got, { x: 7, y: 8 });
});

test('连线取最近的一格，横滑看距离和速度', () => {
  const rects = [{ x: 0, y: 0, w: 40, h: 40 }, { x: 50, y: 0, w: 40, h: 40 }];
  assert.equal(hitRect({ x: 47, y: 20 }, rects, 10), 1);
  assert.equal(hitRect({ x: 47, y: 20 }, rects), -1);
  assert.deepEqual([swipeOf(-20, -0.8, 300), swipeOf(120, 0, 300), swipeOf(20, 0.1, 300), swipeOf(20, -0.8, 300)], [-1, 1, 0, 0]);
});

test('取图：默认用现有图片地址；清单空着给 null；一直不回来算失败', async () => {
  const asked = [];
  const canvas = { createImage: () => ({ set src(v) { asked.push(v); } }) };
  const a = createAssets({ canvas, wait: 10 });
  assert.equal(await a.image('run/x.webp'), null);
  assert.deepEqual(asked, [`${config.baseImgUrl}run/x.webp`]);
  assert.equal(a.clip('peng', 'idle'), null);
  const idle = { files: ['peng/idle@192.webp'] };
  assert.equal(createAssets({ canvas, list: { peng: { idle } } }).clip('peng', 'idle'), idle);
  assert.equal(await createAssets({ canvas: null }).image('x'), null);
});

test('字体：一个名字装一次，失败给 null 还能再装', async () => {
  const asked = [];
  let ok = false;
  const api = { loadFontFace: (o) => { asked.push(o); if (ok) o.success(); else o.fail(); } };
  const ask = () => loadFont({ family: 'PrHand', path: 'run/hand.woff2', api });
  assert.equal(await ask(), null);
  ok = true;
  assert.deepEqual(await Promise.all([ask(), ask()]), ['PrHand', 'PrHand']);
  assert.equal(asked.length, 2);
  assert.ok(asked[0].source.includes(config.baseImgUrl));
  assert.ok(asked[0].scopes.includes('native'));
  assert.equal(await loadFont({ family: 'None', path: '', api }), null);
  assert.equal(await loadFont({ family: 'NoApi', path: 'x', api: null }), null);
});

test('减弱动态：读全站那个开关，改了会通知', (t) => {
  const store = { play_reduced_motion: true };
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; } };
  t.after(() => { delete global.wx; });
  const { isReduced, watchReduced } = require(path.join(CORE, 'reduced.js'));
  const { writeReducedMotion } = require('../../utils/motion-preference.js');
  assert.equal(isReduced(), true);
  const seen = [];
  const off = watchReduced((on) => seen.push(on));
  writeReducedMotion(global.wx, false);
  off();
  writeReducedMotion(global.wx, true);
  assert.deepEqual(seen, [false]);
  assert.equal(isReduced(), true);
});

test('组件底子：七个属性，三种事件', (t) => {
  global.Behavior = (o) => o;
  t.after(() => { delete global.Behavior; });
  const b = require(path.join(CORE, 'base-behavior.js'));
  assert.deepEqual(Object.keys(b.properties), ['show', 'look', 'pal', 'pet', 'run', 'reduced', 'data']);
  const out = [];
  const me = { triggerEvent: (n, d) => out.push([n, d]) };
  b.methods.fireDone.call(me);
  b.methods.fireAct.call(me, 'roll');
  b.methods.fireFeel.call(me, 'tap');
  assert.deepEqual(out, [['done', {}], ['act', { type: 'roll', payload: {} }], ['feel', { name: 'tap' }]]);
});

function held(opts) {
  const clock = fakeClock();
  const seen = [];
  const nudge = createNudge({ clock, play: (p) => seen.push(p), still: (on) => seen.push(on), ...opts });
  const { g } = touch({ nudge: () => nudge });
  nudge.start();
  clock.adv(700);
  return { clock, seen, nudge, g };
}

test('按住拖 8 秒不出示范，松手后 5 秒才出', () => {
  const { clock, seen, nudge, g } = held();
  g.down(ev(0, 0, 0), BOX);
  nudge.touch(); // 组件里原来就有的调用，留着也不坏事
  assert.equal(seen[seen.length - 1], 0);
  const count = seen.length;
  for (let i = 1; i <= 8; i += 1) {
    clock.adv(1000);
    g.move(ev(i * 10, 0, i * 1000));
  }
  assert.equal(seen.length, count);
  g.up(ev(80, 0, 8000));
  clock.adv(4900);
  assert.equal(seen.length, count);
  clock.adv(300);
  assert.ok(seen.length > count);
});

test('按住不动被系统打断、来了第二根手指：也从那时起数五秒', () => {
  const stops = { abort: (g) => g.abort(), second: (g) => g.down(ev(0, 0, 9, 2), BOX) };
  for (const [name, stop] of Object.entries(stops)) {
    const { clock, seen, g } = held({ reduced: true });
    g.down(ev(0, 0, 0), BOX);
    clock.adv(8000);
    assert.deepEqual(seen, [true, false], name);
    stop(g);
    clock.adv(4900);
    assert.deepEqual(seen, [true, false], name);
    clock.adv(300);
    assert.deepEqual(seen, [true, false, true], name);
  }
});

test('松手时这一步做完了，不再示范', () => {
  const clock = fakeClock();
  const seen = [];
  const nudge = createNudge({ clock, play: (p) => seen.push(p) });
  const { g } = touch({ nudge, end: () => nudge.done() });
  nudge.start();
  g.down(ev(0, 0, 0), BOX);
  g.move(ev(30, 0, 10));
  g.up(ev(30, 0, 20));
  clock.adv(20000);
  assert.equal(seen.length, 0);
});
