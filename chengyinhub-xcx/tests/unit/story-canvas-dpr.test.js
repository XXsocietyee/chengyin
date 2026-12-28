'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');

function screen(dpr) {
  const env = createEnv({ root: resolve(__dirname, '../..'), size: { w: 390, h: 844 } });
  const info = env.wx.getWindowInfo();
  env.wx.getWindowInfo = () => ({ ...info, pixelRatio: dpr });
  return env;
}

test('故事点阵按实际倍数封顶，内嵌和整屏退出仍释放，旧版及颂歌不变', async () => {
  for (const [data, dpr, k] of [
    [{ modern: true, dice: true }, 3, 2], [{ modern: true, inline: true }, 3, 2],
    [{ modern: true }, 1.5, 1.5], [{ modern: true, carol: true }, 3, 3], [{}, 3, 3],
  ]) {
    const env = screen(dpr);
    const host = env.make('pages/playkit/components/play-stage/index', {});
    host.self.selectOwnerComponent = () => ({ data });
    host.props({ show: true });
    host.self.ring(false);
    await env.clock.tick(30);
    const cv = host.cvs.get('st-wave');
    assert.deepEqual([cv.width, cv.height], [390 * k, 844 * k]);
    host.page('hide');
    assert.deepEqual([cv.width, cv.height, env.gone().rafs], [1, 1, 0]);
    host.destroy();
    assert.equal(env.errors.length, 0);
  }
});

test('故事角宠初画、减动和降档重设均不超过两倍，题内、恢复球和预览沿用原倍数', async () => {
  for (const [props, dpr, k] of [
    [{}, 3, 2], [{ reduced: true }, 3, 2], [{}, 1.5, 1.5],
    [{ mode: 'quiz' }, 3, 3], [{ ball: true }, 3, 3], [{ storyCard: false }, 3, 3],
  ]) {
    const env = screen(dpr);
    const host = env.make('pages/playrun/components/run-pet/index', { storyCard: true, mode: 'corner', ...props });
    if (props.ball) host.self.selectOwnerComponent = () => ({ data: { d: { 'run-ball': true } } });
    host.props({ show: true });
    await env.clock.tick(30);
    const pet = host.self, cv = pet._cv;
    const check = scale => assert.deepEqual([cv.width, cv.height, pet._k],
      [Math.floor(198 * scale), Math.floor(205 * scale), scale]);
    check(k);
    const pace = pet._pace();
    pace.rest();
    for (let i = 0; i < 56; i++) pace.frame(30 * i);
    check(Math.min(k, 2.4));
    host.destroy();
    assert.deepEqual([cv.width, cv.height, env.gone().rafs, env.errors.length], [1, 1, 0, 0]);
  }
});
