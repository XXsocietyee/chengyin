'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { arrow } = require('../engine/ease.js');
test('向上的箭头：升到哪都不碰宠物的脚，也不碰骰子；地方太小就先不出来', () => {
  for (let room = 0; room <= 160; room++) {
    const foot = 300, top = foot + room, a = arrow(160, top, foot); if (a.off) { assert.ok(room < 36, '有 ' + room + ' 就该出来'); continue; }
    for (const u of [0, 0.5, 1]) { const y = a.y - a.go * u; assert.ok(y + 26 * a.k <= top - 5.99, '压到骰子 ' + room); assert.ok(y - 23 * a.k >= foot + 5.99, '压到脚 ' + room); }
  }
  assert.equal(arrow(160, 420, 300).k, 1);
});
