'use strict';
// A-10(2026-12-01 验收):漫游卡带的地点标签(entry-card__tag--place)过长时冲出卡沿 —— 必须收在卡内并省略。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const WXSS = fs.readFileSync(path.resolve(__dirname, '../../pages/roam/index.wxss'), 'utf8');

test('卡带继承 nowrap,地点标签有宽度上限与省略', () => {
  assert.match(WXSS, /\.entry-peek__cards\{[^}]*white-space:nowrap/);
  const rules = WXSS.match(/\.entry-card__tag \{[^}]*\}/g) || [];
  const merged = rules.join(' ');
  assert.match(merged, /max-width: 100%/);
  assert.match(merged, /overflow: hidden/);
  assert.match(merged, /text-overflow: ellipsis/);
  assert.match(merged, /box-sizing: border-box/);
});

test('标签仍是卡内 copy 区的子元素(左右各有内收)', () => {
  assert.match(WXSS, /\.entry-card__copy \{ left: 23rpx; right: 23rpx;/);
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/roam/index.wxml'), 'utf8');
  assert.match(wxml, /<view class="entry-card__copy"><text class="entry-card__tag entry-card__tag--place">\{\{item\.catLabel\}\}<\/text>/);
});
