'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const demo = require('../../../pages/playrun/components/run-pet-mode/demo.js');

for (const [w, h] of [[320, 568], [390, 844]]) {
  test('L5-446 星尘盖章时整张明信片在天幕下，先盖再领奖 ' + w, async t => {
    const env = createEnv({ root: path.resolve(__dirname, '../../..'), size: { w, h } });
    const { props } = demo.make({ base: 'x' }).玩_watch;
    const page = env.make('pages/playrun/components/run-pet-mode/index',
      { ...props, data: { ...props.data, seed: 7 }, pet: 'peng', look: 'stardust' });
    t.after(() => page.destroy());
    const tap = handler => assert.ok(page.tap(page.find(n => n.at.bindtap === handler)[0]));
    const s = page.self, tell = s.tell;
    let paper;
    s.tell = function (method, value, ...rest) {
      if (method === 'things') paper = value.find(q => q.id === 'paper');
      return tell.call(this, method, value, ...rest);
    };
    await env.clock.wait(1450);
    tap('tapPart');
    await env.clock.wait(430);
    tap('tapBtn');
    await env.clock.wait(5000);
    tap('tapBtn');
    assert.notEqual(await env.clock.until(() => s.seal, 3000), -1);
    await env.clock.wait(900);
    assert.ok(paper && paper.img);
    assert.ok(!s.data.end);
    const c = s.cam();
    const bottom = c.hor + (c.foot - c.hor) * paper.near - paper.up * c.tall * paper.near;
    const top = bottom - paper.scale * c.tall * paper.near;
    assert.ok(top >= 120, '纸的上沿 ' + top + ' 被天幕遮住');
    assert.ok(bottom < s.body().top);
    page.props({ run: demo.make({ base: 'x' }).玩完_幸运.reply });
    await env.clock.wait(600);
    assert.match(page.text(), /幸运/);
    const rewardTop = c.hor + (c.foot - c.hor - (paper.up + paper.scale) * c.tall) * paper.near;
    assert.ok(rewardTop >= 120, '领奖时纸的上沿 ' + rewardTop + ' 被天幕遮住');
    assert.ok(s.data.end.win);
    assert.deepEqual(env.errors, []);
  });
}
