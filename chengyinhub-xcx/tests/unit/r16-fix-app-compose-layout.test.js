const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../../pages/square/components/cy/post-compose/index.wxss'), 'utf8');

test('r16 B15:图片格一行四格按列宽均分,删除 × 绝对定位在格子右上角', () => {
  assert.match(css, /\.cmp-pic \{[^}]*width: calc\(\(100% - 3 \* var\(--cy-space-2\)\) \/ 4\);[^}]*padding-top: calc\(\(100% - 3 \* var\(--cy-space-2\)\) \/ 4\);/);
  assert.match(css, /\.cmp-pic-img \{[^}]*position: absolute;[^}]*width: 100%;[^}]*height: 100%;/);
  assert.match(css, /\.cmp-pic \.cmp-chip-x \{[^}]*position: absolute;[^}]*top: var\(--cy-space-1\);[^}]*right: var\(--cy-space-1\);/);
});
