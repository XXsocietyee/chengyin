'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');

function setup() {
  const env = createEnv({ root: resolve(__dirname, '../..') });
  const host = env.make('pages/playkit/components/play-stage/index', { show: true });
  host.self.renderer = 'skyline';
  const changes = [];
  host.history = p => { if ('waveOn' in p) changes.push(p.waveOn); };
  return { env, host, stage: host.self, changes, tick: ms => env.clock.tick(ms) };
}

test('点阵波：切后台、关闭、卸载立即收帧，重复取消只摘一次', async () => {
  for (const leave of [h => h.page('hide'), h => h.props({ show: false }), h => h.destroy()]) {
    const { env, host, stage, changes, tick } = setup();
    stage.ring(false);
    await tick(20);
    const c = host.cvs.get('st-wave');
    assert.ok(c.width > 1 && c.height > 1 && env.gone().rafs === 1);
    leave(host);
    assert.deepEqual([c.width, c.height, env.gone().rafs, env.gone().listeners], [1, 1, 0, 0]);
    stage._stopWave();
    await tick(2000);
    assert.deepEqual(changes, [true, false]);
    assert.ok(!host.late && !env.errors.length);
  }
});

test('点阵波：帧停摆时由台面超时收回画布，迟到查询不能重挂', async () => {
  const { env, host, stage, tick, changes } = setup();
  stage.wave(false);
  await tick(5);
  const c = host.cvs.get('st-wave');
  const timeout = [...env.clock.q.values()].find(t => t.at === env.clock.now - 5 + 1650);
  timeout.fn();
  assert.deepEqual([c.width, c.height, env.gone().rafs, env.gone().listeners], [1, 1, 0, 0]);
  let late;
  stage.createSelectorQuery = () => ({
    select() { return this; }, fields() {}, boundingClientRect() {}, exec(fn) { late = fn; },
  });
  stage.wave(true);
  await tick(1200);
  late([{ node: c, width: 100, height: 100 }]);
  assert.deepEqual([c.width, c.height, env.gone().rafs], [1, 1, 0]);
  assert.deepEqual(changes, [true, false, true, false]);
});

test('点阵波：隐藏时撤销重查，重进后旧回调不打断新波或改写结果', async () => {
  const { env, host, stage, changes, tick } = setup();
  const query = stage.createSelectorQuery;
  let count = 0, late;
  stage.createSelectorQuery = () => ({
    select() { return this; }, fields() {}, boundingClientRect() {}, exec(fn) { count++; late = fn; fn([]); },
  });
  stage.wave(true);
  await tick(5);
  host.page('hide');
  stage.wave(false);
  await tick(500);
  assert.equal(count, 1);
  host.page('show');
  stage.createSelectorQuery = query;
  stage.setData({ verdict: 'win' });
  stage.ring(false);
  await tick(30);
  const c = host.cvs.get('st-wave');
  late([{ node: c, width: 1, height: 1 }]);
  assert.ok(c.width > 3 && c.clears > 0);
  await tick(1600);
  assert.deepEqual(changes, [true, false, true, false]);
  assert.deepEqual([stage.data.verdict, stage.data.resultAction, stage.data.palShown], ['win', '继续', true]);
  assert.deepEqual([c.width, c.height, host.cvs.has('st-wave')], [1, 1, false]);
  host.destroy(); // 结果宠物也停下后，整台才应没有帧。
  assert.deepEqual([env.gone().rafs, env.errors.length, host.events.length], [0, 0, 0]);
});
