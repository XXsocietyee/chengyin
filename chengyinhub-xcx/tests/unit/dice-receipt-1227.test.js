'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
test('投币和掷骰只在服务端确认操作后展示结果，重进仍保留', () => {
  for (const completed of [false, true]) {
    const coin = pickPlayKit({ playKit: { coinFlip: { flipped: completed, side: 'HEADS' } } });
    const dice = pickPlayKit({ playKit: { diceRoll: { rolled: completed, pips: [4, 2], diceCount: 2 } } });
    assert.equal(coin.face, completed ? 'HEADS' : '');
    assert.deepEqual(dice.values, completed ? [4, 2] : []);
    assert.equal(dice.diceCount, 2);
  }
});
