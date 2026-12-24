'use strict';
// 选字：提示、答错的话占几行都不压匾，字块不挪地方，匾最多缩到 0.7。匾用真的排版算。
const assert = require('node:assert'), P = '../../../pages/playrun/components/';
const S = require(`${P}q-shell/layout.js`), { tray, board } = require(`${P}q-spell/model.js`), { frame } = require('./area.js');
let n = 0;
[320, 390].forEach((w) => [1, 2, 3].forEach((stem) => ['paper', 'stardust', 'survival', 'cyber'].forEach((mat) => [2, 3, 5].forEach((word) => [4, 8].forEach((tiles) => [10, 40, 60].forEach((chars) => {
  const f = frame(w), qh = stem * 32.4, a = S.area(f, qh, 'spell'), L = tray(tiles, a), B = board(Array.from('字'.repeat(word)), a, L.y - 12, mat, 2), box = { top: B.y + B.sheet[1] / 2, foot: B.y + (B.sheet[1] + B.sheet[3]) / 2 };
  const m = S.note('提'.repeat(chars), f, qh, 'spell', 0, 0, box), why = `${w} 题${stem}行 ${mat} ${word}字 话${chars}字 ${JSON.stringify(m)} ${JSON.stringify(box)}`;
  const top = box.foot - (box.foot - box.top) * m.fit.k + m.push; n += 1;
  assert(top >= m.top + m.h + 5, `压匾 ${why}`); assert(m.fit.k >= 0.7 && m.fit.k <= 1, why);
  assert(m.push <= 14, `字块挪了 ${m.push} ${why}`); if (w >= 390 && stem < 3) assert.strictEqual(m.push, 0, why);
}))))));
assert.strictEqual(S.tail('去掉空格从首字母数起分别是哪三个字母别忘了第八位已经跨进第二个词。', 334, 14.5).split('\n').pop().length > 2, true);
console.log(`✓ ${n} 种都不压匾`);
