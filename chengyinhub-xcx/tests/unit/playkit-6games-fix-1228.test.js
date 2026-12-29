'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

for (const [game, sel] of [
  ['barter', /\.g-btn\.gk-btn\.scale-confirm\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['mixer', /\.crafted\s+\.acts\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['pricepair', /\.pp__go\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['streetseq', /\.crafted\s+\.dk__acts\s*\{[^}]*env\(safe-area-inset-bottom\)/],
]) {
  test(`playkit-${game} 底部按钮留出 env(safe-area-inset-bottom)`, () => {
    const css = read(`pages/playkit/components/playkit-${game}/index.wxss`);
    assert.match(css, sel, `playkit-${game} 应留出底部安全区`);
  });
}

test('playkit-blindtaste 未选选项点灰「确认」会触发 nudgeOpts 轻提示而不提交', () => {
  const js = read('pages/playkit/components/playkit-blindtaste/index.js');
  assert.match(js, /nudgeOpts\s*:\s*true/);
  const wxml = read('pages/playkit/components/playkit-blindtaste/index.wxml');
  assert.match(wxml, /bindtap="onConfirm"/);
});

test('playkit-bingo 无确认钮，点未亮格会展示点亮方式说明', () => {
  const js = read('pages/playkit/components/playkit-bingo/index.js');
  assert.match(js, /onCell\(e\)/);
  assert.match(js, /到店扫一下店里的码，这一格就亮了。/);
  assert.match(js, /玩完它才会亮。/);
});
