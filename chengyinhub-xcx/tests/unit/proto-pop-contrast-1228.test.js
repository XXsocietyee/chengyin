'use strict';
// 第二十一批：章节列表四套外观浅底对比度校验（当前/已完成 ≥ 4.5:1，锁图标在 acts.wxml 中保留）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const cr = (a, b) => {
  const l1 = Math.max(lum(a), lum(b)), l2 = Math.min(lum(a), lum(b));
  return (l1 + 0.05) / (l2 + 0.05);
};
const blend = (fg, bg, a) => '#' + [1, 3, 5]
  .map((i) => Math.round(parseInt(fg.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0'))
  .join('');

test('proto-pop 章节列表在浅底与常规四套外观上：主按钮、已完成标题与「已完成」文字均 ≥ 4.5:1，锁图标存在', () => {
  const wxss = fs.readFileSync(path.join(ROOT, 'components/proto-pop/index.wxss'), 'utf8');
  const acts = fs.readFileSync(path.join(ROOT, 'components/proto-pop/acts.wxml'), 'utf8');
  assert.match(acts, /<cy-icon wx:if="\{\{item\.disabled\}\}" name="lock"/);
  const m = wxss.match(/\.pp__go-n\s*\{[^}]*opacity:\s*([0-9.]+)/);
  assert.ok(m, '缺少 .pp__go-n opacity');
  const noteAlpha = Number(m[1]);
  const palettes = [
    ['paper/white', '#F8F5EE', '#1F1C18', '#B0302A', '#FFFFFF'],
    ['paper/red', '#F6F0E2', '#2A2420', '#B02C24', '#FFFFFF'],
    ['paper/yellow', '#EAD8B2', '#2E2416', '#8A2B1C', '#FFFFFF'],
    ['paper/blue', '#BC9A70', '#2A1E12', '#521811', '#FFFFFF'],
    ['survival/white', '#C6CDD3', '#14202B', '#FFFFFF', '#14202B'],
    ['stardust/default', '#141418', '#FFFFFF', '#FFFFFF', '#0B0B10'],
    ['cyber/default', '#1C1D22', '#F4F5F7', '#F3E600', '#0B0C0F'],
  ];
  for (const [name, card, ink, priBg, priInk] of palettes) {
    const ghostBg = blend(ink, card, 0.09);
    const doneText = blend(ink, ghostBg, noteAlpha);
    assert.ok(cr(priInk, priBg) >= 4.5, `${name} 主按钮对比度不足`);
    assert.ok(cr(ink, ghostBg) >= 4.5, `${name} 已完成行对比度不足`);
    assert.ok(cr(doneText, ghostBg) >= 4.5, `${name} 已完成注记对比度不足: ${cr(doneText, ghostBg).toFixed(2)}`);
  }
});
