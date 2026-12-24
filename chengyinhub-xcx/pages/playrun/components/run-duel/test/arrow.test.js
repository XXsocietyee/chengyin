'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { arrow } = require('../engine/ease.js');
test('向上的箭头：升到哪都不碰宠物的脚，也不碰骰子；地方太小就先不出来', () => {
  for (let room = 0; room <= 160; room++) {
    const foot = 300, top = foot + room, a = arrow(160, top, foot); if (a.off) { assert.ok(room < 36, '有 ' + room + ' 就该出来'); continue; }
    for (const u of [0, 0.5, 1]) { const y = a.y - a.go * u; assert.ok(y + 26 * a.k <= top - 5.99, '压到骰子 ' + room); assert.ok(y - 23 * a.k >= foot + 5.99, '压到脚 ' + room); }
  }
  assert.equal(arrow(160, 420, 300).k, 1);
});
test('箭头和「往上划」那行字同色，四套各是自己的颜色，没有白边', () => {
  const { art, how } = require('../engine/art.js'), { tint } = require('../engine/tint.js'), { skin } = require('../../../skins/index.js');
  const want = { stardust: { default: null }, paper: { default: '#f6dfae', red: '#2c1a0c', white: '#2c1a0c' }, survival: { default: '#ffd2a0', yellow: '#ffd2a0', white: null }, cyber: { default: '#b4f4ff' } };
  for (const look of Object.keys(want)) for (const pal of Object.keys(want[look])) {
    const s = tint(look, pal), light = !!skin(look, pal).light, c = how(look, s.ink, light), svg = decodeURIComponent(art(look, s, light).arrow); assert.equal(c, want[look][pal] || s.ink, look + pal);
    assert.ok(svg.includes(`stroke="${c}"`), look + pal); assert.ok(!/#fffffff2|#e8590c|#ae3826/.test(svg), look + pal);
  }
});
