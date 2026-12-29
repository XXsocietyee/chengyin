'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const demo = require('../../../pages/playrun/components/run-pet-mode/demo.js');

for (const [w, h] of [[320, 568], [390, 844]]) {
  test('L5-410 落地后零件中心仍在「收下」圆钮内，点它只收一次 ' + w, async t => {
    const env = createEnv({ root: path.resolve(__dirname, '../../..'), size: { w, h } });
    const { props } = demo.make({ base: 'x' }).刨到;
    const page = env.make('pages/playrun/components/run-pet-mode/index', { ...props, pet: 'peng', look: 'stardust' });
    t.after(() => page.destroy());
    await env.clock.wait(5200);
    const button = page.find(n => n.at['aria-label'] === '收下')[0];
    const [, x, y] = button.at.style.match(/translate3d\(([-.\d]+)px,\s*([-.\d]+)px/);
    const { hold } = page.self;
    const offset = Math.hypot(hold.x - Number(x) - 33, hold.y - Number(y) - 33);
    assert.ok(offset <= 33, '零件离收下按钮中心 ' + offset + 'px');
    assert.ok(page.tap(button));
    assert.equal(page.events.filter(e => e.d.type === 'pet.take' && e.d.payload.part === 'crank').length, 1);
    assert.equal(page.find(n => n.at['aria-label'] === '收下').length, 0);
    assert.deepEqual(env.errors, []);
  });
}
