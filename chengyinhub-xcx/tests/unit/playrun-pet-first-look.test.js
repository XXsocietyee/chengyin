'use strict';
// 图到得比动作换得慢，也要看得见它：第一张图不许取到一半扔掉
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActor } = require('../../pages/playrun/components/run-pet/actor.js');
const { createSheets } = require('../../pages/playrun/components/run-pet/sheets.js');

const ACTS = [['talk', 1900], ['sniff', 2000], ['cheer', 2300], ['sleep', 1500]];

// ms：一张图多久到；bad：永远取不到的动作。返回第一次看见它的时刻、那时的动作、同时留着几张
function play(ms, bad = []) {
  let t = 0;
  let coming = [];
  let most = 0;
  const loader = () => {
    const im = { src: '' };
    coming.push([t + ms, im]);
    return im;
  };
  const sheets = createSheets({ clock: () => t, loader, resolve: (pet, name) => name, pet: 'peng', tier: 'stage' });
  const actor = createActor({ clock: () => t, sheets });
  for (; t < 40000; t += 50) {
    if (t % 2500 === 0) actor.act(...ACTS[(t / 2500) % ACTS.length]);
    const due = coming.filter(([at]) => at <= t);
    coming = coming.filter(([at]) => at > t);
    for (const [, im] of due) {
      if (im.src) (bad.includes(im.src) ? im.onerror : im.onload)();
    }
    const { name } = actor.step();
    most = Math.max(most, sheets.size);
    if (name) return { at: t, name, most };
  }
  return { at: null, most };
}

for (const ms of [300, 2500, 4000, 8000]) {
  test(`一张图要 ${ms} 毫秒：图一到就看得见`, () => {
    const seen = play(ms);
    assert.equal(seen.name, 'talk');
    assert.equal(seen.at, ms);
    assert.ok(seen.most <= 2, '同时留了超过两张图');
  });
}

test('最先要的那张取不到，就换下一张，不一直空着', () => {
  const seen = play(1000, ['talk']);
  assert.ok(seen.at != null && seen.at <= 5000);
  assert.notEqual(seen.name, 'talk');
});
