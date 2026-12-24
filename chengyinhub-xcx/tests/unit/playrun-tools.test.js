'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CORE = path.resolve(__dirname, '../../pages/playrun/core');
const { canvasClock, fakeClock } = require(path.join(CORE, 'clock.js'));
const { pickCanvas, sizeCanvas, freeCanvas } = require(path.join(CORE, 'canvas.js'));
const { createNudge } = require(path.join(CORE, 'nudge.js'));
const { createAssets, loadFont } = require(path.join(CORE, 'assets.js'));
const config = require('../../utils/config.js');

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
  assert.ok(node.height <= 4096 && k <= 3);   // 12-24 真机量过：整屏 3 倍稳 60 帧
  freeCanvas(node);
  freeCanvas(null);
  assert.deepEqual([node.width, node.height], [1, 1]);
});

test('取图：默认用现有图片地址；清单空着给 null；一直不回来算失败', async () => {
  const asked = [];
  const canvas = { createImage: () => ({ set src(v) { asked.push(v); } }) };
  const a = createAssets({ canvas, wait: 10 });
  assert.equal(await a.image('run/x.webp'), null);
  assert.deepEqual(asked, [`${config.baseImgUrl}run/x.webp`, '']);   // 等不到就清空，晚到的也不占内存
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

