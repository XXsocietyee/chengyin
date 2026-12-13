'use strict';
// 业主 2026-12-13:圣诞主题结局章读完不再出通用「本局完成」结局卡,直接进圣诞收尾(花环 → 卡 → 完成面板)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('结局卡前先问圣诞主题:是就直接 finish(进 openFinish → _xmasFinale)', () => {
  const js = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  assert.match(js, /const card = \(\) => \{ if \(this\._xmasNoEndingCard\(\)\) \{ finish\(\); return; \} if \(isCurrent\(\)\) this\._showEnding\(/);
});

test('_xmasNoEndingCard:只认真玩家的圣诞外观,试玩 / 模拟照旧出结局卡', () => {
  global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} };
  const { methods } = require('../../pages/play/utils/xmas-play.js');
  const m = methods();
  const page = (data, look) => Object.assign({ data, _look: look }, m);
  const xmas = { palette: 'XMAS' };
  assert.equal(page({ topicId: 9920001 }, xmas)._xmasNoEndingCard(), true);
  assert.equal(page({ topicId: 9920001, isPreview: true }, xmas)._xmasNoEndingCard(), false);
  assert.equal(page({ topicId: 9920001, isMock: true }, xmas)._xmasNoEndingCard(), false);
  assert.equal(page({ topicId: 1 }, { palette: 'STARDUST' })._xmasNoEndingCard(), false);
});
