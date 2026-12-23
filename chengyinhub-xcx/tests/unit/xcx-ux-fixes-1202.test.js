'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('2026-12-02 模板页在商家未激活时保持玩家深色态，不误切商家态', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/template/index.js'), 'utf8');
  assert.match(src, /const merchantView = this\.data\.operationScope === 'MERCHANT'\s*\|\|\s*\(rawMerchant && this\._merchantActiveConfirmed === true && this\._accessUser === app\.getUserID\(\)\);/);
  assert.match(src, /if \(merchantView\) merchantTheme\.merchantPageShow\(\);\s*else merchantTheme\.merchantPageRestore\(\);/);
});

test('2026-12-02 漫游迷雾拖动期间隐藏静态截屏并仅保留单层最新帧', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/roam/index.js'), 'utf8');
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/roam/index.wxml'), 'utf8');
  assert.match(js, /fogDragging:\s*false/);
  assert.match(js, /this\.setData\(\{ fogDragging: true \}\)/);
  assert.match(js, /fogScreenLayers: \[found\], fogScreenReady: true, fogDragging: false/);
  assert.match(wxml, /fogscreen \{\{item\.loaded && !fogDragging \? 'fogscreen--ready' : ''\}\}/);
});

test('2026-12-02 首页编辑精选在当前城市无主题时自动回退全国推荐', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8');
  assert.match(js, /listName === 'recommendedTopicList' && !list\.length && params && params\.city_keyword/);
  assert.match(js, /delete fallbackParams\.city_keyword;/);
});

test('2026-12-02 商家入驻开场顶部带柔和动态头图且支持减少动态效果', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/merchant/apply/index.wxml'), 'utf8');
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/merchant/apply/index.wxss'), 'utf8');
  assert.match(wxml, /class="intro-hero"/);
  assert.ok(wxml.includes('/upload/xfer-20261223/pkg-1/page-art/merchant-coop-banner-0c13f705e4.jpg'));
  assert.match(wxss, /\.intro-hero__img\s*\{[^}]*merchantHeroFloat/);
  assert.match(wxss, /\.cy-motion-reduced \.intro-hero__img\s*\{\s*animation:\s*none;\s*\}/);
  assert.ok(fs.existsSync(path.join(ROOT, '../docs/delivery/pkg-1223-cdn-upload/page-art/merchant-coop-banner-0c13f705e4.jpg')));
});

test('2026-12-02 探索地图 ALL_RADIUS 不超过后端 50km 上限且 profile-loading 透传 debugView', () => {
  const T = require('../../subpackageRoam/utils/map-team.js');
  assert.ok(T.ALL_RADIUS > 20000 && T.ALL_RADIUS <= 50000, 'ALL_RADIUS 必须 >20km 且 <=50km 后端上限');
  const pl = fs.readFileSync(path.join(ROOT, 'components/cy/profile-loading/index.js'), 'utf8');
  assert.match(pl, /debug_user_view/);
});
