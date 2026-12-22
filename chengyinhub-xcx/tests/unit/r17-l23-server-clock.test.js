// r17 L23 / c7-P2-12:限时站倒计时按服务端时钟,不受手机钟快慢影响。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { offsetFrom, secondsLeft } = require('../../pages/play/utils/server-clock.js');

test('手机钟慢 30 秒:剩余秒数仍按服务端算', () => {
  const serverNow = 1_000_000, local = serverNow - 30_000, deadline = serverNow + 20_000;
  const offset = offsetFrom({ serverNow }, local);
  assert.equal(offset, 30_000);
  assert.equal(secondsLeft(deadline, offset, local), 20);
  assert.equal(secondsLeft(deadline, 0, local), 50, '旧算法会多显示 30 秒');
});

test('老服务端没给 serverNow:偏移为 0(原行为)', () => {
  assert.equal(offsetFrom({}, 5), 0);
  assert.equal(offsetFrom(null, 5), 0);
  assert.equal(secondsLeft(10_000, undefined, 0), 10);
});

test('advanced-game 倒计时接上偏移,不再直接 deadline - Date.now()', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/components/advanced-game/index.js'), 'utf8');
  assert.ok(src.includes('serverClock.secondsLeft(deadline, this._clockOffset)'));
  assert.ok(!src.includes('(deadline - Date.now())'));
  assert.ok(src.includes('this._clockOffset = serverClock.offsetFrom(state)'));
});
