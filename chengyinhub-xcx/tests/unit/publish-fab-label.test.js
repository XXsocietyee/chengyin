const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PAGE_DIR = path.join(__dirname, '../../pages/template');
const wxml = fs.readFileSync(path.join(PAGE_DIR, 'index.wxml'), 'utf8');
const wxss = fs.readFileSync(path.join(PAGE_DIR, 'index.wxss'), 'utf8');

// 2026-12-14 业主:发布钮一直在、不带加号、略透明 —— 圆形加号改成一枚「发布」药丸
test('商家发布按钮是不带加号的「发布」药丸，保留无障碍标签', () => {
  assert.match(wxml, /class="fab[^"]*"[^>]*aria-label="发布"/);
  assert.match(wxml, /<text class="fab__t">发布<\/text>/);
  assert.doesNotMatch(wxml, /<cy-icon name="plus"/);
  assert.match(wxss, /\.fab \{[^}]*height: 88rpx;[^}]*backdrop-filter: blur\(16rpx\);/);
});

test('悬浮按钮仍保留唯一发布触发方法', () => {
  assert.equal((wxml.match(/bindtap="openPublishSheet"/g) || []).length, 1);
});
