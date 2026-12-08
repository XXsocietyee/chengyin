'use strict';
// audit 1208 AU-X2:陪伴角色跟主题 look_json.companion 走(通用外观),不只认正式主题 id。
const test = require('node:test');
const assert = require('node:assert/strict');
const themeLook = require('../../pages/play/utils/theme-look.js');
const { companionOf } = require('../../pages/play/utils/play-companion.js');

test('玩家主题选了角色就有角色,名字 / 开场白来自 look.story', () => {
  const c = companionOf(123, null, themeLook.normalizeLook({ style: 'PAPER', palette: 'BLUE', companion: 'CLOCK', story: { guide: '钟叔', open: '你好' } }));
  assert.equal(c.kind, 'clock');
  assert.equal(c.name, '钟叔');
  assert.equal(c.open, '你好');
});

test('没写名字时用角色种类名', () => {
  assert.equal(companionOf(5, null, themeLook.normalizeLook({ style: 'CYBER', companion: 'METER' })).name, '电表');
});

test('NONE = 不要角色,即使是正式主题 id', () => {
  assert.equal(companionOf(9914601, null, themeLook.normalizeLook({ style: 'STARDUST', companion: 'NONE' })), null);
});

test('没配角色时正式主题仍按原型兜底,其它主题没有角色', () => {
  assert.equal(companionOf(9914601, null, themeLook.normalizeLook(null)).name, '白袜团长');
  assert.equal(companionOf(5, null, themeLook.normalizeLook({ style: 'PAPER' })), null);
});
