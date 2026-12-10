'use strict';
// scripts/_proto_states.js(原型参考图)的纯函数:状态名与小程序侧 _shot_states.js 同名、同主题键,玩法图名与 MODE=games 同形
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../../scripts/_proto_states.js');
const h = require('../../scripts/_shot_states.js');

test('原型状态清单 = 原型 mp.html 暴露的 41 个状态函数,与小程序侧同序', () => {
  assert.deepEqual(p.STATE_NAMES, h.PROTO_STATE_NAMES);
  for (const s of p.PROTO_STATES) assert.equal(typeof s.call, 'string', s.name);
  // 小程序侧有对应的状态,两边文件名逐字相同(_pixdiff_batch 按名字配对)
  for (const s of h.PROTO_STATES) assert.ok(p.STATE_NAMES.includes(s), s);
});

test('plan:states = 主题 × 状态;games = 4 外观 × 玩法 × 阶段,没有对错的玩法不拍 wrong', () => {
  assert.equal(p.plan({}).length, 5 * 41);
  assert.deepEqual(p.plan({ THEMES: 'qifeng', STATES: 'toast,cast' }), ['qifeng-cast', 'qifeng-toast']);
  assert.throws(() => p.plan({ STATES: 'castList' }), /unknown state/);
  const g = p.plan({ MODE: 'games', GAMES: 'qaPick,coin', LOOKS: 'paper' });
  assert.deepEqual(g, ['games/paper-default-qaPick-correct', 'games/paper-default-qaPick-wrong', 'games/paper-default-coin-correct']);
  assert.equal(p.plan({ MODE: 'games', LOOKS: 'cyber', GAMES: 'qaPick', PHASES: 'start' })[0], 'games/cyber-default-qaPick-start');
  const n = h.GAME_KEYS.length * 2 - h.NO_VERDICT.length - h.NO_WRONG.length;
  assert.equal(p.plan({ MODE: 'games' }).length, 4 * n);
  // 与小程序侧 games 模式同名
  assert.equal(p.gameShotName('paper', 'sort', 'wrong'), h.gameShotName({ style: 'PAPER', palette: 'DEFAULT' }, 'sort', 'wrong'));
  assert.throws(() => p.plan({ MODE: 'games', LOOKS: 'xmas' }), /unknown look/);
});

test('只走回环:页面请求的放行判断', () => {
  for (const u of ['http://127.0.0.1:5173/mp.html', 'data:image/png;base64,xx', 'blob:http://127.0.0.1/x']) assert.equal(p.isLoopback(u), true, u);
  for (const u of ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://fonts.googleapis.com/css', 'http://127.0.0.1.evil.com/']) assert.equal(p.isLoopback(u), false, u);
});

test('慢放:MODE=frames 与小程序侧逐帧同名;虚拟时钟按倍数拉长时间、动画 playbackRate = 1/倍数', () => {
  const p = require('../../scripts/_proto_states.js');
  assert.deepEqual(p.plan({ MODE: 'frames', THEMES: 'yimao', STATES: 'cast', FRAMES: '2' }), ['frames/yimao-cast/f000', 'frames/yimao-cast/f001']);
  assert.throws(() => p.plan({ MOTION_SCALE: '-1' }), /MOTION_SCALE/);
  for (const k of ['performance', 'Date.now', 'requestAnimationFrame', 'setTimeout', 'setInterval', 'playbackRate', 'transitionrun', 'Element.prototype.animate', '__setMotionScale']) assert.ok(p.MOTION_PRELUDE.includes(k), k);
});
