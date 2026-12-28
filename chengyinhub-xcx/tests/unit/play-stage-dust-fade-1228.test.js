'use strict';
// 第二十一批：题目屏顶栏底(.st__band)与星尘(.dust)用 Skyline 兼容的 SVG mask 渐隐，不再出现硬边切线。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('play-stage .st__band 与 playkit-qa .dust 使用 SVG mask 渐隐，避免硬边', () => {
  const stage = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/play-stage/index.wxss'), 'utf8');
  const open = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit-qa/opening.wxss'), 'utf8');
  assert.match(stage, /\.st--sky \.st__band\s*\{[^}]*mask-image:url\("data:image\/svg\+xml|mask-image: url\("data:image\/svg\+xml/);
  assert.match(stage, /stop-opacity='0'/);
  assert.match(open, /\.stardust \.dust\s*\{[^}]*mask-image:url\("data:image\/svg\+xml/);
  assert.match(open, /stop-opacity='0'/);
});
