'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../../..');
const { createEnv } = require(path.join(root, 'tests/playrun/pet/lib/host.js'));
const { create } = require(path.join(root, 'pages/play/utils/dice-pet.js'));
const { dress } = require('../../run-stage/engine/dress.js');

for (const reduced of [false, true]) test('故事页到站欢呼一次，只从托盘开始，减弱动态 ' + reduced, async () => {
  const env = createEnv({ root });
  const dice = { page: {} };
  const page = { data: { dice, nextNode: { nodeId: 1 }, flowCompass: { state: 'here' }, walkPill: {} } };
  const run = { enabled: true, leg: { stop: 1, play: 'strike', thing: 'clock' }, road: { now: 1 } };
  const host = create(page, patch => Object.assign(dice, patch), Promise.resolve(null));
  host.run(run);
  const data = dress({ name: 'run-pet-mode', data: {} }, run, dice.page);
  const inst = env.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'paper', reduced, run, data });
  const pet = inst.self, tell = pet.tell, cheers = [];
  pet.tell = function (name, ...args) {
    if (name === 'act' && args[0] === 'cheer') cheers.push(args[1]);
    return tell.call(this, name, ...args);
  };
  try {
    await env.clock.wait(3500);
    assert.deepEqual(cheers, [1500]);
    const box = pet.propBox();
    const point = { x: box.left + box.w / 2, y: box.top + box.h / 2 };
    assert.ok(pet.onProp(point));
    pet.tapGround(point);
    assert.ok(!pet.gs);
    inst.tap(inst.find(n => n.at.bindtap === 'tapPart')[0]);
    assert.equal(pet.gs.id, run.leg.play);
    assert.deepEqual(env.errors, []);
  } finally {
    pet.back();
    host.free();
  }
});
