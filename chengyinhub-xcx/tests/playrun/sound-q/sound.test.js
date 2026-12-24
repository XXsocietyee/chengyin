'use strict';
// core/sound.js 自己：开关、没有接口、升级、四声封顶、压低、关掉
const test = require('node:test'), assert = require('node:assert/strict');
const { fake } = require('./fake.js'), { createSound, SOUNDS, TOP, MOST } = require('../../../pages/playrun/core/sound.js');
const LOOKS = ['paper', 'stardust', 'survival', 'cyber'], NAMES = ['touch', 'snap', 'drag', 'right', 'wrong', 'done', 'done2'];
function setup(o) { const F = fake(), S = createSound({ wx: F.wx }), h = Object.assign({ on: () => true, look: () => 'paper', soft: () => false }, o); S.join(h); return { F, S, h }; }

test('故事页没说过话：一声不出，连声音都不开', () => { const F = fake(), S = createSound({ wx: F.wx }); assert.equal(S.play('right'), false); assert.equal(F.made, 0); });

test('「音频」关着：不响，也不开；关掉那一下正在响的也停', () => {
  let on = false; const { F, S } = setup({ on: () => on }); NAMES.forEach((n) => assert.equal(S.play(n), false)); assert.equal(F.made, 0);
  on = true; assert.equal(S.play('right'), true); F.now = 0.2; S.mute(true);
  assert.ok(F.notes().every((x) => x.to <= 0.22), '还在响'); assert.equal(S.play('done'), false); S.mute(false); assert.equal(S.play('done'), true);
});

test('没有这个接口、拿不到、一开就报错、中途报错：都不响不抛，以后也不再去要', () => {
  let n = 0; const h = { on: () => true, look: () => 'paper', soft: () => false };
  for (const wx of [{}, null, { createWebAudioContext() { n += 1; return null; } }, { createWebAudioContext() { n += 1; throw new Error('坏了'); } }, { createWebAudioContext: () => ({ currentTime: 0, createGain() { throw new Error('坏了'); } }) }]) {
    const S = createSound({ wx }); S.join(h); for (let i = 0; i < 3; i += 1) NAMES.forEach((x) => assert.equal(S.play(x), false)); S.mute(true); S.free();
  }
  assert.equal(n > 0, true);
});

test('四套都写齐；每一声不破顶；错的 0.18 秒以内、起音不高过 200', () => {
  LOOKS.forEach((look) => { assert.deepEqual(Object.keys(SOUNDS[look]).sort(), [...NAMES].sort());
    NAMES.forEach((n) => { const { F, S } = setup({ look: () => look }); assert.equal(S.play(n), true); const L = F.notes(); assert.equal(L.length, SOUNDS[look][n].length); L.forEach((x) => assert.ok(x.v <= TOP + 1e-9, `${look} ${n} ${x.v}`));
      if (n === 'wrong') L.forEach((x) => { assert.ok(x.to - F.now <= 0.18, `${look} ${x.to}`); assert.ok(x.hz <= 200); }); }); });
  assert.ok(TOP * MOST < 1);
});

test('四套的声音不一样：同一个名字，波形或频率总有不同', () => {
  ['touch', 'snap', 'right', 'wrong', 'done'].forEach((n) => { const seen = LOOKS.map((look) => { const { F, S } = setup({ look: () => look }); S.play(n); return JSON.stringify(F.notes()); }); assert.equal(new Set(seen).size, 4, n); });
});

test('升几级：半音一级，封顶一个八度；乱给的当没升', () => {
  const hz = (step) => { const { F, S } = setup(); S.play('right', { step }); return F.notes()[0].hz; }, a = hz(0);
  for (let i = 1; i <= 12; i += 1) assert.ok(Math.abs(hz(i) / a - 2 ** (i / 12)) < 1e-9); assert.equal(hz(13), hz(12)); assert.equal(hz(99), hz(12)); for (const x of [undefined, null, -3, NaN, 'x']) assert.equal(hz(x), a);
});

test('乱叫一千次：任何一刻都不超过四声；新来的一定听得到', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  LOOKS.forEach((look) => { const { F, S } = setup({ look: () => look }); for (let i = 0; i < 250; i += 1) { F.now += rnd() * 0.25; const n = NAMES[Math.floor(rnd() * NAMES.length)], c = F.starts.length; if (S.play(n)) assert.ok(F.starts.length > c); } assert.equal(F.most(), MOST); });
});

test('同名的挤在 30 毫秒里只响一次', () => { const { F, S } = setup(); assert.equal(S.play('touch'), true); F.now = 0.02; assert.equal(S.play('touch'), false); assert.equal(S.play('snap'), true); F.now = 0.05; assert.equal(S.play('touch'), true); });

test('正在念旁白：压到三成', () => { const v = (soft) => { const { F, S } = setup({ soft: () => soft }); S.play('right'); return F.notes().map((x) => x.v); }, a = v(false), b = v(true); a.forEach((x, i) => assert.ok(Math.abs(b[i] / x - 0.3) < 1e-9)); });

test('被系统停住：叫醒它，叫不醒也不抛', async () => { const { F, S } = setup(); F.state = 'suspended'; S.play('touch'); assert.equal(F.resumed, 1); await new Promise((r) => { setImmediate(r); }); });

test('关掉：只关一次，以后一声不出；别的页面接手以后，先开的那页关不掉它', async () => {
  const { F, S, h } = setup(); S.play('right'); S.free(h); S.free(h); assert.equal(F.closed, 1); assert.equal(S.play('right'), false); assert.equal(F.made, 1);
  const b = Object.assign({}, h); S.join(b); S.play('right'); S.free(h); assert.equal(F.closed, 1); S.free(); assert.equal(F.closed, 2); await new Promise((r) => { setImmediate(r); });
});
