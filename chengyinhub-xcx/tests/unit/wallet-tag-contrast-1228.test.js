'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { contrast } = require('../../pages/playrun/skins/index.js');

const ROOT = path.join(__dirname, '../..');

test('票夹卡左上角「已通关」标签在纯白封面上对比度 ≥ 4.5', () => {
  const wxss = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.wxss'), 'utf8');
  const m = wxss.match(/\.wc__tag\s*\{[^}]*background\s*:\s*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/);
  assert.ok(m, '应找到 .wc__tag 的 rgba 背景');
  const [, r, g, b, aStr] = m;
  const a = Number(aStr);
  const comp = (ch) => Math.round(Number(ch) * a + 255 * (1 - a));
  const effHex = '#' + [comp(r), comp(g), comp(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
  const cr = contrast('#ffffff', effHex);
  assert.ok(cr >= 4.5, `纯白封面上 .wc__tag 对比度=${cr.toFixed(2)} < 4.5 (effBg=${effHex})`);
});
