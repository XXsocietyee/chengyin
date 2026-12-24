'use strict';
// 真机 87：没开掷骰的选字题，匾也要离屏边够远，从第一个字左边往右描不能碰上安卓的右划返回。
const { test } = require('node:test');
const A = require('node:assert/strict');
const { kinds, LOOKS, WIDTHS } = require('./starts.js');
const { SAFE } = require('../../../pages/playrun/components/q-kit/lead.js');
const K = kinds();

test('没开掷骰的选字：匾上起手处也在线里', () => {
  for (const look of LOOKS) for (const w of WIDTHS.filter((x) => x >= 350)) {
    const s = K.spell(look, w, false);
    A.ok(s.left >= SAFE - 0.01, `${look} ${w} 左 ${s.left}`);
  }
});
