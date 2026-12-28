'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host.js');
const root = path.resolve(__dirname, '../..');
const dir = 'pages/playrun/components/';

function setup(t, look) {
  const env = createEnv({ root, size: { w: 390, h: 844 } });
  env.require(path.join(root, 'pages/playrun/core/sound.js')).play = () => {};
  const inst = env.make(dir + 'run-pet-mode/index', {
    show: true, look, data: { inStory: true, leg: { stop: 1, m: 100, m0: 100 } }
  });
  t.after(() => inst.destroy());
  return { inst, wait: ms => env.clock.wait(ms), errors: env.errors };
}

// 按原生画布永远在最上层验。不能靠 z-index 或把整幅画挪走通过。
function check(inst, top, bottom) {
  const ground = inst.self.selectComponent('#pet'), f = ground._f;
  const shift = inst.self.data.sink;
  assert.equal(ground.data.area, 'top:' + (top + shift) + 'px;height:' + (bottom - top) + 'px');
  assert.equal(ground._cv.height, Math.floor((bottom - top) * f.k));
  assert.equal(ground._ctx.getTransform().f, -(top + shift) * f.k);
  assert.equal(ground._s.view.h, 844);
  const box = inst.self.body();
  assert.ok(box.top - shift > top && box.bottom - shift < bottom);
  assert.equal(inst.find(n => n.tag === 'input').length, 1);
  assert.equal(inst.find(n => n.at['data-k'] === 'ball' || n.at['data-k'] === 'ck').length, 2);
  return ground;
}

for (const look of ['stardust', 'survival', 'paper', 'cyber']) {
  test('91 ' + look + ' 顶栏、托盘、键盘和到站均在画布外，宠物位置不变', async t => {
    const { inst, wait, errors } = setup(t, look);
    await wait(100);
    inst.self.setData({ top: 167 });
    await wait(250);
    const ground = check(inst, 211, 674);
    assert.equal(inst.self.body().bottom, 626);
    assert.equal(!!ground.data.extension, look === 'stardust');
    assert.equal(!!ground.data.skyPoints.length, look === 'stardust');
    inst.self.chatOpen();
    inst.self.chatKeys({ detail: { height: 310 } });
    await wait(1500);
    check(inst, 211, 482);
    inst.self.chatFold();
    await wait(1000);
    check(inst, 211, 674);
    inst.props({ data: { inStory: true, leg: { stop: 1, m0: 100, m: 0, arrived: true, got: true } } });
    await wait(1500);
    check(inst, 167, 626);
    inst.props({ data: { inStory: true, over: true } });
    await wait(1500);
    check(inst, 167, 674);
    assert.equal(inst.find(n => n.at.bindtap === 'tapClose').length, 1);
    assert.deepEqual(errors, []);
  });
}

test('91 掷骰和小游戏沿用原画幅', async t => {
  const env = createEnv({ root });
  for (const mode of ['duel', 'play:4.1']) {
    const inst = env.make(dir + 'run-ground/index', { show: true, mode, scene: true, look: 'stardust' });
    t.after(() => inst.destroy());
    await env.clock.wait(100);
    const g = inst.self, before = g.data.area;
    assert.equal(g._f.top + g._f.h, 844);
    inst.props({ head: 167, tray: mode === 'duel' ? 136 : 0 });
    await env.clock.wait(100);
    assert.equal(g.data.area, before);
    assert.equal(g.data.extension, '');
  }
  assert.deepEqual(env.errors, []);
});
