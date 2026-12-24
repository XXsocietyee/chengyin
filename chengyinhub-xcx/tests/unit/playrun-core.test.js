'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const { fakeClock } = require(path.join(RUN, 'core/clock.js'));
const { fitScale } = require(path.join(RUN, 'core/canvas.js'));
const { LOOKS, PALS, choiceStyle } = require(path.join(RUN, 'core/look.js'));
const { petOf, petLine } = require(path.join(RUN, 'core/pet.js'));
const { skin, contrast } = require(path.join(RUN, 'skins/index.js'));

test('假时钟：等到点才放行，free 之后不再跑', async () => {
  const clock = fakeClock();
  let done = false;
  const p = clock.wait(100).then((v) => { done = v; });
  clock.adv(90);
  await Promise.resolve();
  assert.equal(done, false);
  clock.adv(20);
  await p;
  assert.equal(done, true);
  let ran = false;
  clock.raf(() => { ran = true; });
  const cut = clock.wait(500);
  clock.free();
  clock.adv(100);
  assert.equal(ran, false);
  assert.equal(await cut, false);
  assert.equal(await clock.wait(10), false);
});

test('画布画到几倍从 utils/canvas-scale.js 取；给了倍数的不会超过它', () => {
  const { stillScale, moveScale } = require('../../utils/canvas-scale.js');
  assert.equal(fitScale(390, 844), moveScale(390, 844));
  assert.equal(fitScale(300, 300, 1.5), 1.5);
  assert.ok(stillScale(390, 844) >= moveScale(390, 844));
});

test('二十套配色齐全，正文对比度够', () => {
  for (const look of LOOKS) {
    for (const pal of PALS) {
      const s = skin(look, pal);
      assert.ok(contrast(s.bg, s.ink) >= 4.5, `${look}/${pal}`);
      assert.equal(s.die.length, 3);
      assert.equal(s.luck.length, 5);
    }
  }
});

test('选择题样子由主题定', () => {
  assert.deepEqual(LOOKS.map(choiceStyle), ['choice-dot', 'choice', 'choice-dot', 'choice']);
});

test('宠物：不认识的落回阿蓬，台词里的名字会换', () => {
  assert.equal(petOf('nobody').id, 'peng');
  assert.equal(petLine('{pet}分你 3 点', 'mian'), '绵绵分你 3 点');
});

test('宠物图地址拼得对', () => {
  const { petArt, petStill } = require(path.join(RUN, 'skins/assets-manifest.js'));
  const a = petArt('mian', 'walk', 'small');
  assert.match(a.url, /^https:.*\/mian\/walk@small\.webp$/);
  assert.deepEqual([a.cols, a.w, a.h, a.frames], [8, 240, 254, 16]);
  assert.match(petStill('peng'), /\/peng\/still@small\.webp$/);
});

test('二十套的底和故事页一样，开没开掷骰都不跳色', () => {
  const { colorsFor } = require(path.resolve(RUN, '../play/utils/look-colors.js'));
  for (const style of LOOKS) {
    for (const palette of PALS) {
      assert.equal(skin(style, palette).bg.toUpperCase(), colorsFor({ style, palette, dice: true }).bg, `${style}/${palette}`);
      assert.equal(skin(style, palette, false).bg.toUpperCase(), colorsFor({ style, palette }).bg, `${style}/${palette} 没开`);
    }
  }
  const s = skin('paper', 'blue', false);
  assert.ok(contrast(s.bg, s.acc) >= 4.5);
});
