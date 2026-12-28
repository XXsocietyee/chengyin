'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host.js');
const { resolveStop, partView } = require('../../pages/playrun/components/run-pet-mode/route-parts.js');
const games = require('../../pages/playrun/components/run-pet-mode/games/index.js');
const { bag } = require('../../pages/playrun/components/panel-items/index.js');
const root = path.resolve(__dirname, '../..');

test('L5-389 只有整条线没有配置时才按题型选景', async () => {
  await games.load();
  const config = Object.freeze({ enabled: true });
  for (const [kind, thing, part, play, count] of [
    ['photoCheck', 'camera', 'film', 'pose'],
    ['branch', 'mailbox', 'stamp', 'toss', 6],
    ['qa', 'gate', 'ring', 'code']
  ]) {
    const leg = resolveStop(config, 1, kind);
    assert.deepEqual([leg.thing, leg.part, leg.play, leg.count], [thing, part, play, count]);
    assert.ok(games.can(leg));
  }
  assert.equal(resolveStop(null, 1), null);
  assert.equal(resolveStop({ enabled: false }, 1), null);
  assert.equal(resolveStop({ quietStops: [1] }, 1), null);
  assert.equal(resolveStop(config, 0), null);
});

test('L5-390 已配的站按原样读，保留纸张、数量和未配置的空站', () => {
  const scene = Object.freeze({ ...resolveStop({}, 1, 'branch'), count: 4 });
  const config = { petPaper: 'card', petStops: { 1: scene } };
  assert.deepEqual(resolveStop(config, 1, 'photoCheck'), { ...scene, paper: config.petPaper });
  assert.equal(resolveStop(config, 2), null);
  assert.equal(resolveStop({ ...config, quietStops: [1] }, 1), null);
});

const ids = 'crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin'.split(' ');
for (const [i, part] of ids.entries()) test('L5-' + (i === 14 ? 426 : 410 + i) + ' 举起、点收、托盘和背包 ' + part, async () => {
  const look = ['paper', 'survival', 'cyber', 'stardust'][i % 4];
  const view = partView(part, look);
  assert.ok(view.height > 0 && view.ratio > 0 && view.name);
  const env = createEnv({ root });
  const leg = { ...resolveStop({}, 1, 'qa'), part, m: 100, m0: 300 };
  const run = { enabled: true, leg, items: [], deeds: [], gifts: [], road: { now: 1 }, zero: [] };
  const comp = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, look, run, data: { leg, inStory: true }
  });
  const take = () => comp.events.filter(e => e.n === 'act' && e.d.type === 'pet.take');
  const tell = comp.self.tell;
  const held = [];
  comp.self.tell = function (op, input, ...rest) {
    if (op === 'things') for (const q of input) if (q.id === 'part') held.push(q);
    return tell.call(this, op, input, ...rest);
  };
  await env.clock.wait(6500);
  assert.equal(take().length, 0);
  assert.ok(held.some(q => q.src === view.held));
  const button = comp.find(n => String(n.at.class || '').split(/\s+/).includes('rm__held'))[0];
  assert.ok(button);
  comp.tap(button);
  comp.self.take();
  await env.clock.wait(650);
  assert.equal(take().length, 1);
  assert.deepEqual(take()[0].d.payload, { stop: leg.stop, part, art: view.pic });
  assert.equal(comp.self.data.part.src, view.pic);
  assert.equal(comp.self.data.part.label, view.name);
  const item = { id: part, name: view.name, stop: leg.stop, from: 'part', in: 'bag' };
  const rows = bag({}, { ...run, items: [item] }, { nodes: [] });
  assert.equal(rows.items[0].image, view.pic);
  assert.equal(rows.items[0].canDiscard, false);
  assert.equal(rows.items[0].canUse, false);
  assert.equal(env.errors.length, 0);
});
