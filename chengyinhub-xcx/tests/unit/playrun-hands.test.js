'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CORE = path.resolve(__dirname, '../../pages/playrun/core');
const { fakeClock } = require(path.join(CORE, 'clock.js'));
const { createNudge } = require(path.join(CORE, 'nudge.js'));
const { createAssets } = require(path.join(CORE, 'assets.js'));

function nudge(opts) {
  const clock = fakeClock();
  const seen = [];
  const n = createNudge({ clock, play: (p) => seen.push(p), still: (on) => seen.push(on), ...opts });
  return { clock, seen, n };
}

test('示范：进来一次，五秒没动再一次', () => {
  const { clock, seen, n } = nudge();
  n.start();
  clock.adv(1500);
  assert.equal(seen[seen.length - 1], 0);
  const once = seen.length;
  clock.adv(4800);
  assert.equal(seen.length, once);
  clock.adv(1000);
  assert.ok(seen.length > once);
});

test('示范：手一碰立刻回原位，再等五秒', () => {
  const { clock, seen, n } = nudge();
  n.start();
  clock.adv(700);
  assert.ok(seen[seen.length - 1] > 0.3);
  n.touch();
  assert.equal(seen[seen.length - 1], 0);
  const count = seen.length;
  clock.adv(4900);
  assert.equal(seen.length, count);
  clock.adv(300);
  assert.ok(seen.length > count);
});

test('示范：做完、离开以后不再动；切出去回来接着数', () => {
  const { clock, seen, n } = nudge();
  n.start();
  clock.adv(300);
  n.pause();
  let count = seen.length;
  clock.adv(20000);
  assert.equal(seen.length, count);
  n.resume();
  clock.adv(5200);
  assert.ok(seen.length > count);
  n.done();
  count = seen.length;
  clock.adv(20000);
  assert.equal(seen.length, count);
});

test('示范：减弱动态只摆一个不动的样子，手一碰就收', () => {
  const { clock, seen, n } = nudge({ reduced: true });
  n.start();
  clock.adv(3000);
  assert.deepEqual(seen, [true]);
  n.touch();
  assert.deepEqual(seen, [true, false]);
  clock.adv(5100);
  assert.deepEqual(seen, [true, false, true]);
});

test('取图：同一张一次，最多两张，失败给 null 还能再取', async () => {
  const asked = [], live = new Set();   // live：还占着内存的图
  const canvas = { createImage: () => ({ set src(v) { if (!v) { live.delete(this); return; } live.add(this); asked.push(v); setTimeout(() => (v.includes('bad') ? this.onerror() : this.onload()), 0); } }) };
  const a = createAssets({ canvas, base: 'b/' });
  const [x, y] = await Promise.all([a.image('1'), a.image('1')]);
  assert.equal(x, y);
  assert.deepEqual(asked, ['b/1']);
  assert.equal(await a.image('bad'), null);
  assert.equal(await a.image('bad'), null);
  assert.equal(asked.length, 3);
  assert.equal(live.size, 1, '没取到的要清空');
  await a.image('2');
  await a.image('3');
  assert.equal(live.size, 2, '挤掉的要清空');
  await a.image('1');
  assert.equal(asked.filter((v) => v === 'b/1').length, 2);
  a.drop('1');
  assert.equal(live.size, 1);
  const late = a.image('4');
  a.free();
  assert.equal(await late, null);
  assert.equal(live.size, 0, '收掉以后一张不剩，还没到的也算');
  assert.equal(await a.image('9'), null);
});
