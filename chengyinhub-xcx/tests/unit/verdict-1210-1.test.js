'use strict';
// 车道 VERDICT 1210 · 1:判对回执到了以后,故事不在 0.9 秒就把玩法卡收走(业主:答对后卡收成空条 / 一片空白)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const hold = require('../../pages/play/utils/verdict-hold.js');

test('判定至少留到原型的收起 + 闪圈走完,并留够读一句的时间(原型判错行寿命 2700ms)', () => {
  assert.equal(hold.WON_MS, 750);
  assert.equal(hold.FLASH_MS, 900);
  assert.equal(hold.HOLD_MS, 2700);
  assert.ok(hold.advanceDelay() >= hold.WON_MS + hold.FLASH_MS);
  assert.equal(hold.advanceDelay(), hold.HOLD_MS);
});

test('游玩页的自动接走用这一处的时长;减弱动态也不立刻收走', () => {
  const js = read('pages/play/index.js');
  assert.doesNotMatch(js, /reducedMotion \? 0 : 900\)/);
  const at = js.indexOf('if (advanceStory) {');
  assert.ok(at > 0);
  const block = js.slice(at, at + 520);
  assert.match(block, /this\.continueStoryGame\(\);\s*\}, verdictHold\.advanceDelay\(\)\);/);
  assert.match(js, /const verdictHold = require\('\.\/utils\/verdict-hold\.js'\);/);
});
